import { formatChips } from "@/lib/format";
import type { Point } from "./layout";

const DENOMINATIONS = [
  { value: 1000, top: "#e0b43a", side: "#9a7415", edge: "#fff3c4" },
  { value: 500, top: "#7b3fb0", side: "#4c2270", edge: "#efe3ff" },
  { value: 100, top: "#2a2724", side: "#0e0d0c", edge: "#e8dcc0" },
  { value: 25, top: "#23804a", side: "#12502c", edge: "#f3e6c8" },
  { value: 5, top: "#c0392b", side: "#7a1f16", edge: "#f3e6c8" },
  { value: 1, top: "#ece3cf", side: "#b3a888", edge: "#2a5bb3" },
] as const;

type Denomination = (typeof DENOMINATIONS)[number];

const MAX_PER_COLUMN = 8;
const MAX_COLUMNS = 4;
const CHIP_STEP = 3.5;

function toColumns(amount: number) {
  const columns: { denom: Denomination; count: number }[] = [];
  let rest = amount;
  for (const denom of DENOMINATIONS) {
    let count = Math.floor(rest / denom.value);
    rest -= count * denom.value;
    while (count > 0 && columns.length < MAX_COLUMNS) {
      const n = Math.min(count, MAX_PER_COLUMN);
      columns.push({ denom, count: n });
      count -= n;
    }
  }
  return columns;
}

export function ChipStack({ amount }: { amount: number }) {
  return (
    <div className="flex items-end gap-[2px]">
      {toColumns(amount).map((col, i) => (
        <div key={i} className="relative w-[24px]" style={{ height: 15 + (col.count - 1) * CHIP_STEP }}>
          {Array.from({ length: col.count }, (_, j) => (
            <Chip key={j} denom={col.denom} bottom={j * CHIP_STEP} />
          ))}
        </div>
      ))}
    </div>
  );
}

function Chip({ denom, bottom }: { denom: Denomination; bottom: number }) {
  return (
    <svg className="absolute left-0" style={{ bottom }} width="24" height="15" viewBox="0 0 24 15" aria-hidden>
      <ellipse cx="12" cy="9" rx="11.5" ry="5.5" fill={denom.side} />
      <rect x=".5" y="6" width="23" height="3" fill={denom.side} />
      <ellipse cx="12" cy="6" rx="11.5" ry="5.5" fill={denom.top} />
      <ellipse cx="12" cy="6" rx="10" ry="4.6" fill="none" stroke={denom.edge} strokeWidth="1.8" strokeDasharray="2.6 3.2" />
      <ellipse cx="12" cy="6" rx="6" ry="2.8" fill="none" stroke={denom.edge} strokeOpacity=".5" strokeWidth=".8" />
    </svg>
  );
}

/** Chips in front of a player: the current bet, or the pot pushed to a winner. */
export function BetSpot({ pos, amount, win = false }: { pos: Point; amount: number; win?: boolean }) {
  return (
    <div
      className="absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5"
      style={{ left: pos.x, top: pos.y }}
    >
      <div key={amount} className="anim-pop flex items-center gap-1.5">
        <ChipStack amount={amount} />
        <span
          className={`rounded-full px-2 py-px text-[13px] font-bold shadow-[0_2px_4px_rgba(0,0,0,.5)] ${
            win ? "bg-[#e0b43a] text-[#2a1608]" : "bg-black/70 text-cream"
          }`}
        >
          {win ? "+" : ""}
          {formatChips(amount)}
        </span>
      </div>
    </div>
  );
}

export function DealerButton({ pos }: { pos: Point }) {
  return (
    <div
      className="absolute z-20 grid size-[28px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-[#8a6a2a] bg-[radial-gradient(circle_at_35%_30%,#fff8e6,#e9dbb6_60%,#c9b27a)] font-western text-[14px] text-[#3a1f0e] shadow-[0_3px_6px_rgba(0,0,0,.6)] transition-[left,top] duration-500"
      style={{ left: pos.x, top: pos.y }}
      title="Дилер"
    >
      D
    </div>
  );
}
