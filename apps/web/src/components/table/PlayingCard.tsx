import type { Card, Rank, Suit } from "@poker/engine";
import { rankText } from "@/lib/format";

const SIZES = {
  xs: { width: 30, height: 42, fontSize: 10 },
  sm: { width: 46, height: 64, fontSize: 15 },
  md: { width: 60, height: 84, fontSize: 19 },
  lg: { width: 62, height: 87, fontSize: 20 },
} as const;

export type CardSize = keyof typeof SIZES;

/** A card face, or its back when `card` is null. */
export function PlayingCard({ card, size = "md", dimmed = false }: { card: Card | null; size?: CardSize; dimmed?: boolean }) {
  const style = SIZES[size];

  if (!card) {
    return (
      <div className="card-back relative grid place-items-center rounded-[6px]" style={style}>
        <svg viewBox="0 0 100 100" className="size-[45%] text-[#e8c35a] opacity-80" aria-hidden>
          <path
            fill="currentColor"
            d="M50 4 L61 36 L95 36 L68 56 L78 90 L50 70 L22 90 L32 56 L5 36 L39 36 Z"
          />
        </svg>
      </div>
    );
  }

  const rank = card[0] as Rank;
  const suit = card[1] as Suit;
  const red = suit === "h" || suit === "d";

  return (
    <div
      className={`card-face relative select-none rounded-[6px] transition-[filter] duration-300 ${
        red ? "text-[#b3261e]" : "text-[#1c1a17]"
      } ${dimmed ? "brightness-[.45]" : ""}`}
      style={style}
      aria-label={card}
    >
      <div className="absolute left-[0.22em] top-[0.12em] flex flex-col items-center leading-none">
        <span className="font-bold tracking-tighter">{rankText(rank)}</span>
        <SuitIcon suit={suit} className="mt-[0.1em] size-[0.72em]" />
      </div>
      <SuitIcon suit={suit} className="absolute right-[0.2em] top-[1.3em] size-[1.5em]" />
    </div>
  );
}

export function SuitIcon({ suit, className }: { suit: Suit; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} fill="currentColor" aria-hidden>
      {suit === "s" && (
        <path d="M50 5 C50 5 10 40 10 62 C10 78 24 88 38 84 C44 82 47 78 48 75 C47 85 43 93 34 96 L66 96 C57 93 53 85 52 75 C53 78 56 82 62 84 C76 88 90 78 90 62 C90 40 50 5 50 5 Z" />
      )}
      {suit === "h" && (
        <path d="M50 92 C50 92 6 62 6 33 C6 17 18 7 32 7 C41 7 47 12 50 20 C53 12 59 7 68 7 C82 7 94 17 94 33 C94 62 50 92 50 92 Z" />
      )}
      {suit === "d" && <path d="M50 3 L86 50 L50 97 L14 50 Z" />}
      {suit === "c" && (
        <>
          <circle cx="50" cy="29" r="19" />
          <circle cx="28" cy="58" r="19" />
          <circle cx="72" cy="58" r="19" />
          <path d="M45 55 C45 75 41 88 32 96 L68 96 C59 88 55 75 55 55 Z" />
        </>
      )}
    </svg>
  );
}
