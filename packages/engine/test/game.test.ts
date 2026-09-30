import { describe, expect, it } from "vitest";
import {
  IllegalActionError,
  act,
  computePots,
  getLegalActions,
  nextDealerSeat,
  startHand,
  timeoutAction,
} from "../src/game";
import { BLINDS_10_20, play, seated, stackedDeck, stacks, totalChips } from "./helpers";

const check = { type: "check" } as const;
const call = { type: "call" } as const;
const fold = { type: "fold" } as const;
const allin = { type: "allin" } as const;
const raise = (to: number) => ({ type: "raise", to }) as const;

describe("blinds and order of play", () => {
  it("heads-up: dealer posts the small blind, acts first preflop and last after the flop", () => {
    let s = startHand({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 1000 }), dealerSeat: 0 });
    expect([s.smallBlindSeat, s.bigBlindSeat, s.toAct]).toEqual([0, 1, 0]);
    expect(s.players.map((p) => p.streetBet)).toEqual([10, 20]);

    s = act(s, 0, call);
    expect(s.toAct).toBe(1); // big blind option
    s = act(s, 1, check);
    expect(s.street).toBe("flop");
    expect(s.board).toHaveLength(3);
    expect(s.toAct).toBe(1);
  });

  it("three-handed: the dealer is first to act preflop", () => {
    const s = startHand({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 1000, 2: 1000 }), dealerSeat: 0 });
    expect([s.smallBlindSeat, s.bigBlindSeat, s.toAct]).toEqual([1, 2, 0]);
  });

  it("works with gaps between seats and wraps around", () => {
    const s = startHand({ config: BLINDS_10_20, players: seated({ 1: 500, 3: 500, 4: 500, 7: 500 }), dealerSeat: 7 });
    expect([s.smallBlindSeat, s.bigBlindSeat, s.toAct]).toEqual([1, 3, 4]);
  });

  it("post-flop the first live player left of the dealer acts first", () => {
    const s = play({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 1000, 2: 1000, 3: 1000 }), dealerSeat: 0 }, [
      [3, call],
      [0, call],
      [1, fold],
      [2, check],
    ]);
    expect(s.street).toBe("flop");
    expect(s.toAct).toBe(2); // seat 1 folded
  });

  it("deals two cards to everyone and none twice", () => {
    const s = startHand({ config: BLINDS_10_20, players: seated({ 0: 100, 1: 100, 2: 100, 3: 100, 4: 100, 5: 100 }), dealerSeat: 2 });
    const dealt = s.players.flatMap((p) => p.holeCards);
    expect(dealt).toHaveLength(12);
    expect(new Set([...dealt, ...s.deck]).size).toBe(52);
  });

  it("antes are dead money that doesn't count toward calling", () => {
    const s = startHand({
      config: { ...BLINDS_10_20, ante: 5 },
      players: seated({ 0: 1000, 1: 1000, 2: 1000 }),
      dealerSeat: 0,
    });
    expect(s.players.map((p) => p.totalBet)).toEqual([5, 15, 25]);
    expect(getLegalActions(s)?.callAmount).toBe(20);
  });

  it("nextDealerSeat moves clockwise and wraps", () => {
    expect(nextDealerSeat(null, [4, 1, 7])).toBe(1);
    expect(nextDealerSeat(4, [1, 4, 7])).toBe(7);
    expect(nextDealerSeat(7, [1, 4, 7])).toBe(1);
    expect(nextDealerSeat(5, [1, 4, 7])).toBe(7); // previous dealer left
  });
});

