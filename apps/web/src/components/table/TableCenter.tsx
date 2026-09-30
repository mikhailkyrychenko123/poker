import type { Card } from "@poker/engine";
import type { ReactNode } from "react";
import { formatChips } from "@/lib/format";
import { ChipStack } from "./Chips";
import { BOARD_POS, POT_POS } from "./layout";
import { PlayingCard } from "./PlayingCard";

/** Total pot label (including current bets) above the collected chips. */
export function Pot({ collected, total }: { collected: number; total: number }) {
  if (total === 0) return null;
  return (
    <div
      className="absolute z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5"
      style={{ left: POT_POS.x, top: POT_POS.y }}
    >
      <span className="rounded-full bg-black/55 px-3 py-0.5 text-[14px] text-cream/90 shadow">
        Банк: <b className="text-cream">{formatChips(total)}</b>
      </span>
      {collected > 0 && <ChipStack amount={collected} />}
    </div>
  );
}

/** A notice in the middle of the felt, e.g. while waiting for players. */
export function TableMessage({ children }: { children: ReactNode }) {
  return (
    <div
      className="absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-lg bg-black/55 px-5 py-2.5 text-center font-slab text-[20px] text-cream shadow-lg"
      style={{ left: BOARD_POS.x, top: BOARD_POS.y }}
    >
      {children}
    </div>
  );
}

export function Board({ cards, winningCards }: { cards: Card[]; winningCards?: Card[] }) {
  return (
    <div
      className="absolute z-20 flex -translate-x-1/2 -translate-y-1/2 gap-1.5"
      style={{ left: BOARD_POS.x, top: BOARD_POS.y }}
    >
      {cards.map((card) => (
        <div key={card} className="anim-flip">
          <PlayingCard card={card} size="lg" dimmed={!!winningCards && !winningCards.includes(card)} />
        </div>
      ))}
    </div>
  );
}
