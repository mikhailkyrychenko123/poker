import { type Card, rankOf, rankValue, suitOf } from "./cards";

export const HandCategory = {
  HighCard: 0,
  Pair: 1,
  TwoPair: 2,
  Trips: 3,
  Straight: 4,
  Flush: 5,
  FullHouse: 6,
  Quads: 7,
  StraightFlush: 8,
} as const;

export type HandCategory = (typeof HandCategory)[keyof typeof HandCategory];

export type HandValue = {
  category: HandCategory;
  /** Comparable across all hands: higher wins, equal means a split. */
  score: number;
  /** The best five cards, most significant first. */
  cards: Card[];
  /** Human-readable name in Russian, e.g. "Две пары: короли и семёрки". */
  label: string;
};

/** Best five-card hand out of 5–7 cards. */
export function evaluateHand(cards: readonly Card[]): HandValue {
  if (cards.length < 5 || cards.length > 7) {
    throw new Error(`Expected 5–7 cards, got ${cards.length}`);
  }
  let best: FiveCardValue | null = null;
  for (const five of combinations(cards, 5)) {
    const value = evaluateFive(five);
    if (!best || value.score > best.score) best = value;
  }
  return { ...best!, label: describe(best!) };
}

export const compareHands = (a: HandValue, b: HandValue) => a.score - b.score;

type FiveCardValue = Omit<HandValue, "label"> & { ranks: number[] };

function evaluateFive(cards: Card[]): FiveCardValue {
  const values = cards.map((c) => rankValue(rankOf(c))).sort((a, b) => b - a);
  const isFlush = cards.every((c) => suitOf(c) === suitOf(cards[0]));

  let straightHigh = 0;
  if (new Set(values).size === 5) {
    if (values[0] - values[4] === 4) straightHigh = values[0];
    else if (values[0] === 14 && values[1] === 5) straightHigh = 5; // A-2-3-4-5, the "wheel"
  }

  // [rank, count] sorted by count, then rank: e.g. a full house K-K-K-7-7 → [[13,3],[7,2]]
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  const groups = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const groupRanks = groups.map(([rank]) => rank);

  let category: HandCategory;
  let ranks: number[];
  if (straightHigh && isFlush) [category, ranks] = [HandCategory.StraightFlush, [straightHigh]];
  else if (groups[0][1] === 4) [category, ranks] = [HandCategory.Quads, groupRanks];
  else if (groups[0][1] === 3 && groups[1][1] === 2) [category, ranks] = [HandCategory.FullHouse, groupRanks];
  else if (isFlush) [category, ranks] = [HandCategory.Flush, values];
  else if (straightHigh) [category, ranks] = [HandCategory.Straight, [straightHigh]];
  else if (groups[0][1] === 3) [category, ranks] = [HandCategory.Trips, groupRanks];
  else if (groups[0][1] === 2 && groups[1][1] === 2) [category, ranks] = [HandCategory.TwoPair, groupRanks];
  else if (groups[0][1] === 2) [category, ranks] = [HandCategory.Pair, groupRanks];
  else [category, ranks] = [HandCategory.HighCard, values];

  // Pack category + up to five tiebreak ranks into one base-16 number.
  const padded = [...ranks, 0, 0, 0, 0, 0].slice(0, 5);
  const score = padded.reduce((acc, r) => acc * 16 + r, category);

  return { category, score, ranks, cards: orderCards(cards, counts, straightHigh === 5) };
}

function orderCards(cards: Card[], counts: Map<number, number>, isWheel: boolean): Card[] {
  const value = (c: Card) => {
    const v = rankValue(rankOf(c));
    return isWheel && v === 14 ? 1 : v;
  };
  return [...cards].sort(
    (a, b) => counts.get(rankValue(rankOf(b)))! - counts.get(rankValue(rankOf(a)))! || value(b) - value(a),
  );
}

function* combinations<T>(items: readonly T[], k: number, start = 0, picked: T[] = []): Generator<T[]> {
  if (picked.length === k) {
    yield [...picked];
    return;
  }
  for (let i = start; i <= items.length - (k - picked.length); i++) {
    picked.push(items[i]);
    yield* combinations(items, k, i + 1, picked);
    picked.pop();
  }
}

// ---------- Russian labels ----------

const RANK_NAMES: Record<number, { one: string; many: string; of: string }> = {
  2: { one: "двойка", many: "двойки", of: "двойки" },
  3: { one: "тройка", many: "тройки", of: "тройки" },
  4: { one: "четвёрка", many: "четвёрки", of: "четвёрки" },
  5: { one: "пятёрка", many: "пятёрки", of: "пятёрки" },
  6: { one: "шестёрка", many: "шестёрки", of: "шестёрки" },
  7: { one: "семёрка", many: "семёрки", of: "семёрки" },
  8: { one: "восьмёрка", many: "восьмёрки", of: "восьмёрки" },
  9: { one: "девятка", many: "девятки", of: "девятки" },
  10: { one: "десятка", many: "десятки", of: "десятки" },
  11: { one: "валет", many: "валеты", of: "валета" },
  12: { one: "дама", many: "дамы", of: "дамы" },
  13: { one: "король", many: "короли", of: "короля" },
  14: { one: "туз", many: "тузы", of: "туза" },
};

function describe({ category, ranks }: FiveCardValue): string {
  const [a, b] = ranks.map((r) => RANK_NAMES[r]);
  switch (category) {
    case HandCategory.StraightFlush:
      return ranks[0] === 14 ? "Роял-флеш" : `Стрит-флеш до ${a.of}`;
    case HandCategory.Quads:
      return `Каре: ${a.many}`;
    case HandCategory.FullHouse:
      return `Фулл-хаус: ${a.many} и ${b.many}`;
    case HandCategory.Flush:
      return `Флеш до ${a.of}`;
    case HandCategory.Straight:
      return `Стрит до ${a.of}`;
    case HandCategory.Trips:
      return `Тройка: ${a.many}`;
    case HandCategory.TwoPair:
      return `Две пары: ${a.many} и ${b.many}`;
    case HandCategory.Pair:
      return `Пара: ${a.many}`;
    default:
      return `Старшая карта: ${a.one}`;
  }
}
