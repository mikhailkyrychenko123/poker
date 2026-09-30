// Poker engine: shared by the web client (types) and the game server (rules).
// Game logic arrives in stage 2; for now only the card model lives here.

export const SUITS = ["s", "h", "d", "c"] as const;
export const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K", "A"] as const;

export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];

/** Card in short notation: rank + suit, e.g. "As" = ace of spades, "Td" = ten of diamonds. */
export type Card = `${Rank}${Suit}`;
