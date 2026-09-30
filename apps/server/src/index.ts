import { GAME_SERVER_PORT } from "@poker/protocol";
import { startGameServer } from "./server";

const port = Number(process.env.PORT ?? GAME_SERVER_PORT);
const corsOrigins = process.env.WEB_ORIGIN?.split(",").map((o) => o.trim());

// One table for now; the admin panel (stage 4) will manage tables and blinds.
const server = await startGameServer({
  port,
  corsOrigins,
  settings: {
    name: "Покер по Теремковски",
    smallBlind: 10,
    bigBlind: 20,
    ante: 0,
    seats: 6,
    buyIn: 2000,
    turnTimeMs: 10 * 60_000,
    startDelayMs: 3_000,
    nextHandDelayMs: 5_000,
    // Friends' table: nobody is ever removed for being away.
    disconnectGraceMs: null,
  },
});

console.log(`Game server listening on port ${server.port}`);
