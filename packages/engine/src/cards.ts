export const SUITS = ["s", "h", "d", "c"] as const;
export const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K", "A"] as const;

export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];

/** Card in short notation: rank + suit, e.g. "As" = ace of spades, "Td" = ten of diamonds. */
export type Card = `${Rank}${Suit}`;

export const rankOf = (card: Card) => card[0] as Rank;
export const suitOf = (card: Card) => card[1] as Suit;

export const rankText = (rank: Rank) => (rank === "T" ? "10" : rank);

// U+FE0E keeps the symbols from turning into emoji.
const SUIT_SYMBOL: Record<Suit, string> = { s: "♠︎", h: "♥︎", d: "♦︎", c: "♣︎" };

/** "Td" → "10♦". */
export const cardText = (card: Card) => `${rankText(rankOf(card))}${SUIT_SYMBOL[suitOf(card)]}`;

/** 2 → 2 … T → 10, J → 11, Q → 12, K → 13, A → 14. */
export const rankValue = (rank: Rank) => RANKS.indexOf(rank) + 2;

export function createDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank): Card => `${rank}${suit}`));
}

/** Returns an integer in [0, maxExclusive). */
export type RandomInt = (maxExclusive: number) => number;

const UINT32_RANGE = 0x1_0000_0000;

/** Cryptographically secure and unbiased (rejection sampling avoids modulo bias). */
export const secureRandomInt: RandomInt = (maxExclusive) => {
  const limit = Math.floor(UINT32_RANGE / maxExclusive) * maxExclusive;
  const buffer = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buffer);
    if (buffer[0] < limit) return buffer[0] % maxExclusive;
  }
};

/** Fisher–Yates shuffle; returns a new array. */
export function shuffle<T>(items: readonly T[], randomInt: RandomInt = secureRandomInt): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
