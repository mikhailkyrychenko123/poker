import type { ClientToServerEvents, ServerToClientEvents, TableView } from "@poker/protocol";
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
    settings: {
      name: "Тест",
      smallBlind: 10,
      bigBlind: 20,
      ante: 0,
      seats: 6,
      buyIn: 1000,
      turnTimeMs: 30_000,
      startDelayMs: 50,
      nextHandDelayMs: 50,
      disconnectGraceMs: 60_000,
    },
  });
}

/** Connects a client and resolves once the server has assigned a session. */
async function connect(token?: string) {
  const client: Client = io(`http://127.0.0.1:${server.port}`, {
    auth: { token },
    transports: ["websocket"],
    forceNew: true,
  });
  clients.push(client);
  client.on("state", (view) => latest.set(client, view));
  const session = await new Promise<{ token: string; playerId: string }>((resolve) => client.once("session", resolve));
  return { client, ...session };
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

describe("socket server", () => {
  it("plays between two browsers without leaking hole cards", async () => {
    await start();
    const alice = await connect();
    const bob = await connect();

    expect(await alice.client.emitWithAck("sit", { seat: 0, name: "Алиса", weapon: "blaster" })).toEqual({ ok: true });
    const aliceStarted = waitForState(alice.client, (v) => v.status === "playing");
    expect(await bob.client.emitWithAck("sit", { seat: 2, name: "Боб", weapon: "nunchaku" })).toEqual({ ok: true });
    const view = await aliceStarted;

    const bobCards = server.table.hand!.players.find((p) => p.seat === 2)!.holeCards;
    expect(view.seats[0].player!.cards!.every((c) => c !== null)).toBe(true);
    expect(view.seats[2].player!.cards).toEqual([null, null]);
    for (const card of bobCards) expect(JSON.stringify(view)).not.toContain(`"${card}"`);

    // Seat 0 is the dealer heads-up and acts first; errors come back through the ack.
    expect(await bob.client.emitWithAck("action", { type: "call" })).toEqual({ ok: false, error: "Сейчас не ваш ход" });
    const bobTurn = waitForState(bob.client, (v) => v.activeSeat === 2 && v.heroOptions !== null);
    expect(await alice.client.emitWithAck("action", { type: "call" })).toEqual({ ok: true });
    expect((await bobTurn).heroOptions).toMatchObject({ canCheck: true });
  });

  it("keeps the seat when a player reconnects with the same token", async () => {
    await start();
    const alice = await connect();
    await alice.client.emitWithAck("sit", { seat: 4, name: "Алиса", weapon: "slingshot" });

    const offline = waitForState((await connect()).client, (v) => v.seats[4].player?.connected === false);
    alice.client.disconnect();
    await offline;

    const again = await connect(alice.token);
    expect(again.playerId).toBe(alice.playerId);
    const view = await waitForState(again.client, (v) => v.seats[4].player?.connected === true);
    expect(view.heroSeat).toBe(4);
  });

  it("gives an unknown token a fresh identity", async () => {
    await start();
    const a = await connect("made-up-token");
    expect(a.token).not.toBe("made-up-token");
  });
});
