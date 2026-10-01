import { type HandEvent, type HandState, evaluateHand } from "@poker/engine";
import type { HandDetail, HandSummary, PlayerStats, StatsResponse } from "@poker/protocol";
import { avatarFor } from "./avatar";
import type { Db, HandRow, UserRow } from "./db";

// Everything here is derived from the stored engine state of each hand, so
// statistics never drift from what was actually played.

type Showdown = Extract<HandEvent, { type: "showdown" }>;

const showdownOf = (state: HandState) => state.events.find((e): e is Showdown => e.type === "showdown");

const wonBy = (state: HandState, seat: number) =>
  state.awards.filter((a) => a.seat === seat).reduce((sum, a) => sum + a.amount, 0);

/** Seats that voluntarily called or raised before the flop, and those that raised. */
function preflopActions(state: HandState) {
  const vpip = new Set<number>();
  const pfr = new Set<number>();
  for (const e of state.events) {
    if (e.type === "street") break;
    if (e.type === "call") vpip.add(e.seat);
    if (e.type === "raise" || e.type === "bet") {
      vpip.add(e.seat);
      pfr.add(e.seat);
    }
  }
  return { vpip, pfr };
}

export function buildStats(db: Db, gameId: number | null): StatsResponse {
  const hands = db.hands(gameId);
  const names = new Map(db.users().map((u) => [u.id, u.name]));
  const nameOf = (id: string) => names.get(id) ?? "?";

  type Acc = PlayerStats & { vpipHands: number; pfrHands: number; bestScore: number };
  const players = new Map<string, Acc>();
  const acc = (id: string): Acc => {
    let a = players.get(id);
    if (!a) {
      a = {
        userId: id,
        name: nameOf(id),
        hands: 0,
        won: 0,
        net: 0,
        vpip: 0,
        pfr: 0,
        showdowns: 0,
        showdownsWon: 0,
        biggestPot: 0,
        bestHand: null,
        vpipHands: 0,
        pfrHands: 0,
        bestScore: -1,
      };
      players.set(id, a);
    }
    return a;
  };

  let biggestPot: StatsResponse["totals"]["biggestPot"] = null;
  // For the chart (one game only): running net after every hand.
  const running = new Map<string, number>();
  const timeline: Map<string, number>[] = [];

  for (const { id: handId, number, state } of hands) {
    const showdown = showdownOf(state);
    const shownSeats = new Set(showdown?.hands.map((h) => h.seat));
    const { vpip, pfr } = preflopActions(state);
    const pot = state.players.reduce((sum, p) => sum + p.totalBet, 0);

    for (const p of state.players) {
      const a = acc(p.id);
      const won = wonBy(state, p.seat);
      a.hands++;
      a.net += won - p.totalBet;
      if (won > 0) {
        a.won++;
        a.biggestPot = Math.max(a.biggestPot, won);
      }
      if (vpip.has(p.seat)) a.vpipHands++;
      if (pfr.has(p.seat)) a.pfrHands++;
      if (shownSeats.has(p.seat)) {
        a.showdowns++;
        if (won > 0) a.showdownsWon++;
        const shown = showdown!.hands.find((h) => h.seat === p.seat)!;
        const score = evaluateHand(shown.best).score;
        if (score > a.bestScore) {
          a.bestScore = score;
          a.bestHand = shown.label;
        }
      }
      running.set(p.id, (running.get(p.id) ?? 0) + won - p.totalBet);
    }
    timeline.push(new Map(running));

    if (!biggestPot || pot > biggestPot.amount) {
      const winners = [...new Set(state.awards.map((a) => a.seat))].map(
        (seat) => nameOf(state.players.find((p) => p.seat === seat)!.id),
      );
      biggestPot = { amount: pot, handId, number, winners };
    }
  }

  const list: PlayerStats[] = [...players.values()]
    .map(({ vpipHands, pfrHands, bestScore: _, ...p }) => ({
      ...p,
      vpip: p.hands ? vpipHands / p.hands : 0,
      pfr: p.hands ? pfrHands / p.hands : 0,
    }))
    .sort((a, b) => b.net - a.net);

  const chart =
    gameId === null || hands.length === 0
      ? null
      : {
          handNumbers: hands.map((h) => h.number),
          // Series follow sign-up order, so a player's colour never depends on their rank.
          series: [...players.keys()]
            .sort((a, b) => Number(a) - Number(b))
            .map((userId) => ({
              userId,
              name: nameOf(userId),
              net: timeline.map((snapshot) => snapshot.get(userId) ?? null),
            })),
        };

  return { games: db.games(), gameId, totals: { hands: hands.length, biggestPot }, players: list, chart };
}

export function summarizeHand(row: HandRow, nameOf: (id: string) => string): HandSummary {
  const { state } = row;
  const winners = new Map<number, number>();
  for (const a of state.awards) winners.set(a.seat, (winners.get(a.seat) ?? 0) + a.amount);
  const showdown = showdownOf(state);
  const mainWinner = state.awards.find((a) => a.potIndex === 0)?.seat;
  return {
    id: row.id,
    gameId: row.gameId,
    number: row.number,
    startedAt: row.startedAt,
    aborted: row.aborted,
    pot: state.players.reduce((sum, p) => sum + p.totalBet, 0),
    winners: [...winners].map(([seat, amount]) => ({
      name: nameOf(state.players.find((p) => p.seat === seat)!.id),
      amount,
    })),
    label: showdown?.hands.find((h) => h.seat === mainWinner)?.label ?? null,
    players: state.players.length,
  };
}

/**
 * A hand prepared for the replayer. Admins see every hole card; everyone else
 * only their own and the ones shown at showdown — exactly what they could have
 * seen at the table.
 */
export function handDetail(row: HandRow, viewer: UserRow, users: Map<string, UserRow>, seatCount: number): HandDetail {
  const { state } = row;
  const shown = new Set(showdownOf(state)?.hands.map((h) => h.seat));
  const viewerSeat = state.players.find((p) => p.id === viewer.id)?.seat ?? null;
  const canSee = (seat: number) => viewer.isAdmin || seat === viewerSeat || shown.has(seat);

  return {
    id: row.id,
    gameId: row.gameId,
    number: row.number,
    startedAt: row.startedAt,
    aborted: row.aborted,
    seatCount: Math.max(seatCount, ...state.players.map((p) => p.seat + 1)),
    config: { smallBlind: state.config.smallBlind, bigBlind: state.config.bigBlind, ante: state.config.ante ?? 0 },
    dealerSeat: state.dealerSeat,
    viewerSeat,
    players: state.players.map((p) => {
      const user = users.get(p.id);
      return {
        seat: p.seat,
        userId: p.id,
        name: user?.name ?? "?",
        avatar: avatarFor(p.id),
        weapon: user?.weapon ?? "toyGun",
        // Before the hand: what's left + what went in − what came back.
        startStack: p.stack + p.totalBet - wonBy(state, p.seat),
        holeCards: canSee(p.seat) ? p.holeCards : null,
      };
    }),
    events: state.events.filter((e) => e.type !== "holeCards"),
  };
}
