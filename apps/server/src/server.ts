import { type IncomingMessage, type ServerResponse, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  type Ack,
  type AuthResponse,
  type ClientToServerEvents,
  MAX_NAME_LENGTH,
  MIN_PASSWORD_LENGTH,
  type ServerToClientEvents,
  type User,
} from "@poker/protocol";
import { Server, type Socket } from "socket.io";
import { hashPassword, hashToken, newInviteCode, newToken, verifyPassword } from "./auth";
import { Db, type UserRow } from "./db";
import { buildStats, handDetail, summarizeHand } from "./stats";
import { Table, TableError, type TableSettings, sanitize } from "./table";
import { buildAdminState, buildView } from "./view";

type SocketData = { userId: string };
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

export type GameServerOptions = {
  port: number;
  host?: string;
  /** SQLite file path, or ":memory:". */
  dbPath: string;
  /** Defaults; blinds, ante and turn time saved from the admin panel take precedence. */
  settings: TableSettings;
  /** Allowed browser origins; any origin when omitted. */
  corsOrigins?: string[];
  /** Public address for invite links (e.g. https://1.2.3.4). */
  publicUrl?: string;
  now?: () => number;
};

const MAX_BODY_BYTES = 10_000;
const HANDS_PAGE = 30;
const LOGIN_WINDOW_MS = 10 * 60_000;
const MAX_FAILED_LOGINS = 10;

const publicUser = (u: UserRow): User => ({ id: u.id, name: u.name, isAdmin: u.isAdmin });

