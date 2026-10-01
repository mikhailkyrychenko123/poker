import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { GAME_SERVER_PORT } from "@poker/protocol";
import { startGameServer } from "./server";

const port = Number(process.env.PORT ?? GAME_SERVER_PORT);
// start.cmd sets HOST=127.0.0.1 so only Caddy (on this PC) can reach the server.
const host = process.env.HOST ?? "0.0.0.0";
const corsOrigins = process.env.WEB_ORIGIN?.split(",").map((o) => o.trim());
// <repo>/data by default; kept out of git.
const dataDir = process.env.DATA_DIR ?? fileURLToPath(new URL("../../../data/", import.meta.url));
mkdirSync(dataDir, { recursive: true });

const server = await startGameServer({
  port,
  host,
  corsOrigins,
  publicUrl: process.env.PUBLIC_URL,
  dbPath: `${dataDir}/poker.db`,
  // Defaults for a fresh database; the admin panel overrides blinds, ante and turn time.
  settings: {
    name: "Покер по Теремковски",
    seats: 6,
    smallBlind: 10,
    bigBlind: 20,
    ante: 0,
    turnTimeMs: 10 * 60_000,
    startDelayMs: 3_000,
    nextHandDelayMs: 5_000,
    // Friends' table: nobody is ever removed for being away.
    disconnectGraceMs: null,
  },
});

console.log(`Game server listening on ${host}:${server.port}, data in ${dataDir}`);
