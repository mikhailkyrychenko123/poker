"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { DEMO_HAND } from "@/lib/demo-hand";
import { formatChips } from "@/lib/format";
import type { ActionType, LogEntry, Street, TableView } from "@/lib/table-view";
import { ActionPanel } from "./ActionPanel";
import { BetSpot, DealerButton } from "./Chips";
import { SEAT_LAYOUT, TABLE, screenPosition } from "./layout";
import { SaloonProps } from "./SaloonProps";
import { EmptySeat, Seat } from "./Seat";
import { Stage } from "./Stage";
import { Board, Pot } from "./TableCenter";
import { TableFelt } from "./TableFelt";
import { TableLog } from "./TableLog";

const STREET_LABEL: Record<Street, string> = {
  preflop: "Префлоп",
  flop: "Флоп",
  turn: "Тёрн",
  river: "Ривер",
  showdown: "Вскрытие",
};

const ACTION_TEXT: Record<ActionType, string> = {
  fold: "фолд",
  check: "чек",
  call: "колл",
  bet: "ставка",
  raise: "рейз до",
  allin: "ва-банк",
};

const TABLE_CENTER = { x: TABLE.cx, y: TABLE.cy };

export function TableScreen() {
  const [step, setStep] = useState(0);
  const [localLog, setLocalLog] = useState<LogEntry[]>([]);

  const { view } = DEMO_HAND[step];
  const log = [...DEMO_HAND.slice(0, step + 1).flatMap((s) => s.log), ...localLog];

  const hero = view.seats.find((s) => s.index === view.heroSeat)?.player ?? null;
  const bets = view.seats.reduce((sum, s) => sum + (s.player?.bet ?? 0), 0);
  const collected = view.pots.reduce((sum, p) => sum + p, 0);

  const handleAction = (type: ActionType, amount?: number) => {
    const text = `(демо) Вы нажали: ${ACTION_TEXT[type]}${amount ? ` ${formatChips(amount)}` : ""}`;
    setLocalLog((l) => [...l, { kind: "system", text }]);
  };

  return (
    <div className="flex h-dvh flex-col">
      <TableHeader view={view} step={step} onStep={setStep} />
      <Stage>
        <TableFelt />

        {view.seats.map(({ index, player }) => {
          const layout = SEAT_LAYOUT[screenPosition(index, view.heroSeat)];
          if (!player) return <EmptySeat key={index} pos={layout.seat} />;
          return (
            <Fragment key={index}>
              <SaloonProps at={layout.props} mirrored={layout.propsMirrored} weapon={player.weapon} />
              {player.bet > 0 && <BetSpot pos={layout.bet} amount={player.bet} />}
              {player.win && <BetSpot pos={layout.bet} amount={player.win.amount} win />}
              <Seat
                player={player}
                pos={layout.seat}
                isHero={index === view.heroSeat}
                isActive={index === view.activeSeat}
                turnTimeMs={view.turnTimeMs}
                turnKey={`${view.handNumber}-${view.street}-${view.activeSeat}`}
                dealKey={String(view.handNumber)}
                dealFrom={TABLE_CENTER}
                winningCards={view.winningCards}
              />
            </Fragment>
          );
        })}

        <DealerButton pos={SEAT_LAYOUT[screenPosition(view.dealerSeat, view.heroSeat)].dealer} />
        <Pot collected={collected} total={collected + bets} />
        <Board cards={view.board} winningCards={view.winningCards} />

        <TableLog
          entries={log}
          onSend={(text) => setLocalLog((l) => [...l, { kind: "chat", author: hero?.name ?? "Вы", text }])}
        />

        {view.heroOptions && hero && (
          <ActionPanel
            key={step}
            options={view.heroOptions}
            heroBet={hero.bet}
            potTotal={collected + bets}
            onAction={handleAction}
          />
        )}
      </Stage>
    </div>
  );
}

function TableHeader({ view, step, onStep }: { view: TableView; step: number; onStep: (step: number) => void }) {
  return (
    <header className="relative z-10 flex h-[52px] shrink-0 items-center gap-4 border-b-2 border-brass-dark bg-[linear-gradient(180deg,#3a2012,#1f1008)] px-4 shadow-[0_4px_12px_rgba(0,0,0,.5)]">
      <Link
        href="/"
        className="rounded border border-brass-dark/80 px-3 py-1 text-sm text-cream/80 transition hover:bg-white/5 hover:text-cream"
      >
        ← Лобби
      </Link>
      <div className="min-w-0">
        <div className="truncate font-slab text-[18px] leading-tight text-cream">{view.tableName}</div>
        <div className="truncate text-[12px] text-cream/60">
          Холдем без лимита · Блайнды {view.smallBlind}/{view.bigBlind} · Раздача #{view.handNumber}
        </div>
      </div>

      <div className="ml-auto flex items-center gap-2 text-[13px] text-cream/70">
        <span>Демо-раздача:</span>
        <button
          type="button"
          aria-label="Предыдущий шаг"
          disabled={step === 0}
          onClick={() => onStep(step - 1)}
          className="btn-preset size-7 rounded disabled:opacity-35"
        >
          ◀
        </button>
        <span className="w-[76px] text-center font-bold text-cream">{STREET_LABEL[view.street]}</span>
        <button
          type="button"
          aria-label="Следующий шаг"
          disabled={step === DEMO_HAND.length - 1}
          onClick={() => onStep(step + 1)}
          className="btn-preset size-7 rounded disabled:opacity-35"
        >
          ▶
        </button>
      </div>
    </header>
  );
}
