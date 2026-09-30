import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Ack, ClientToServerEvents, ServerToClientEvents } from "@poker/protocol";
import { Server, type Socket } from "socket.io";
import { Table, TableError, type TableSettings } from "./table";
import { buildView } from "./view";

type SocketData = { token: string; playerId: string };
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

export type GameServerOptions = {
  port: number;
  host?: string;
  settings: TableSettings;
  /** Allowed browser origins; any origin when omitted. */
  corsOrigins?: string[];
};

export async function startGameServer({ port, host = "0.0.0.0", settings, corsOrigins }: GameServerOptions) {
  const http = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    res.end("Poker game server");
  });
  const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(http, {
    cors: { origin: corsOrigins ?? true },
  });

  // Temporary identity until accounts arrive: a random token per browser tab.
  const sessions = new Map<string, string>();
  const connections = new Map<string, number>();

  const broadcast = () => {
    for (const socket of io.sockets.sockets.values()) {
      socket.emit("state", buildView(table, socket.data.playerId));
    }
  };
  const table = new Table(settings, broadcast);

  io.use((socket, next) => {
    const offered: unknown = socket.handshake.auth?.token;
    let token = typeof offered === "string" ? offered : "";
    let playerId = sessions.get(token);
    if (!playerId) {
      token = randomUUID();
      playerId = randomUUID();
      sessions.set(token, playerId);
    }
    socket.data = { token, playerId };
    next();
  });

  io.on("connection", (socket: GameSocket) => {
    const { playerId, token } = socket.data;
    connections.set(playerId, (connections.get(playerId) ?? 0) + 1);
    socket.emit("session", { token, playerId });
    table.setConnected(playerId, true);
    socket.emit("state", buildView(table, playerId));

    socket.on("sit", (request, ack) => run(ack, () => table.sit(playerId, request)));
    socket.on("standUp", (ack) => run(ack, () => table.standUp(playerId)));
    socket.on("sitOut", (value, ack) => run(ack, () => table.setSittingOut(playerId, value === true)));
    socket.on("rebuy", (ack) => run(ack, () => table.rebuy(playerId)));
    socket.on("action", (action, ack) => run(ack, () => table.act(playerId, action)));
    socket.on("chat", (text, ack) => run(ack, () => table.chat(playerId, text)));

    socket.on("disconnect", () => {
      const left = (connections.get(playerId) ?? 1) - 1;
      connections.set(playerId, left);
      if (left === 0) table.setConnected(playerId, false);
    });
  });

  /** Runs a table command and reports user-facing errors through the ack (clients may omit it). */
  function run(ack: unknown, command: () => void) {
    const reply = typeof ack === "function" ? (ack as (result: Ack) => void) : () => {};
    try {
      command();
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
    port: (http.address() as AddressInfo).port,
    close: async () => {
      table.dispose();
      await io.close();
    },
  };
}
