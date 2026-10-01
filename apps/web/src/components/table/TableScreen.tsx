"use client";

import type { PlayerAction } from "@poker/engine";
import type { Ack, ActionType, TableView } from "@poker/protocol";
import Link from "next/link";
import { Fragment, type ReactNode, useEffect, useState } from "react";
import { usePortrait, useSidewaysPhone } from "@/lib/use-portrait";
import { useTable } from "@/lib/use-table";
import { ActionPanel } from "./ActionPanel";
import { BetSpot, DealerButton } from "./Chips";
import { DESKTOP_LAYOUT, PORTRAIT_LAYOUT, type TableLayout, screenPosition } from "./layout";
import { SaloonProps } from "./SaloonProps";
import { EmptySeat, Seat } from "./Seat";
import { SitDialog } from "./SitDialog";
import { Stage } from "./Stage";
import { Board, Pot, TableMessage } from "./TableCenter";
import { TableFelt } from "./TableFelt";
import { TableLog } from "./TableLog";

const toPlayerAction = (type: ActionType, amount?: number): PlayerAction =>
  type === "bet" || type === "raise" ? { type: "raise", to: amount! } : { type };

export function TableScreen() {
  const table = useTable();
  const { view, connected } = table;
  const portrait = usePortrait();
  const sideways = useSidewaysPhone();
  const [rotateHintClosed, setRotateHintClosed] = useState(false);
  const [sitSeat, setSitSeat] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [seenChat, setSeenChat] = useState("");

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

  const layout = portrait ? PORTRAIT_LAYOUT : DESKTOP_LAYOUT;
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

  // "New chat" dot for the phone: compares the latest message with the one seen when the chat was last open.
  const chats = view.log.filter((e) => e.kind === "chat");
  const lastChat = chats.length ? `${chats.length}:${chats.at(-1)!.author}:${chats.at(-1)!.text}` : "";
  const unreadChat = !chatOpen && lastChat !== "" && lastChat !== seenChat;
  const openChat = () => {
    setChatOpen(true);
    setSeenChat(lastChat);
  };

  const actionPanel = view.heroOptions && hero && (
    <ActionPanel
      key={view.turnId}
      options={view.heroOptions}
      heroBet={hero.bet}
      potTotal={collected + bets}
      onAction={(type, amount) => table.action(toPlayerAction(type, amount)).then(report)}
    />
  );
  const tableLog = (extra: { large?: boolean; onClose?: () => void; initialTab?: "log" | "chat" } = {}) => (
    <TableLog entries={view.log} onSend={(text) => table.chat(text).then(report)} {...extra} />
  );
  const onSitOut = (value: boolean) => table.sitOut(value).then(report);
  const onStandUp = () => table.standUp().then(report);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {portrait ? (
        <MobileHeader
          view={view}
          connected={connected}
          unreadChat={unreadChat}
          onChat={openChat}
          onSitOut={onSitOut}
          onStandUp={onStandUp}
        />
      ) : (
        <TableHeader view={view} connected={connected} onSitOut={onSitOut} onStandUp={onStandUp} />
      )}

      {sideways && !rotateHintClosed && (
        <div className="flex shrink-0 items-center justify-center gap-3 bg-amber-900/90 px-3 py-1 text-[13px] text-cream">
          Поверните телефон вертикально — там крупные карты и кнопки
          <button type="button" aria-label="Скрыть подсказку" className="px-2 text-cream/70" onClick={() => setRotateHintClosed(true)}>
            ✕
          </button>
        </div>
      )}

      <Stage width={layout.stage.width} height={layout.stage.height}>
        <TableFelt layout={layout} />
        <TableContents
          view={view}
          layout={layout}
          collected={collected}
          bets={bets}
          waitingMessage={waitingMessage}
          onSit={canSit ? setSitSeat : undefined}
        />
        {!portrait && (
          <>
            <div className="absolute z-40" style={{ left: 12, top: 668, width: 400, height: 120 }}>
              {tableLog()}
            </div>
            {actionPanel && (
              <div className="absolute z-40 w-[410px]" style={{ left: 858, bottom: 14 }}>
                {actionPanel}
              </div>
            )}
          </>
        )}
      </Stage>

      {portrait && (
        <MobileBottomBar view={view} canSit={canSit} onSitOut={onSitOut}>
          {actionPanel}
        </MobileBottomBar>
      )}

      {portrait && chatOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50" onClick={() => setChatOpen(false)}>
          <div
            className="h-[62dvh] p-2"
            style={{ paddingBottom: "max(8px, env(safe-area-inset-bottom))" }}
            onClick={(e) => e.stopPropagation()}
          >
            {tableLog({ large: true, initialTab: "chat", onClose: () => setChatOpen(false) })}
          </div>
        </div>
      )}

      {error && (
        <div className="fixed left-1/2 top-16 z-[60] max-w-[90vw] -translate-x-1/2 rounded-lg bg-red-900/95 px-4 py-2 text-center text-[15px] text-white shadow-lg">
          {error}
        </div>
      )}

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

