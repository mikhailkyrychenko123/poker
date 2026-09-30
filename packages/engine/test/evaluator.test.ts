import { describe, expect, it } from "vitest";
import type { Card } from "../src/cards";
import { HandCategory, evaluateHand } from "../src/evaluator";

const hand = (cards: string) => evaluateHand(cards.split(" ") as Card[]);
const beats = (a: string, b: string) => hand(a).score > hand(b).score;

describe("hand categories and labels", () => {
  it.each([
    ["As Ks Qs Js Ts", HandCategory.StraightFlush, "Роял-флеш"],
    ["9h 8h 7h 6h 5h 2c Kd", HandCategory.StraightFlush, "Стрит-флеш до девятки"],
    ["5d 4d 3d 2d Ad", HandCategory.StraightFlush, "Стрит-флеш до пятёрки"],
    ["7s 7h 7d 7c Kd 2s 3h", HandCategory.Quads, "Каре: семёрки"],
    ["Kh Kd Ks 7c 7d 2h 3s", HandCategory.FullHouse, "Фулл-хаус: короли и семёрки"],
    ["Ah Th 7h 4h 2h Kc Kd", HandCategory.Flush, "Флеш до туза"],
    ["Ts 9h 8d 7c 6s 2h 2d", HandCategory.Straight, "Стрит до десятки"],
    ["Ah 2d 3c 4s 5h Kd Kc", HandCategory.Straight, "Стрит до пятёрки"],
    ["Qs Qh Qd 9c 4s 2h 7d", HandCategory.Trips, "Тройка: дамы"],
    ["Ah Kh Kd 7s 2h 9c 7d", HandCategory.TwoPair, "Две пары: короли и семёрки"],
    ["Jh Jd 8s 6c 3d 2h 9s", HandCategory.Pair, "Пара: валеты"],
    ["Ah Qd 9s 7c 4d 3h 2s", HandCategory.HighCard, "Старшая карта: туз"],
  ] as const)("%s → %s", (cards, category, label) => {
    const value = hand(cards);
    expect(value.category).toBe(category);
    expect(value.label).toBe(label);
    expect(value.cards).toHaveLength(5);
  });
});

describe("comparisons", () => {
  it("orders categories", () => {
    const ladder = [
      "Ah Qd 9s 7c 4d", // high card
      "2h 2d 9s 7c 4d", // pair
      "2h 2d 3s 3c 4d", // two pair
      "2h 2d 2s 7c 4d", // trips
      "Ah 2d 3s 4c 5d", // wheel
      "2h 3h 4h 5h 7h", // flush
      "2h 2d 2s 3c 3d", // full house
      "2h 2d 2s 2c 3d", // quads
      "Ah 2h 3h 4h 5h", // steel wheel
    ];
    for (let i = 1; i < ladder.length; i++) expect(beats(ladder[i], ladder[i - 1])).toBe(true);
  });

  it("a six-high straight beats the wheel", () => {
    expect(beats("2h 3d 4s 5c 6d", "Ah 2d 3s 4c 5d")).toBe(true);
  });

  it("uses kickers", () => {
    expect(beats("Ah 9c 7d 4s 2h Kd Qc", "Ah 9c 7d 4s 2h Kc Jd")).toBe(true);
    expect(beats("Ah Ad Kc 7s 4d", "As Ac Qd 7h 4c")).toBe(true);
  });

  it("picks the best two pair and kicker out of three pairs", () => {
    const value = hand("Ah Ad Kc Kd Qh Qs Jc");
    expect(value.label).toBe("Две пары: тузы и короли");
    expect(value.cards.map((c) => c[0])).toEqual(["A", "A", "K", "K", "Q"]);
  });

  it("prefers the higher full house from two sets of trips", () => {
    expect(hand("Kh Kd Ks 7c 7d 7h 2c").label).toBe("Фулл-хаус: короли и семёрки");
  });

  it("orders the wheel with the ace last", () => {
    expect(hand("Ah 2d 3c 4s 5h").cards.map((c) => c[0])).toEqual(["5", "4", "3", "2", "A"]);
  });

  it("gives equal scores when the board plays", () => {
    expect(hand("As Ks Qs Js Ts 2h 3d").score).toBe(hand("As Ks Qs Js Ts 4c 5c").score);
  });

  it("ignores suits when comparing equal ranks", () => {
    expect(hand("Ah Kd 9s 7c 4d").score).toBe(hand("Ac Ks 9d 7h 4s").score);
  });
});
