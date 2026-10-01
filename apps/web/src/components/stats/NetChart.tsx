"use client";

import type { StatsResponse } from "@poker/protocol";
import { type PointerEvent, useMemo, useRef, useState } from "react";
import { formatChips } from "@/lib/format";

// Categorical slots validated (dataviz validator, dark mode) against the chart surface #1c0f07.
export const SERIES_COLORS = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300", "#9085e9", "#e66767"];
const SURFACE = "#1c0f07";

const W = 720;
const H = 280;
const PAD = { top: 16, right: 16, bottom: 28, left: 56 };
/** With up to four players the lines get name labels at their ends, so they need room on the right. */
const DIRECT_LABEL_LIMIT = 4;
const LABEL_ROOM = 96;

type Chart = NonNullable<StatsResponse["chart"]>;

/** Running net per player over the hands of one game, with a crosshair tooltip. */
export function NetChart({ chart, colorOf }: { chart: Chart; colorOf: (userId: string) => string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const labelled = chart.series.length <= DIRECT_LABEL_LIMIT;
  const right = PAD.right + (labelled ? LABEL_ROOM : 0);

  const { x, y, ticks } = useMemo(() => {
    const values = chart.series.flatMap((s) => s.net.filter((v): v is number => v !== null));
    const max = Math.max(0, ...values);
    const min = Math.min(0, ...values);
    const span = max - min || 1;
    const n = chart.handNumbers.length;
    const xOf = (i: number) => PAD.left + (n === 1 ? 0.5 : i / (n - 1)) * (W - PAD.left - right);
    const yOf = (v: number) => PAD.top + ((max - v) / span) * (H - PAD.top - PAD.bottom);
    return { x: xOf, y: yOf, ticks: niceTicks(min, max) };
  }, [chart, right]);

  const n = chart.handNumbers.length;
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const t = (px - PAD.left) / (W - PAD.left - right);
    setHover(Math.max(0, Math.min(n - 1, Math.round(t * (n - 1)))));
  };

  const path = (net: (number | null)[]) =>
    net
      .map((v, i) => (v === null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`))
      .reduce<string>((d, point, i) => (point === null ? d : `${d}${d && net[i - 1] !== null ? "L" : "M"}${point}`), "");

  const hovered =
    hover === null
      ? []
      : chart.series
          .map((s) => ({ ...s, value: s.net[hover] }))
          .filter((s): s is typeof s & { value: number } => s.value !== null)
          .sort((a, b) => b.value - a.value);

  return (
    <div className="relative">
      {/* legend: identity is never color alone */}
      <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-cream/85">
        {chart.series.map((s) => (
          <li key={s.userId} className="flex items-center gap-1.5">
            <span className="inline-block h-[3px] w-4 rounded-full" style={{ background: colorOf(s.userId) }} />
            {s.name}
          </li>
        ))}
      </ul>

      <div className="rounded-lg p-2" style={{ background: SURFACE }}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full touch-none select-none"
          role="img"
          aria-label="Итог каждого игрока по ходу игры"
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={W - right}
                y1={y(t)}
                y2={y(t)}
                stroke={t === 0 ? "rgba(243,230,200,.45)" : "rgba(243,230,200,.1)"}
                strokeWidth={1}
              />
              <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="rgba(243,230,200,.6)">
                {formatChips(t)}
              </text>
            </g>
          ))}
          <text x={PAD.left} y={H - 8} fontSize="11" fill="rgba(243,230,200,.6)">
            раздача #{chart.handNumbers[0]}
          </text>
          <text x={W - right} y={H - 8} textAnchor="end" fontSize="11" fill="rgba(243,230,200,.6)">
            #{chart.handNumbers[n - 1]}
          </text>

          {chart.series.map((s) => (
            <path
              key={s.userId}
              d={path(s.net)}
              fill="none"
              stroke={colorOf(s.userId)}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

          {labelled &&
            endLabels(chart, y).map((l) => (
              <g key={l.userId}>
                <circle cx={x(n - 1)} cy={l.lineY} r={3} fill={colorOf(l.userId)} />
                <text x={x(n - 1) + 8} y={l.labelY + 4} fontSize="12" fill="rgba(243,230,200,.85)">
                  {l.name.length > 12 ? `${l.name.slice(0, 11)}…` : l.name}
                </text>
              </g>
            ))}

          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="rgba(243,230,200,.4)" strokeWidth={1} />
              {hovered.map((s) => (
                <circle key={s.userId} cx={x(hover)} cy={y(s.value)} r={4} fill={colorOf(s.userId)} stroke={SURFACE} strokeWidth={2} />
              ))}
            </g>
          )}
        </svg>
      </div>

      {hover !== null && (
        <div
          className="pointer-events-none absolute top-8 z-10 min-w-[170px] rounded-lg border border-black/50 bg-[#2e190d] px-3 py-2 text-[13px] text-cream shadow-lg"
          style={x(hover) > W / 2 ? { left: 12 } : { right: 12 }}
        >
          <div className="mb-1 text-cream/60">После раздачи #{chart.handNumbers[hover]}</div>
          {hovered.map((s) => (
            <div key={s.userId} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-2 rounded-full" style={{ background: colorOf(s.userId) }} />
                {s.name}
              </span>
              <b>
                {s.value > 0 ? "+" : ""}
                {formatChips(s.value)}
              </b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Name labels at the end of each line, nudged apart so they never overlap. */
function endLabels(chart: Chart, y: (v: number) => number) {
  const GAP = 14;
  const labels = chart.series
    .map((s) => ({ userId: s.userId, name: s.name, last: s.net.at(-1) }))
    .filter((s): s is typeof s & { last: number } => s.last !== null && s.last !== undefined)
    .map((s) => ({ ...s, lineY: y(s.last), labelY: y(s.last) }))
    .sort((a, b) => a.lineY - b.lineY);
  for (let i = 1; i < labels.length; i++) {
    labels[i].labelY = Math.max(labels[i].labelY, labels[i - 1].labelY + GAP);
  }
  return labels;
}

/** About five round tick values covering [min, max], always including 0. */
function niceTicks(min: number, max: number) {
  const span = max - min || 1;
  const raw = span / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
  const ticks: number[] = [];
  for (let t = Math.ceil(min / step) * step; t <= max + 1e-9; t += step) ticks.push(Math.round(t) || 0); // "|| 0" turns -0 into 0
  return ticks.includes(0) ? ticks : [...ticks, 0].sort((a, b) => a - b);
}
