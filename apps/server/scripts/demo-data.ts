// Adds (or removes) 10 past "big games" played by bots, so the statistics,
// chart and replays have something to show. Every hand is really played by
// the engine. Demo rows are listed under the kv key "demoData" for removal.
//
//   pnpm demo:add      — add demo games (admin plays in them too)
//   pnpm demo:remove   — delete everything the demo added
//
// Safe to run while the game server is up (SQLite handles the second writer).

import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  type Card,
  type HandState,
  type PlayerAction,
  act,
  evaluateHand,
  getLegalActions,
  nextDealerSeat,
  rankOf,
  rankValue,
  startHand,
  suitOf,
} from "@poker/engine";
import type { Weapon } from "@poker/protocol";
import { Db } from "../src/db";

type Persona = { vpip: number; pfr: number; aggression: number; stickiness: number };
type Marker = { userIds: string[]; gameIds: number[] };

const BOTS: { name: string; weapon: Weapon; persona: Persona }[] = [
  { name: "Електро Белка", weapon: "slingshot", persona: { vpip: 0.45, pfr: 0.12, aggression: 0.25, stickiness: 0.65 } },
  { name: "Пластик Спеш", weapon: "toyGun", persona: { vpip: 0.24, pfr: 0.18, aggression: 0.55, stickiness: 0.4 } },
  { name: "Подьемник Веталь", weapon: "nunchaku", persona: { vpip: 0.6, pfr: 0.35, aggression: 0.65, stickiness: 0.5 } },
  { name: "Видео Чаба", weapon: "blaster", persona: { vpip: 0.4, pfr: 0.08, aggression: 0.15, stickiness: 0.8 } },
  { name: "Ноунейм", weapon: "toyGun", persona: { vpip: 0.17, pfr: 0.12, aggression: 0.35, stickiness: 0.35 } },
  { name: "Ковбой Джо", weapon: "blaster", persona: { vpip: 0.3, pfr: 0.2, aggression: 0.45, stickiness: 0.5 } },
];
const ADMIN_PERSONA: Persona = { vpip: 0.3, pfr: 0.2, aggression: 0.45, stickiness: 0.5 };

const DAY = 24 * 60 * 60_000;
const GAMES = 10;
const MARKER_KEY = "demoData";

const dataDir = process.env.DATA_DIR ?? fileURLToPath(new URL("../../../data/", import.meta.url));
mkdirSync(dataDir, { recursive: true });
const db = new Db(`${dataDir}/poker.db`);

// Deterministic randomness so a re-run gives the same demo.
let seed = 20260722;
const random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const randomInt = (max: number) => Math.floor(random() * max);
const between = (min: number, max: number) => min + randomInt(max - min + 1);

/** Rough pre-flop strength: pairs, high cards, suited and connected hands score higher. */
function preflopScore([a, b]: Card[]) {
  const [hi, lo] = [rankValue(rankOf(a)), rankValue(rankOf(b))].sort((x, y) => y - x);
  if (hi === lo) return 40 + hi * 2;
  return hi * 2 + lo + (suitOf(a) === suitOf(b) ? 4 : 0) + (hi - lo === 1 ? 3 : hi - lo === 2 ? 1 : 0);
}

/** Score a player must reach to play, given how loose they are (share of hands played). */
const SCORES = Array.from({ length: 4000 }, () => {
  const deck = ["As", "Kd"] as Card[];
  const ranks = "23456789TJQKA";
  const suits = "shdc";
  deck[0] = `${ranks[randomInt(13)]}${suits[randomInt(4)]}` as Card;
  do deck[1] = `${ranks[randomInt(13)]}${suits[randomInt(4)]}` as Card;
  while (deck[1] === deck[0]);
  return preflopScore(deck);
}).sort((x, y) => y - x);
const threshold = (share: number) => SCORES[Math.min(SCORES.length - 1, Math.floor(share * SCORES.length))];

function decide(state: HandState, persona: Persona): PlayerAction {
  const legal = getLegalActions(state)!;
  const me = state.players.find((p) => p.seat === legal.seat)!;
  const pot = state.players.reduce((sum, p) => sum + p.totalBet, 0);
  const raiseTo = (fraction: number) =>
    Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, state.currentBet + Math.round(pot * fraction)));
  const passive: PlayerAction = legal.canCheck ? { type: "check" } : { type: "fold" };

  if (state.street === "preflop") {
    const score = preflopScore(me.holeCards);
    if (score < threshold(persona.vpip)) return passive;
    if (legal.canRaise && score >= threshold(persona.pfr) && random() < 0.85) {
      return { type: "raise", to: raiseTo(0.8 + random()) };
    }
    return legal.canCheck ? { type: "check" } : { type: "call" };
  }

  const category = evaluateHand([...me.holeCards, ...state.board]).category;
  const strong = category >= 2 || (category === 1 && random() < 0.5);
  if (legal.canCheck) {
    const bluff = random() < persona.aggression * 0.25;
    if (legal.canRaise && ((strong && random() < persona.aggression + 0.25) || bluff)) {
      return { type: "raise", to: raiseTo(0.4 + random() * 0.6) };
    }
    return { type: "check" };
  }
  if (category >= 3 && legal.canRaise && random() < persona.aggression) return { type: "raise", to: raiseTo(1) };
  if (strong || random() < persona.stickiness * 0.45) return { type: "call" };
  return { type: "fold" };
}

