import { type HandState, type PlayerAction, act, getLegalActions, startHand } from "@poker/engine";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Db } from "../src/db";
import { buildStats, handDetail, summarizeHand } from "../src/stats";

let db: Db;
let alice: string;
let bob: string;
let carol: string;
let gameId: number;

beforeEach(() => {
  db = new Db(":memory:");
  alice = db.createUser("Алиса", "x", true, 0).id;
  bob = db.createUser("Боб", "x", false, 1).id;
  carol = db.createUser("Кэрол", "x", false, 2).id;
  gameId = db.startGame(
    [alice, bob, carol].map((userId) => ({ userId, chips: 1000 })),
    0,
  );
});

afterEach(() => db.close());

const BLINDS = { smallBlind: 10, bigBlind: 20 };

/** Plays a hand between the three (dealer = seat 0 → SB Bob, BB Carol) and stores it. */
function playHand(script: (state: HandState) => PlayerAction, number: number, aborted = false) {
  let state = startHand({
    config: BLINDS,
    dealerSeat: 0,
    players: [
      { seat: 0, id: alice, stack: 1000 },
      { seat: 1, id: bob, stack: 1000 },
      { seat: 2, id: carol, stack: 1000 },
    ],
  });
  while (!state.isComplete && !(aborted && state.street === "flop")) state = act(state, state.toAct!, script(state));
  db.recordHand({ gameId, number, dealerSeat: 0, startedAt: number, endedAt: number, aborted, state });
  return state;
}

const checkOrCall = (s: HandState): PlayerAction => (getLegalActions(s)!.canCheck ? { type: "check" } : { type: "call" });

describe("statistics", () => {
  it("counts hands, VPIP/PFR and keeps the chip total at zero", () => {
    // Hand 1: Alice raises, everyone folds to her.
    playHand((s) => (s.toAct === 0 ? { type: "raise", to: 60 } : { type: "fold" }), 1);
    // Hand 2: everyone checks/calls to showdown.
    playHand(checkOrCall, 2);

    const stats = buildStats(db, gameId);
    expect(stats.totals.hands).toBe(2);
    const byName = Object.fromEntries(stats.players.map((p) => [p.name, p]));
    expect(byName["Алиса"]).toMatchObject({ hands: 2, vpip: 1, pfr: 0.5 });
    expect(byName["Боб"].vpip).toBe(0.5); // folded the SB in hand 1, completed in hand 2
    expect(byName["Кэрол"].vpip).toBe(0); // only checked her big blind
    expect(stats.players.reduce((sum, p) => sum + p.net, 0)).toBe(0);
    expect(stats.players.reduce((sum, p) => sum + p.showdowns, 0)).toBe(3);
    expect(stats.players.some((p) => p.bestHand)).toBe(true);
    expect(stats.totals.biggestPot!.amount).toBe(60);
  });

  it("ignores aborted hands in statistics but lists them in the history", () => {
    playHand(checkOrCall, 1);
    playHand(checkOrCall, 2, true);
    expect(buildStats(db, gameId).totals.hands).toBe(1);
    expect(db.handsPage(gameId, null, 10).map((h) => h.aborted)).toEqual([true, false]);
  });

  it("charts the running net of each player for one game", () => {
    playHand((s) => (s.toAct === 0 ? { type: "raise", to: 60 } : { type: "fold" }), 1);
    playHand((s) => (s.toAct === 0 ? { type: "raise", to: 60 } : { type: "fold" }), 2);
    const chart = buildStats(db, gameId).chart!;
    expect(chart.handNumbers).toEqual([1, 2]);
    expect(chart.series.find((s) => s.userId === alice)!.net).toEqual([30, 60]);
    expect(buildStats(db, null).chart).toBeNull();
  });

  it("summarizes a hand for the history list", () => {
    playHand((s) => (s.toAct === 0 ? { type: "raise", to: 60 } : { type: "fold" }), 1);
    const names = new Map(db.users().map((u) => [u.id, u.name]));
    const summary = summarizeHand(db.handsPage(gameId, null, 1)[0], (id) => names.get(id)!);
    // Nobody called the raise to 60, so 40 went back: the pot is 20 + 10 + 20.
    expect(summary).toMatchObject({ number: 1, pot: 50, winners: [{ name: "Алиса", amount: 50 }], label: null });
  });
});

describe("hand replay data", () => {
  it("shows a player only their own cards and the ones shown at showdown; the admin sees all", () => {
    // Bob folds preflop; Alice and Carol check it down to showdown.
    const state = playHand((s) => (s.toAct === 1 && s.street === "preflop" ? { type: "fold" } : checkOrCall(s)), 1);
    const row = db.handsPage(gameId, null, 1)[0];
    const users = new Map(db.users().map((u) => [u.id, u]));

    const forBob = handDetail(row, users.get(bob)!, users, 6);
    const seat = (d: typeof forBob, s: number) => d.players.find((p) => p.seat === s)!;
    expect(forBob.viewerSeat).toBe(1);
    expect(seat(forBob, 1).holeCards).toEqual(state.players[1].holeCards); // his own
    expect(seat(forBob, 0).holeCards).not.toBeNull(); // shown at showdown
    expect(seat(forBob, 2).holeCards).not.toBeNull();
    expect(forBob.events.some((e) => e.type === "holeCards")).toBe(false);

    const forAlice = handDetail(row, { ...users.get(alice)!, isAdmin: false }, users, 6);
    expect(seat(forAlice, 1).holeCards).toBeNull(); // Bob folded and never showed
    const raw = JSON.stringify(forAlice);
    for (const card of state.players[1].holeCards) expect(raw).not.toContain(`"${card}"`);

    const forAdmin = handDetail(row, users.get(alice)!, users, 6);
    expect(seat(forAdmin, 1).holeCards).toEqual(state.players[1].holeCards);
    expect(forAdmin.players.map((p) => p.startStack)).toEqual([1000, 1000, 1000]);
  });
});