type TableContentsProps = {
  view: TableView;
  layout: TableLayout;
  collected: number;
  bets: number;
  waitingMessage: string;
  onSit?: (seat: number) => void;
};

/** Seats, chips, dealer button, pot and board on the canvas. */
export function TableContents({ view, layout, collected, bets, waitingMessage, onSit }: TableContentsProps) {
  const seatCount = view.seats.length;
  const tableCenter = { x: layout.table.cx, y: layout.table.cy };
  const at = (seat: number) => layout.seats[screenPosition(seat, view.heroSeat, seatCount)];

  return (
    <>
      {view.seats.map(({ index, player }) => {
        const spot = at(index);
        if (!player) {
          return (
            <EmptySeat key={index} pos={spot.seat} compact={layout.compact} onSit={onSit && (() => onSit(index))} />
          );
        }
        return (
          <Fragment key={index}>
            <SaloonProps
              at={spot.props}
              mirrored={spot.propsMirrored}
              weapon={player.weapon}
              scale={layout.compact ? 0.5 : 1}
            />
            {player.bet > 0 && <BetSpot pos={spot.bet} amount={player.bet} />}
            {player.win && <BetSpot pos={spot.bet} amount={player.win.amount} win />}
            <Seat
              player={player}
              pos={spot.seat}
              cardsSide={spot.cardsSide}
              compact={layout.compact}
              isHero={index === view.heroSeat}
              isActive={index === view.activeSeat}
              turnTimeMs={view.turnTimeMs}
              turnElapsedMs={view.turnElapsedMs}
              turnKey={view.turnId}
              dealKey={String(view.handNumber)}
              dealFrom={tableCenter}
              winningCards={view.winningCards}
            />
          </Fragment>
        );
      })}

      {view.dealerSeat !== null && <DealerButton pos={at(view.dealerSeat).dealer} />}
      <Pot pos={layout.pot} collected={collected} total={collected + bets} />
      {view.status === "waiting" ? (
        <TableMessage pos={layout.board} compact={layout.compact}>
          {waitingMessage}
        </TableMessage>
      ) : (
        <Board pos={layout.board} cardSize={layout.boardCard} cards={view.board} winningCards={view.winningCards} />
      )}
    </>
  );
}

type HeaderProps = {
  view: TableView;
  connected: boolean;
  onSitOut: (value: boolean) => void;
  onStandUp: () => void;
};

