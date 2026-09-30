import { describe, expect, it } from "vitest";
import { type HandState, type PlayerAction, act, getLegalActions, nextDealerSeat, startHand } from "../src/game";
import { seededRandom, totalChips } from "./helpers";

// Plays thousands of random (but legal) actions and checks invariants that
// must hold no matter what: chips are never created or lost, stacks never go
// negative, every hand ends, and the board always has five cards at showdown.

function randomAction(state: HandState, rnd: ReturnType<typeof seededRandom>): PlayerAction {
  const legal = getLegalActions(state)!;
  const roll = rnd.next();
  if (legal.canRaise && roll < 0.25) {
    const to = legal.minRaiseTo + rnd.int(legal.maxRaiseTo - legal.minRaiseTo + 1);
    return { type: "raise", to };
  }
  if (legal.canRaise && roll < 0.3) return { type: "allin" };
  if (roll < 0.45 && !legal.canCheck) return { type: "fold" };
  return legal.canCheck ? { type: "check" } : { type: "call" };
}

describe("random play", () => {
  it("keeps every invariant over a few thousand hands", () => {
    const rnd = seededRandom(2026);
    let hands = 0;
    let sidePots = 0;
    let splitPots = 0;

    // Random players shove a lot and bust fast, so run many short sessions.
    for (let session = 0; session < 300; session++) {
      const seatCount = 2 + rnd.int(5); // 2–6 players
      const config = { smallBlind: 10, bigBlind: 20, ante: rnd.int(2) ? 5 : 0 };
      let players = Array.from({ length: seatCount }, (_, i) => ({
        seat: i * 2, // leave gaps between seats
        id: `p${i}`,
        stack: 25 + rnd.int(3000),
      }));
      let dealer: number | null = null;

      for (let h = 0; h < 30 && players.length >= 2; h++) {
        dealer = nextDealerSeat(dealer, players.map((p) => p.seat));
        let state = startHand({ config, players, dealerSeat: dealer, randomInt: rnd.int });
        const chips = totalChips(state);

        let steps = 0;
        while (!state.isComplete) {
          state = act(state, state.toAct!, randomAction(state, rnd));
          expect(totalChips(state)).toBe(chips);
          expect(state.players.every((p) => p.stack >= 0)).toBe(true);
          expect(++steps).toBeLessThan(200);
        }

        expect(totalChips(state)).toBe(chips);
        expect(state.awards.reduce((sum, a) => sum + a.amount, 0)).toBe(
          state.players.reduce((sum, p) => sum + p.totalBet, 0),
        );
        if (state.events.some((e) => e.type === "showdown")) expect(state.board).toHaveLength(5);
        if (state.awards.some((a) => a.potIndex > 0)) sidePots++;
        if (state.awards.some((a, i) => state.awards.findIndex((b) => b.potIndex === a.potIndex) !== i)) splitPots++;

        players = state.players.filter((p) => p.stack > 0).map(({ seat, id, stack }) => ({ seat, id, stack }));
        hands++;
      }
    }
    expect(hands).toBeGreaterThan(2000);
    // Make sure the tricky paths were actually exercised.
    expect(sidePots).toBeGreaterThan(20);
    expect(splitPots).toBeGreaterThan(5);
  });
});