describe("betting rules", () => {
  const threeHanded = () => startHand({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 1000, 2: 1000 }), dealerSeat: 0 });

  it("min raise preflop is twice the big blind; re-raise adds at least the last raise", () => {
    let s = threeHanded();
    expect(getLegalActions(s)).toMatchObject({ callAmount: 20, canRaise: true, minRaiseTo: 40, maxRaiseTo: 1000 });
    s = act(s, 0, raise(60));
    expect(getLegalActions(s)).toMatchObject({ seat: 1, callAmount: 50, minRaiseTo: 100, maxRaiseTo: 1000 });
    expect(() => act(s, 1, raise(99))).toThrow(IllegalActionError);
    s = act(s, 1, raise(160)); // raises by 100
    expect(getLegalActions(s)).toMatchObject({ seat: 2, minRaiseTo: 260 });
  });

  it("the big blind gets an option when everyone limps", () => {
    const s = play({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 1000, 2: 1000 }), dealerSeat: 0 }, [
      [0, call],
      [1, call],
    ]);
    expect(getLegalActions(s)).toMatchObject({ seat: 2, canCheck: true, canRaise: true, minRaiseTo: 40 });
  });

  it("minimum bet after the flop is the big blind", () => {
    const s = play({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 1000 }), dealerSeat: 0 }, [
      [0, call],
      [1, check],
    ]);
    expect(getLegalActions(s)).toMatchObject({ canCheck: true, minRaiseTo: 20 });
    const bet = act(s, 1, raise(20));
    expect(bet.events.at(-1)).toMatchObject({ type: "bet", to: 20 });
  });

  it("an all-in below a full raise does not reopen betting for players who already acted", () => {
    // Seats: 0 dealer, 1 SB (short: 70), 2 BB, 3 UTG.
    let s = startHand({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 70, 2: 1000, 3: 1000 }), dealerSeat: 0 });
    s = act(s, 3, raise(60)); // raise of 40
    s = act(s, 0, call);
    s = act(s, 1, allin); // to 70: only +10
    expect(s.currentBet).toBe(70);
    expect(s.minRaise).toBe(40);

    // Big blind hasn't acted yet: may raise.
    expect(getLegalActions(s)).toMatchObject({ seat: 2, canRaise: true, minRaiseTo: 110 });
    s = act(s, 2, call);

    // UTG and the dealer already acted: call or fold only.
    expect(getLegalActions(s)).toMatchObject({ seat: 3, callAmount: 10, canRaise: false });
    expect(() => act(s, 3, raise(200))).toThrow(IllegalActionError);
    s = act(s, 3, call);
    expect(getLegalActions(s)).toMatchObject({ seat: 0, canRaise: false });
    s = act(s, 0, call);
    expect(s.street).toBe("flop");
  });

  it("several small all-ins that add up to a full raise do reopen betting", () => {
    // Post-flop: seat 1 bets 100, seat 2 calls, seat 3 all-in 150, seat 0 all-in 210 (together +110 ≥ 100).
    let s = startHand({ config: BLINDS_10_20, players: seated({ 0: 230, 1: 2000, 2: 2000, 3: 170 }), dealerSeat: 0 });
    for (const seat of [3, 0, 1]) s = act(s, seat, call);
    s = act(s, 2, check);
    expect(s.street).toBe("flop");
    s = act(s, 1, raise(100));
    s = act(s, 2, call);
    s = act(s, 3, allin); // 150
    s = act(s, 0, allin); // 210
    expect(getLegalActions(s)).toMatchObject({ seat: 1, canRaise: true, minRaiseTo: 310 });
  });

  it("you cannot raise when everyone else is all-in", () => {
    const s = play({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 300 }), dealerSeat: 0 }, [[0, call], [1, allin]]);
    expect(getLegalActions(s)).toMatchObject({ seat: 0, callAmount: 280, canRaise: false });
  });

  it("rejects illegal actions", () => {
    const s = threeHanded();
    expect(() => act(s, 1, call)).toThrow("Сейчас не ваш ход");
    expect(() => act(s, 0, check)).toThrow(IllegalActionError);
    expect(() => act(s, 0, raise(39))).toThrow(IllegalActionError);
    expect(() => act(s, 0, raise(1001))).toThrow(IllegalActionError);
    expect(() => act(s, 0, raise(45.5))).toThrow(IllegalActionError);
  });

  it("does not mutate the previous state", () => {
    const s = threeHanded();
    const snapshot = structuredClone(s);
    act(s, 0, raise(60));
    expect(s).toEqual(snapshot);
  });

  it("times out to check when possible, otherwise fold", () => {
    const s = threeHanded();
    expect(timeoutAction(s)).toEqual({ type: "fold" });
    const bb = play({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 1000, 2: 1000 }), dealerSeat: 0 }, [
      [0, call],
      [1, call],
    ]);
    expect(timeoutAction(bb)).toEqual({ type: "check" });
  });
});