const blindsText = (view: TableView) =>
  `Блайнды ${view.smallBlind}/${view.bigBlind}${view.ante ? ` · Анте ${view.ante}` : ""}${
    view.handNumber > 0 ? ` · Раздача #${view.handNumber}` : ""
  }`;

function ConnectionDot({ connected, withText }: { connected: boolean; withText: boolean }) {
  return (
    <span
      className={`flex items-center gap-1.5 ${connected ? "text-emerald-300/80" : "text-red-300"}`}
      title={connected ? "Связь с сервером есть" : "Нет связи с сервером"}
    >
      <span className={`size-2 rounded-full ${connected ? "bg-emerald-400" : "animate-pulse bg-red-500"}`} />
      {withText && (connected ? "В сети" : "Переподключение…")}
    </span>
  );
}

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
        <div className="truncate text-[12px] text-cream/60">Холдем без лимита · {blindsText(view)}</div>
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
        <span className="ml-2">
          <ConnectionDot connected={connected} withText />
        </span>
      </div>
    </header>
  );
}

function MobileHeader({
  view,
  connected,
  unreadChat,
  onChat,
  onSitOut,
  onStandUp,
}: HeaderProps & { unreadChat: boolean; onChat: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { me } = view;
  const item = "block w-full px-4 py-3 text-left text-[16px] text-cream hover:bg-white/5";

  return (
    <header
      className="relative z-20 flex shrink-0 items-center gap-2 border-b-2 border-brass-dark bg-[linear-gradient(180deg,#3a2012,#1f1008)] px-2 shadow-[0_4px_12px_rgba(0,0,0,.5)]"
      style={{ paddingTop: "env(safe-area-inset-top)", minHeight: 48 }}
    >
      <Link href="/" aria-label="В лобби" className="grid size-10 place-items-center text-xl text-cream/80">
        ←
      </Link>
      <div className="min-w-0 flex-1">
        <div className="truncate font-slab text-[16px] leading-tight text-cream">{view.tableName}</div>
        <div className="truncate text-[11px] text-cream/60">{blindsText(view)}</div>
      </div>
      <ConnectionDot connected={connected} withText={false} />
      <button type="button" onClick={onChat} aria-label="Чат и история" className="relative grid size-10 place-items-center text-xl">
        💬
        {unreadChat && <span className="absolute right-1.5 top-1.5 size-2.5 rounded-full bg-red-500" />}
      </button>
      <button
        type="button"
        onClick={() => setMenuOpen(!menuOpen)}
        aria-label="Меню"
        aria-expanded={menuOpen}
        className="grid size-10 place-items-center text-2xl leading-none text-cream"
      >
        ⋯
      </button>

      {menuOpen && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
          <nav
            className="plate-wood absolute right-2 top-full z-40 mt-1 min-w-[220px] overflow-hidden rounded-lg py-1"
            onClick={() => setMenuOpen(false)}
          >
            <Link href="/" className={item}>
              Лобби
            </Link>
            <Link href="/stats" className={item}>
              Статистика
            </Link>
            {view.viewer.isAdmin && (
              <Link href="/admin" className={item}>
                Админка
              </Link>
            )}
            {me && (
              <button type="button" className={item} onClick={() => onSitOut(!me.sittingOut)}>
                {me.sittingOut ? "Вернуться в игру" : "Пропустить раздачи"}
              </button>
            )}
            {me && (
              <button type="button" className={item} onClick={onStandUp}>
                Встать из-за стола
              </button>
            )}
          </nav>
        </>
      )}
    </header>
  );
}

/**
 * Bottom of the phone screen: the action panel on your turn, otherwise what's
 * going on. Its height stays the same so the table doesn't jump around.
 */
function MobileBottomBar({
  view,
  canSit,
  onSitOut,
  children,
}: {
  view: TableView;
  canSit: boolean;
  onSitOut: (value: boolean) => void;
  children: ReactNode;
}) {
  const active = view.activeSeat === null ? null : view.seats[view.activeSeat].player;
  const heroPlayer = view.heroSeat === null ? null : view.seats[view.heroSeat].player;

  let status: string;
  if (!view.gameActive) status = "Большая игра ещё не начата";
  else if (view.heroSeat === null) status = canSit ? "Нажмите «Сесть сюда» на свободном месте" : "Вы смотрите игру";
  else if (view.me?.sittingOut) status = "Вы пропускаете раздачи";
  else if (view.status === "waiting") status = "Ждём игроков…";
  else if (view.status === "handOver") status = "Следующая раздача через пару секунд";
  else if (heroPlayer?.status === "folded") status = active ? `Вы сбросили карты · ходит ${active.name}` : "Вы сбросили карты";
  else status = active ? `Ходит ${active.name}…` : "";

  return (
    <div
      className="shrink-0 border-t-2 border-brass-dark bg-[linear-gradient(180deg,#2e190d,#160a04)] px-3 pt-2"
      style={{ paddingBottom: "max(10px, env(safe-area-inset-bottom))" }}
    >
      <div className="flex min-h-[122px] flex-col justify-center">
        {children || (
          <div className="flex flex-col items-center gap-3 text-center">
            <p className="text-[15px] text-cream/75">{status}</p>
            {view.me?.sittingOut && (
              <button type="button" className="btn-western btn-raise h-12 w-full max-w-xs text-[16px]" onClick={() => onSitOut(false)}>
                Вернуться в игру
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