function add() {
  if (db.getJson<Marker>(MARKER_KEY)) {
    console.log("Демо-данные уже добавлены. Сначала: pnpm demo:remove");
    return;
  }
  const admin = db.users().find((u) => u.isAdmin);
  if (!admin) throw new Error("Сначала создайте аккаунт админа на сайте");

  const existing = new Set(db.users().map((u) => u.name.toLocaleLowerCase("ru")));
  const marker: Marker = { userIds: [], gameIds: [] };
  const bots = BOTS.filter((b) => !existing.has(b.name.toLocaleLowerCase("ru"))).map((b) => {
    // "demo$…" is not a valid password hash, so nobody can log in as a demo player.
    const user = db.createUser(b.name, "demo$disabled", false, Date.now() - 90 * DAY);
    db.setWeapon(user.id, b.weapon);
    marker.userIds.push(user.id);
    return { id: user.id, persona: b.persona };
  });

  // Weekly Friday games, the last one a week before today.
  const lastFriday = new Date();
  lastFriday.setDate(lastFriday.getDate() - ((lastFriday.getDay() + 2) % 7) - 7);
  lastFriday.setHours(20, 0, 0, 0);

  let totalHands = 0;
  for (let g = 0; g < GAMES; g++) {
    const startedAt = lastFriday.getTime() - (GAMES - 1 - g) * 7 * DAY + randomInt(40) * 60_000;
    const guests = [...bots].sort(() => random() - 0.5).slice(0, between(3, bots.length));
    const people = [{ id: admin.id, persona: ADMIN_PERSONA }, ...guests];
    const buyIn = [1000, 2000, 2000, 3000][randomInt(4)];
    const blinds = buyIn >= 3000 ? { smallBlind: 25, bigBlind: 50 } : { smallBlind: 10, bigBlind: 20 };

    const gameId = db.startGame(people.map((p) => ({ userId: p.id, chips: buyIn })), startedAt);
    marker.gameIds.push(gameId);
    const seats = people.map((p, seat) => ({ ...p, seat, stack: buyIn, added: 0, rebuys: 0 }));

    let dealer: number | null = null;
    let clock = startedAt + 3 * 60_000;
    const target = between(40, 120);
    for (let number = 1; number <= target; number++) {
      for (const s of seats) {
        // Busted players sometimes ask the admin for more chips (at most twice a night).
        if (s.stack === 0 && s.rebuys < 2 && random() < 0.5) {
          s.stack = buyIn;
          s.added += buyIn;
          s.rebuys++;
        }
      }
      const ready = seats.filter((s) => s.stack > 0);
      if (ready.length < 2) break;
      dealer = nextDealerSeat(dealer, ready.map((s) => s.seat));

      let state = startHand({
        config: blinds,
        dealerSeat: dealer,
        players: ready.map((s) => ({ seat: s.seat, id: s.id, stack: s.stack })),
        randomInt,
      });
      for (let steps = 0; !state.isComplete && steps < 400; steps++) {
        const actor = seats.find((s) => s.seat === state.toAct)!;
        state = act(state, actor.seat, decide(state, actor.persona));
      }
      const handStart = clock;
      clock += between(35, 160) * 1000;
      db.recordHand({ gameId, number, dealerSeat: dealer, startedAt: handStart, endedAt: clock, aborted: false, state });
      for (const p of state.players) seats.find((s) => s.seat === p.seat)!.stack = p.stack;
      totalHands++;
    }

    for (const s of seats) db.saveMember(gameId, { userId: s.id, chips: s.stack, addedChips: s.added, seat: null });
    db.endGame(gameId, clock + 2 * 60_000);
  }

  db.setJson(MARKER_KEY, marker);
  console.log(`Готово: ${GAMES} игр, ${totalHands} раздач, демо-игроков: ${marker.userIds.length}.`);
}

function remove() {
  const marker = db.getJson<Marker>(MARKER_KEY);
  if (!marker) {
    console.log("Демо-данных нет — удалять нечего.");
    return;
  }
  db.deleteGames(marker.gameIds);
  db.deleteUsers(marker.userIds);
  db.setJson(MARKER_KEY, null);
  console.log(`Удалено: ${marker.gameIds.length} демо-игр и ${marker.userIds.length} демо-игроков.`);
}

const command = process.argv[2];
if (command === "add") add();
else if (command === "remove") remove();
else console.log("Использование: demo-data.ts add | remove");
db.close();
