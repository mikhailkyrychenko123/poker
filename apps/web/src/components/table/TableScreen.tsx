"use client";

import type { PlayerAction } from "@poker/engine";
import type { Ack, ActionType, TableView } from "@poker/protocol";
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { useTable } from "@/lib/use-table";
import { ActionPanel } from "./ActionPanel";
import { BetSpot, DealerButton } from "./Chips";
import { SEAT_LAYOUT, TABLE, screenPosition } from "./layout";
import { SaloonProps } from "./SaloonProps";
import { EmptySeat, Seat } from "./Seat";
import { SitDialog } from "./SitDialog";
import { Stage } from "./Stage";
import { Board, Pot, TableMessage } from "./TableCenter";
import { TableFelt } from "./TableFelt";
import { TableLog } from "./TableLog";

const TABLE_CENTER = { x: TABLE.cx, y: TABLE.cy };

const toPlayerAction = (type: ActionType, amount?: number): PlayerAction =>
  type === "bet" || type === "raise" ? { type: "raise", to: amount! } : { type };

export function TableScreen() {
  const table = useTable();
  const { view, connected } = table;
  const [sitSeat, setSitSeat] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(timer);
  }, [error]);

  const report = (ack: Ack) => {
    if (!ack.ok) setError(ack.error);
  };

  if (!view) {
    return (
      <div className="grid h-dvh place-items-center font-slab text-2xl text-cream/80">
        {connected ? "Загружаем стол…" : "Подключаемся к салуну…"}
      </div>
    );
  }

  const hero = view.heroSeat === null ? null : view.seats[view.heroSeat].player;
  const bets = view.seats.reduce((sum, s) => sum + (s.player?.bet ?? 0), 0);
  const collected = view.pots.reduce((sum, p) => sum + p, 0);
  const isSpectator = view.heroSeat === null;
  const canSit = isSpectator && view.gameActive && view.viewer.inGame;
  const waitingMessage = !view.gameActive
    ? "Большая игра ещё не начата — ждём админа"
    : isSpectator && !view.viewer.inGame
      ? "Вас нет в этой игре — попросите админа добавить"
      : isSpectator
        ? "Выберите свободное место"
        : "Ждём игроков — нужно хотя бы двое";

  return (
    <div className="flex h-dvh flex-col">
      <TableHeader
        view={view}
        connected={connected}
        onSitOut={(value) => table.sitOut(value).then(report)}
        onStandUp={() => table.standUp().then(report)}
      />
      <Stage>
        <TableFelt />

        {view.seats.map(({ index, player }) => {
          const layout = SEAT_LAYOUT[screenPosition(index, view.heroSeat)];
          if (!player) {
            return <EmptySeat key={index} pos={layout.seat} onSit={canSit ? () => setSitSeat(index) : undefined} />;
          }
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
                turnElapsedMs={view.turnElapsedMs}
                turnKey={view.turnId}
                dealKey={String(view.handNumber)}
                dealFrom={TABLE_CENTER}
                winningCards={view.winningCards}
              />
            </Fragment>
          );
        })}

        {view.dealerSeat !== null && (
          <DealerButton pos={SEAT_LAYOUT[screenPosition(view.dealerSeat, view.heroSeat)].dealer} />
        )}
        <Pot collected={collected} total={collected + bets} />
        {view.status === "waiting" ? (
          <TableMessage>{waitingMessage}</TableMessage>
        ) : (
          <Board cards={view.board} winningCards={view.winningCards} />
        )}

        <TableLog entries={view.log} onSend={(text) => table.chat(text).then(report)} />

        {view.heroOptions && hero && (
          <ActionPanel
            key={view.turnId}
            options={view.heroOptions}
            heroBet={hero.bet}
            potTotal={collected + bets}
            onAction={(type, amount) => table.action(toPlayerAction(type, amount)).then(report)}
          />
        )}

        {error && (
          <div className="absolute left-1/2 top-[440px] z-50 -translate-x-1/2 rounded-lg bg-red-900/90 px-4 py-2 text-[15px] text-white shadow-lg">
            {error}
          </div>
        )}
      </Stage>

      {sitSeat !== null && (
        <SitDialog
          seat={sitSeat}
          chips={view.viewer.chips ?? 0}
          initialWeapon={view.viewer.weapon}
          onClose={() => setSitSeat(null)}
          onSit={async (request) => {
            const ack = await table.sit(request);
            return ack.ok ? null : ack.error;
          }}
        />
      )}
    </div>
  );
}

type HeaderProps = {
  view: TableView;
  connected: boolean;
  onSitOut: (value: boolean) => void;
  onStandUp: () => void;
};

function TableHeader({ view, connected, onSitOut, onStandUp }: HeaderProps) {
  const { me } = view;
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
          Холдем без лимита · Блайнды {view.smallBlind}/{view.bigBlind}
          {view.ante ? ` · Анте ${view.ante}` : ""}
          {view.handNumber > 0 && ` · Раздача #${view.handNumber}`}
        </div>
      </div>

      <div className="ml-auto flex items-center gap-2 text-[13px]">
        {view.viewer.isAdmin && (
          <Link href="/admin" className="btn-preset rounded px-3 py-1">
            Админка
          </Link>
        )}
        {me && (
          <button type="button" onClick={() => onSitOut(!me.sittingOut)} className="btn-preset rounded px-3 py-1">
            {me.sittingOut ? "Вернуться в игру" : "Пропустить раздачи"}
          </button>
        )}
        {me && (
          <button type="button" onClick={onStandUp} className="btn-preset rounded px-3 py-1">
            Встать
          </button>
        )}
        <span
          className={`ml-2 flex items-center gap-1.5 ${connected ? "text-emerald-300/80" : "text-red-300"}`}
          title={connected ? "Связь с сервером есть" : "Нет связи с сервером"}
        >
          <span className={`size-2 rounded-full ${connected ? "bg-emerald-400" : "animate-pulse bg-red-500"}`} />
          {connected ? "В сети" : "Переподключение…"}
        </span>
      </div>
    </header>
  );
}
