import type { Card } from "@poker/engine";

const chipsFormat = new Intl.NumberFormat("ru-RU");

export const formatChips = (amount: number) => chipsFormat.format(amount);

// U+FE0E keeps the symbols from turning into emoji.
const SUIT_SYMBOL = { s: "♠︎", h: "♥︎", d: "♦︎", c: "♣︎" } as const;

export const rankText = (rank: string) => (rank === "T" ? "10" : rank);

export const cardText = (card: Card) =>
  `${rankText(card[0])}${SUIT_SYMBOL[card[1] as keyof typeof SUIT_SYMBOL]}`;
