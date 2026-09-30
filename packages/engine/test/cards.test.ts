import { describe, expect, it } from "vitest";
import { createDeck, secureRandomInt, shuffle } from "../src/cards";
import { seededRandom } from "./helpers";

describe("deck", () => {
  it("has 52 unique cards", () => {
    const deck = createDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck).size).toBe(52);
  });

  it("shuffle returns a permutation and leaves the input untouched", () => {
    const deck = createDeck();
    const shuffled = shuffle(deck, seededRandom(1).int);
    expect(shuffled).not.toEqual(deck);
    expect([...shuffled].sort()).toEqual([...deck].sort());
    expect(deck).toEqual(createDeck());
  });

  it("secure random ints stay in range and cover every value", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const n = secureRandomInt(7);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(7);
      seen.add(n);
    }
    expect(seen.size).toBe(7);
  });

  it("secure shuffle puts each card in each position roughly equally often", () => {
    // Ace of spades position over many shuffles of a 4-card deck.
    const counts = [0, 0, 0, 0];
    const runs = 8000;
    for (let i = 0; i < runs; i++) counts[shuffle(["As", "Kd", "7c", "2h"]).indexOf("As")]++;
    for (const c of counts) expect(Math.abs(c - runs / 4)).toBeLessThan(runs * 0.03);
  });
});
