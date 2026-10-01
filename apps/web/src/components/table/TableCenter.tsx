import type { Card } from "@poker/engine";
import type { ReactNode } from "react";
import { formatChips } from "@/lib/format";
import { ChipStack } from "./Chips";
import type { Point } from "./layout";
import { type CardSize, PlayingCard } from "./PlayingCard";

/** Total pot label (including current bets) above the collected chips. */
export function Pot({ pos, collected, total }: { pos: Point; collected: number; total: number }) {
  if (total === 0) return null;
  return (
    <div
      className="absolute z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5"
      style={{ left: pos.x, top: pos.y }}
    >
      <span className="whitespace-nowrap rounded-full bg-black/55 px-3 py-0.5 text-[14px] text-cream/90 shadow">
        Банк: <b className="text-cream">{formatChips(total)}</b>
      </span>
      {collected > 0 && <ChipStack amount={collected} />}
    </div>
  );
}

/** A notice in the middle of the felt, e.g. while waiting for players. */
export function TableMessage({ pos, compact, children }: { pos: Point; compact: boolean; children: ReactNode }) {
  return (
    <div
      className={`absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-lg bg-black/55 text-center font-slab text-cream shadow-lg ${
        compact ? "w-[230px] px-3 py-2 text-[15px]" : "px-5 py-2.5 text-[20px]"
      }`}
      style={{ left: pos.x, top: pos.y }}
    >
      {children}
    </div>
  );
}

export function Board({
  pos,
  cardSize,
  cards,
  winningCards,
}: {
  pos: Point;
  cardSize: CardSize;
  cards: Card[];
  winningCards?: Card[];
}) {
  return (
    <div className="absolute z-20 flex -translate-x-1/2 -translate-y-1/2 gap-1" style={{ left: pos.x, top: pos.y }}>
      {cards.map((card) => (
        <div key={card} className="anim-flip">
          <PlayingCard card={card} size={cardSize} dimmed={!!winningCards && !winningCards.includes(card)} />
        </div>
      ))}
    </div>
  );
}
