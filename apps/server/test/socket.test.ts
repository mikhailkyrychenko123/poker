import type { AdminState, AuthResponse, ClientToServerEvents, ServerToClientEvents, TableView } from "@poker/protocol";
import { type Socket, io } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { startGameServer } from "../src/server";

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let server: Awaited<ReturnType<typeof startGameServer>>;
const clients: Client[] = [];
/** Latest state per client, so a waiter never misses one that arrived just before it subscribed. */
const latest = new WeakMap<Client, TableView>();

afterEach(async () => {
  for (const c of clients.splice(0)) c.disconnect();
  await server?.close();
});

async function start() {
  server = await startGameServer({
    port: 0,
    host: "127.0.0.1",
    dbPath: ":memory:",
    settings: {
      name: "Тест",
      seats: 6,
      smallBlind: 10,
      bigBlind: 20,
      ante: 0,
      turnTimeMs: 30_000,
      startDelayMs: 50,
      nextHandDelayMs: 50,
      disconnectGraceMs: null,
    },
  });
}

const base = () => `http://127.0.0.1:${server.port}`;

async function post(path: string, body: unknown) {
  const res = await fetch(`${base()}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as AuthResponse & { error?: string } };
}

async function connect(token: string) {
  const client: Client = io(base(), { auth: { token }, transports: ["websocket"], forceNew: true });
  clients.push(client);
  client.on("state", (view) => latest.set(client, view));
  await new Promise<void>((resolve, reject) => {
    client.once("connect", resolve);
    client.once("connect_error", reject);
  });
  return client;
}

function waitForState(client: Client, predicate: (view: TableView) => boolean) {
  const current = latest.get(client);
  if (current && predicate(current)) return Promise.resolve(current);
  return new Promise<TableView>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("state timeout")), 3000);
    const listener = (view: TableView) => {
      if (!predicate(view)) return;
      clearTimeout(timer);
      client.off("state", listener);
      resolve(view);
    };
    client.on("state", listener);
  });
}

const nextAdminState = (client: Client) => new Promise<AdminState>((resolve) => client.once("admin", resolve));

/** Admin (first user) + one invited player. */
async function adminAndPlayer() {
  const admin = (await post("/api/register", { name: "Админ", password: "secret1" })).body;
  const adminClient = await connect(admin.token);
  const invites = nextAdminState(adminClient);
  await adminClient.emitWithAck("admin:createInvite");
  const code = (await invites).invites[0].code;
  const player = (await post("/api/register", { name: "Боб", password: "secret2", invite: code })).body;
  return { admin, adminClient, player, code };
}

describe("accounts", () => {
  it("the first user becomes admin without an invite; later ones need a single-use invite", async () => {
    await start();
    expect(await (await fetch(`${base()}/api/status`)).json()).toEqual({ needsSetup: true });

    const { admin, code } = await adminAndPlayer();
    expect(admin.user.isAdmin).toBe(true);

    const noInvite = await post("/api/register", { name: "Кэрол", password: "secret3" });
    expect(noInvite.status).toBe(403);
    const reused = await post("/api/register", { name: "Кэрол", password: "secret3", invite: code });
    expect(reused.status).toBe(403);
    expect(await (await fetch(`${base()}/api/status`)).json()).toEqual({ needsSetup: false });
  });

  it("logs in by name case-insensitively and rejects a wrong password", async () => {
    await start();
    await post("/api/register", { name: "Миха", password: "secret1" });
    expect((await post("/api/login", { name: "МИХА", password: "secret1" })).status).toBe(200);
    expect((await post("/api/login", { name: "Миха", password: "nope" })).status).toBe(401);
  });

  it("refuses sockets without a valid token", async () => {
    await start();
    await expect(connect("made-up")).rejects.toThrow("unauthorized");
  });

  it("only the admin can run admin commands", async () => {
    await start();
    const { player } = await adminAndPlayer();
    const client = await connect(player.token);
    expect(await client.emitWithAck("admin:endGame")).toEqual({ ok: false, error: "Только для админа" });
    expect(await client.emitWithAck("admin:addChips", { userId: player.user.id, amount: 1000 })).toEqual({
      ok: false,
      error: "Только для админа",
    });
  });
});

describe("playing over sockets", () => {
  it("plays between two browsers without leaking hole cards", async () => {
    await start();
    const { admin, adminClient, player } = await adminAndPlayer();
    const bob = await connect(player.token);

    expect(
      await adminClient.emitWithAck("admin:startGame", [
        { userId: admin.user.id, chips: 1000 },
        { userId: player.user.id, chips: 1000 },
      ]),
    ).toEqual({ ok: true });
    expect(await adminClient.emitWithAck("sit", { seat: 0, weapon: "blaster" })).toEqual({ ok: true });
    const started = waitForState(adminClient, (v) => v.status === "playing");
    expect(await bob.emitWithAck("sit", { seat: 2, weapon: "nunchaku" })).toEqual({ ok: true });
    const view = await started;

    const bobCards = server.table.hand!.players.find((p) => p.seat === 2)!.holeCards;
    expect(view.seats[2].player!.cards).toEqual([null, null]);
    for (const card of bobCards) expect(JSON.stringify(view)).not.toContain(`"${card}"`);

    expect(await bob.emitWithAck("action", { type: "call" })).toEqual({ ok: false, error: "Сейчас не ваш ход" });
    expect(await adminClient.emitWithAck("action", { type: "call" })).toEqual({ ok: true });
  });
});