describe("winning pots", () => {
  it("everyone folds to the big blind: the uncalled part goes back", () => {
    const s = play({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 1000, 2: 1000 }), dealerSeat: 0 }, [
      [0, fold],
      [1, fold],
    ]);
    expect(s.isComplete).toBe(true);
    expect(stacks(s)).toEqual({ 0: 1000, 1: 990, 2: 1010 });
    expect(s.awards).toEqual([{ seat: 2, amount: 20, potIndex: 0 }]);
    expect(s.events).toContainEqual({ type: "uncalledReturned", seat: 2, amount: 10 });
  });

  it("a bet that's folded to wins without showdown", () => {
    const s = play({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 1000 }), dealerSeat: 0 }, [
      [0, raise(60)],
      [1, fold],
    ]);
    expect(stacks(s)).toEqual({ 0: 1020, 1: 980 });
    expect(s.events.some((e) => e.type === "showdown")).toBe(false);
  });

  it("plays out the demo hand from the table UI", () => {
    // Seat 0 = hero with A♥K♥, seat 5 = villain with Q♠Q♦; board K♦ 7♠ 2♥ 9♣ 7♦.
    const deck = stackedDeck(
      1,
      { 0: ["Ah", "Kh"], 1: ["2c", "3c"], 2: ["4c", "5c"], 3: ["6c", "8c"], 4: ["Tc", "Jc"], 5: ["Qs", "Qd"] },
      ["Kd", "7s", "2h", "9c", "7d"],
    );
    const s = play(
      {
        config: BLINDS_10_20,
        players: seated({ 0: 2000, 1: 1850, 2: 3120, 3: 960, 4: 2450, 5: 1540 }),
        dealerSeat: 1,
        deck,
      },
      [
        [4, fold],
        [5, raise(60)],
        [0, raise(180)],
        [1, fold],
        [2, fold],
        [3, fold],
        [5, call],
        [5, check], // flop
        [0, raise(250)],
        [5, call],
        [5, raise(400)], // turn
        [0, call],
        [5, allin], // river: 710
        [0, call],
      ],
    );
    expect(s.isComplete).toBe(true);
    expect(s.board).toEqual(["Kd", "7s", "2h", "9c", "7d"]);
    expect(s.awards).toEqual([{ seat: 0, amount: 3110, potIndex: 0 }]);
    expect(stacks(s)).toMatchObject({ 0: 3570, 5: 0, 2: 3110, 3: 940 });
    const showdown = s.events.find((e) => e.type === "showdown");
    expect(showdown).toMatchObject({
      hands: [
        { seat: 0, label: "Две пары: короли и семёрки" },
        { seat: 5, label: "Две пары: дамы и семёрки" },
      ],
    });
  });

  it("builds side pots for three all-ins of different sizes", () => {
    // Dealer 0, SB 1, BB 2. Seat 0 has the best hand but the smallest stack.
    const deck = stackedDeck(0, { 0: ["Ah", "Ad"], 1: ["Kh", "Kd"], 2: ["Qh", "Qd"] }, ["2c", "7d", "9h", "Js", "4s"]);
    const s = play({ config: BLINDS_10_20, players: seated({ 0: 100, 1: 300, 2: 500 }), dealerSeat: 0, deck }, [
      [0, allin],
      [1, allin],
      [2, call],
    ]);
    expect(s.isComplete).toBe(true);
    expect(s.board).toHaveLength(5); // ran out automatically
    expect(s.awards).toEqual([
      { seat: 0, amount: 300, potIndex: 0 },
      { seat: 1, amount: 400, potIndex: 1 },
    ]);
    expect(stacks(s)).toEqual({ 0: 300, 1: 400, 2: 200 });
  });

  it("returns the uncalled part of an all-in that's bigger than the caller's stack", () => {
    const deck = stackedDeck(0, { 0: ["2h", "7d"], 1: ["Ah", "As"] }, ["Kc", "Qc", "8s", "5d", "3h"]);
    const s = play({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 300 }), dealerSeat: 0, deck }, [
      [0, allin],
      [1, call],
    ]);
    expect(s.events).toContainEqual({ type: "uncalledReturned", seat: 0, amount: 700 });
    expect(stacks(s)).toEqual({ 0: 700, 1: 600 });
  });

  it("splits a pot and gives the odd chip to the first winner left of the dealer", () => {
    // Blinds 5/10; seat 1 (SB) folds, leaving 25 in the pot; the board is a royal flush.
    const deck = stackedDeck(0, { 0: ["2h", "3d"], 1: ["4c", "5c"], 2: ["2d", "3h"] }, ["As", "Ks", "Qs", "Js", "Ts"]);
    const s = play(
      { config: { smallBlind: 5, bigBlind: 10 }, players: seated({ 0: 100, 1: 100, 2: 100 }), dealerSeat: 0, deck },
      [
        [0, call],
        [1, fold],
        [2, check],
        [2, check],
        [0, check],
        [2, check],
        [0, check],
        [2, check],
        [0, check],
      ],
    );
    expect(s.awards).toEqual([
      { seat: 2, amount: 13, potIndex: 0 },
      { seat: 0, amount: 12, potIndex: 0 },
    ]);
    expect(stacks(s)).toEqual({ 0: 102, 1: 95, 2: 103 });
  });

  it("a big blind too short to post goes all-in and the hand runs out", () => {
    const s = play({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 15 }), dealerSeat: 0 }, [[0, call]]);
    expect(s.isComplete).toBe(true);
    expect(s.board).toHaveLength(5);
    expect(totalChips(s)).toBe(1015);
    // Seat 0 only risked 15 of the 20 they put in.
    expect(s.events).toContainEqual({ type: "uncalledReturned", seat: 0, amount: 5 });
  });

  it("rejects actions after the hand is over", () => {
    const s = play({ config: BLINDS_10_20, players: seated({ 0: 1000, 1: 1000 }), dealerSeat: 0 }, [[0, fold]]);
    expect(getLegalActions(s)).toBeNull();
    expect(() => act(s, 1, check)).toThrow("Раздача уже завершена");
  });
});

describe("computePots", () => {
  it("folded chips stay in the pot but folded players can't win it", () => {
    expect(
      computePots([
        { seat: 0, totalBet: 50, folded: true },
        { seat: 1, totalBet: 100, folded: false },
        { seat: 2, totalBet: 300, folded: false },
        { seat: 3, totalBet: 300, folded: false },
      ]),
    ).toEqual([
      { amount: 350, eligible: [1, 2, 3] },
      { amount: 400, eligible: [2, 3] },
    ]);
  });
});