export async function startGameServer({
  port,
  host = "0.0.0.0",
  dbPath,
  settings,
  corsOrigins,
  publicUrl,
  now = Date.now,
}: GameServerOptions) {
  const db = new Db(dbPath);
  const connections = new Map<string, number>();
  const failedLogins = new Map<string, number[]>();

  const http = createServer((req, res) => {
    handleHttp(req, res).catch((e) => {
      console.error(e);
      sendJson(res, 500, { error: "Ошибка сервера" });
    });
  });
  const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(http, {
    cors: { origin: corsOrigins ?? true },
  });

  const broadcast = () => {
    const connected = new Set([...connections].filter(([, n]) => n > 0).map(([id]) => id));
    const lastResults = db.lastResults();
    let adminState: ReturnType<typeof buildAdminState> | null = null;
    for (const socket of io.sockets.sockets.values()) {
      const user = db.user(socket.data.userId);
      if (!user) {
        socket.disconnect(true);
        continue;
      }
      socket.emit("state", buildView(table, user, lastResults));
      if (user.isAdmin) socket.emit("admin", (adminState ??= buildAdminState(table, db, connected, publicUrl ?? null)));
    }
  };
  const table = new Table({ ...settings }, db, broadcast, now);

  // ---------- HTTP: accounts ----------

  async function handleHttp(req: IncomingMessage, res: ServerResponse) {
    const origin = req.headers.origin;
    if (origin && (!corsOrigins || corsOrigins.includes(origin))) {
      res.setHeader("access-control-allow-origin", origin);
      res.setHeader("vary", "origin");
      res.setHeader("access-control-allow-headers", "content-type, authorization");
      res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204).end();
      return;
    }

    const url = new URL(req.url ?? "/", "http://x");
    const route = `${req.method} ${url.pathname}`;
    // Statistics and hand history: any logged-in player.
    if (req.method === "GET" && /^\/api\/(stats|hands)(\/|$)/.test(url.pathname)) {
      const token = bearer(req);
      const viewer = token ? db.userByToken(hashToken(token)) : null;
      if (!viewer) return sendJson(res, 401, { error: "Нужно войти" });
      return sendJson(res, ...statsRoute(url, viewer));
    }
    switch (route) {
      case "GET /":
        res.writeHead(200, { "content-type": "text/plain; charset=utf-8" }).end("Poker game server");
        return;

      case "GET /api/status":
        return sendJson(res, 200, { needsSetup: db.countUsers() === 0 });

      case "POST /api/register": {
        const body = await readJson(req);
        const name = sanitize(body.name, MAX_NAME_LENGTH);
        const password = typeof body.password === "string" ? body.password : "";
        const invite = typeof body.invite === "string" ? body.invite : "";
        const firstUser = db.countUsers() === 0;
        if (name.length < 2) return sendJson(res, 400, { error: "Имя — хотя бы 2 символа" });
        if (password.length < MIN_PASSWORD_LENGTH || password.length > 200) {
          return sendJson(res, 400, { error: `Пароль — не короче ${MIN_PASSWORD_LENGTH} символов` });
        }
        if (!firstUser && !db.isInviteOpen(invite)) {
          return sendJson(res, 403, { error: "Приглашение недействительно или уже использовано" });
        }
        if (db.userWithPasswordByName(name)) return sendJson(res, 409, { error: "Такое имя уже занято" });
        const passwordHash = await hashPassword(password);
        const user = db.transaction(() => {
          // Re-check inside the transaction: the invite may have been used meanwhile.
          if (!firstUser && !db.isInviteOpen(invite)) return null;
          const created = db.createUser(name, passwordHash, firstUser, now());
          if (!firstUser) db.useInvite(invite, created.id, now());
          return created;
        });
        if (!user) return sendJson(res, 403, { error: "Приглашение уже использовано" });
        broadcast();
        return sendJson(res, 200, issueToken(user));
      }

      case "POST /api/login": {
        const ip = clientIp(req);
        const recent = (failedLogins.get(ip) ?? []).filter((t) => now() - t < LOGIN_WINDOW_MS);
        if (recent.length >= MAX_FAILED_LOGINS) {
          return sendJson(res, 429, { error: "Слишком много попыток, подождите 10 минут" });
        }
        const body = await readJson(req);
        const found = typeof body.name === "string" ? db.userWithPasswordByName(body.name) : null;
        const ok = found && typeof body.password === "string" && (await verifyPassword(body.password, found.passwordHash));
        if (!ok) {
          failedLogins.set(ip, [...recent, now()]);
          return sendJson(res, 401, { error: "Неверное имя или пароль" });
        }
        return sendJson(res, 200, issueToken(found));
      }

      case "POST /api/logout": {
        const token = bearer(req);
        if (token) db.deleteToken(hashToken(token));
        return sendJson(res, 200, {});
      }

      case "GET /api/me": {
        const token = bearer(req);
        const user = token ? db.userByToken(hashToken(token)) : null;
        if (!user) return sendJson(res, 401, { error: "Нужно войти" });
        return sendJson(res, 200, { user: publicUser(user) });
      }

      default:
        return sendJson(res, 404, { error: "Не найдено" });
    }
  }

  /** Answers /api/stats, /api/hands and /api/hands/<id>. */
  function statsRoute(url: URL, viewer: UserRow): [number, unknown] {
    const game = url.searchParams.get("game");
    const gameId = !game || game === "all" ? null : Number(game);
    if (gameId !== null && !Number.isInteger(gameId)) return [400, { error: "Неверная игра" }];

    if (url.pathname === "/api/stats") return [200, buildStats(db, gameId)];

    const names = new Map(db.users().map((u) => [u.id, u]));
    const nameOf = (id: string) => names.get(id)?.name ?? "?";
    if (url.pathname === "/api/hands") {
      const before = Number(url.searchParams.get("before")) || null;
      const page = db.handsPage(gameId, before, HANDS_PAGE + 1);
      return [200, { hands: page.slice(0, HANDS_PAGE).map((h) => summarizeHand(h, nameOf)), hasMore: page.length > HANDS_PAGE }];
    }

    const id = Number(url.pathname.split("/")[3]);
    const hand = Number.isInteger(id) ? db.hand(id) : null;
    if (!hand) return [404, { error: "Раздача не найдена" }];
    return [200, handDetail(hand, viewer, names, settings.seats)];
  }

  function issueToken(user: UserRow): AuthResponse {
    const token = newToken();
    db.saveToken(hashToken(token), user.id, now());
    return { token, user: publicUser(user) };
  }

  // ---------- sockets: the table ----------

  io.use((socket, next) => {
    const token: unknown = socket.handshake.auth?.token;
    const user = typeof token === "string" ? db.userByToken(hashToken(token)) : null;
    if (!user) return next(new Error("unauthorized"));
    socket.data = { userId: user.id };
    next();
  });

  io.on("connection", (socket: GameSocket) => {
    const { userId } = socket.data;
    connections.set(userId, (connections.get(userId) ?? 0) + 1);
    table.setConnected(userId, true);
    broadcast();

    socket.on("sit", (request, ack) => run(ack, () => table.sit(userId, request)));
    socket.on("standUp", (ack) => run(ack, () => table.standUp(userId)));
    socket.on("sitOut", (value, ack) => run(ack, () => table.setSittingOut(userId, value === true)));
    socket.on("action", (action, ack) => run(ack, () => table.act(userId, action)));
    socket.on("chat", (text, ack) => run(ack, () => table.chat(userId, text)));

    // Admin commands; the role is re-checked on every call.
    const admin = (ack: unknown, command: () => void | Promise<void>) =>
      run(ack, () => {
        if (!db.user(userId)?.isAdmin) throw new TableError("Только для админа");
        return command();
      });
    socket.on("admin:settings", (s, ack) => admin(ack, () => table.updateSettings(s)));
    socket.on("admin:startGame", (players, ack) => admin(ack, () => table.startGame(players)));
    socket.on("admin:endGame", (ack) => admin(ack, () => table.endGame()));
    socket.on("admin:addPlayer", (p, ack) => admin(ack, () => table.addPlayer(p?.userId, p?.chips)));
    socket.on("admin:setChips", (p, ack) => admin(ack, () => table.setChips(p?.userId, p?.chips)));
    socket.on("admin:addChips", (p, ack) => admin(ack, () => table.addChips(p?.userId, p?.amount)));
    socket.on("admin:resetHand", (dealer, ack) => admin(ack, () => table.resetHand(dealer ?? null)));
    socket.on("admin:kick", (id, ack) => admin(ack, () => table.kick(id)));
    socket.on("admin:createInvite", (ack) =>
      admin(ack, () => {
        db.createInvite(newInviteCode(), now());
        broadcast();
      }),
    );
    socket.on("admin:deleteInvite", (code, ack) =>
      admin(ack, () => {
        db.deleteInvite(String(code));
        broadcast();
      }),
    );
    socket.on("admin:setPassword", (request, ack) =>
      admin(ack, async () => {
        const password = request?.password;
        if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
          throw new TableError(`Пароль — не короче ${MIN_PASSWORD_LENGTH} символов`);
        }
        if (!db.user(request.userId)) throw new TableError("Нет такого игрока");
        db.setPassword(request.userId, await hashPassword(password));
      }),
    );

    socket.on("disconnect", () => {
      const left = (connections.get(userId) ?? 1) - 1;
      connections.set(userId, left);
      if (left === 0) table.setConnected(userId, false);
      broadcast();
    });
  });

  /** Runs a command and reports user-facing errors through the ack (clients may omit it). */
  async function run(ack: unknown, command: () => void | Promise<void>) {
    const reply = typeof ack === "function" ? (ack as (result: Ack) => void) : () => {};
    try {
      await command();
      reply({ ok: true });
    } catch (e) {
      if (e instanceof TableError) {
        reply({ ok: false, error: e.message });
      } else {
        console.error(e);
        reply({ ok: false, error: "Ошибка сервера" });
      }
    }
  }

  await new Promise<void>((resolve) => http.listen(port, host, resolve));

  return {
    table,
    db,
    port: (http.address() as AddressInfo).port,
    close: async () => {
      table.dispose();
      await io.close();
      db.close();
    },
  };
}

/**
 * The player's address. Behind Caddy every request comes from this PC, so the
 * real one is in X-Forwarded-For — trusted only when the request is local.
 */
function clientIp(req: IncomingMessage) {
  const direct = req.socket.remoteAddress ?? "";
  const local = direct === "127.0.0.1" || direct === "::1" || direct === "::ffff:127.0.0.1";
  const forwarded = req.headers["x-forwarded-for"];
  if (local && typeof forwarded === "string") return forwarded.split(",").at(-1)!.trim();
  return direct;
}

function bearer(req: IncomingMessage) {
  const header = req.headers.authorization ?? "";
  return header.startsWith("Bearer ") ? header.slice(7) : null;
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" }).end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new Error("Body too large");
    chunks.push(chunk as Buffer);
  }
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

