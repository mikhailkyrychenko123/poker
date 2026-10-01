"use client";

import { type CSSProperties, useState } from "react";
import type { Card } from "@poker/engine";
import { formatChips } from "@/lib/format";
import type { ActionType, PlayerView } from "@poker/protocol";
import { Avatar } from "./Avatar";
import type { Point, SeatLayout } from "./layout";
import { type CardSize, PlayingCard } from "./PlayingCard";

const ACTION_LABEL: Record<ActionType, string> = {
  fold: "Фолд",
  check: "Чек",
  call: "Колл",
  bet: "Ставка",
  raise: "Рейз",
  allin: "Ва-банк",
};

const ACTION_COLOR: Record<ActionType, string> = {
  fold: "bg-stone-600",
  check: "bg-sky-800",
  call: "bg-sky-800",
  bet: "bg-amber-700",
  raise: "bg-amber-700",
  allin: "bg-red-800",
};

/** Pixel sizes of a seat on the desktop canvas and on the phone canvas. */
const SIZES = {
  normal: {
    width: 190,
    avatar: 76,
    plate: 170,
    overlap: 12,
    name: 14,
    stack: 17,
    badge: 11,
    label: 12,
    offline: 22,
    heroCard: "md" as CardSize,
    heroTop: -8,
    card: "sm" as CardSize,
    cardsTop: 18,
    cardsLeft: { right: 112, left: 6 },
    cardOverlap: { hero: -12, other: -18 },
  },
  compact: {
    width: 120,
    avatar: 48,
    plate: 116,
    overlap: 8,
    name: 12,
    stack: 14,
    badge: 10,
    label: 10,
    offline: 16,
    heroCard: "md" as CardSize,
    heroTop: -30,
    card: "xs" as CardSize,
    cardsTop: 10,
    cardsLeft: { right: 74, left: 2 },
    cardOverlap: { hero: -14, other: -12 },
  },
};

type SeatSize = (typeof SIZES)["normal"];

type SeatProps = {
  player: PlayerView;
  pos: Point;
  cardsSide: SeatLayout["cardsSide"];
  compact: boolean;
  isHero: boolean;
  isActive: boolean;
  turnTimeMs: number;
  /** How much of the turn had passed when the server sent this state. */
  turnElapsedMs: number;
  /** Changes whenever a new turn starts, restarting the timer bar. */
  turnKey: string;
  /** Changes on every new hand, replaying the deal animation. */
  dealKey: string;
  /** Where cards are dealt from (table centre). */
  dealFrom: Point;
  winningCards?: Card[];
};

export function Seat({
  player,
  pos,
  cardsSide,
  compact,
  isHero,
  isActive,
  turnTimeMs,
  turnElapsedMs,
  turnKey,
  dealKey,
  dealFrom,
  winningCards,
}: SeatProps) {
  const size = compact ? SIZES.compact : SIZES.normal;
  const folded = player.status === "folded";
  const stackText =
    player.status === "allin"
      ? "Ва-банк"
      : player.status === "sittingOut"
        ? player.stack === 0
          ? "Нет фишек"
          : "Отошёл"
        : formatChips(player.stack);

  return (
    <div
      className="absolute z-30 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
      style={{ left: pos.x, top: pos.y, width: size.width }}
    >
      <div
        className={`relative transition-[filter,opacity] ${folded ? "opacity-50 grayscale" : ""}`}
        style={{ width: size.avatar, height: size.avatar }}
      >
        <Avatar look={player.avatar} />
        {!player.connected && (
          <span
            className="absolute right-0 top-0 grid place-items-center rounded-full border-2 border-[#1a0c05] bg-red-700 font-bold text-white"
            style={{ width: size.offline, height: size.offline, fontSize: size.offline * 0.55 }}
            title="Нет связи"
          >
            !
          </span>
        )}
      </div>

      {player.cards && (
        <HoleCards
          cards={player.cards}
          isHero={isHero}
          size={size}
          side={cardsSide}
          dealKey={dealKey}
          from={{ x: dealFrom.x - pos.x, y: dealFrom.y - pos.y }}
          winningCards={winningCards}
        />
      )}

      <div
        className={`plate-wood relative z-10 rounded-lg text-center ${compact ? "px-1.5 pb-1 pt-0.5" : "px-3 pb-1.5 pt-1"} ${
          isActive ? "seat-active" : ""
        } ${player.win ? "seat-winner" : ""} ${folded ? "opacity-60" : ""}`}
        style={{ width: size.plate, marginTop: -size.overlap }}
      >
        <div className="truncate leading-tight text-cream/90" style={{ fontSize: size.name }}>
          {player.name}
        </div>
        <div
          className={`font-bold leading-tight ${player.status === "allin" ? "text-[#ff8a5c]" : "text-[#f0c65a]"}`}
          style={{ fontSize: size.stack }}
        >
          {stackText}
          {player.pendingChips ? (
            <span className="ml-1 text-[0.75em] text-emerald-300" title="Добавлено админом, зачислится после раздачи">
              +{formatChips(player.pendingChips)}
            </span>
          ) : null}
        </div>

        {isActive && (
          <div className="absolute inset-x-1 bottom-0.5 h-[3px] overflow-hidden rounded-full bg-black/50">
            <TurnTimer key={turnKey} durationMs={turnTimeMs} elapsedMs={turnElapsedMs} />
          </div>
        )}

        {player.lastAction && !isActive && !player.win && (
          <div
            className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-1.5 py-px font-bold uppercase tracking-wide text-white shadow-[0_2px_4px_rgba(0,0,0,.6)] ${
              ACTION_COLOR[player.lastAction.type]
            }`}
            style={{ fontSize: size.badge, bottom: -size.badge - 2 }}
          >
            {ACTION_LABEL[player.lastAction.type]}
            {player.lastAction.amount ? ` ${formatChips(player.lastAction.amount)}` : ""}
          </div>
        )}
      </div>

      {player.handLabel && (
        <div
          className={`mt-1 max-w-[180%] truncate whitespace-nowrap rounded px-1.5 py-px shadow ${
            player.win ? "bg-[#e0b43a] font-bold text-[#2a1608]" : "bg-black/65 text-cream/85"
          }`}
          style={{ fontSize: size.label }}
        >
          {player.handLabel}
        </div>
      )}
    </div>
  );
}

function HoleCards({
  cards,
  isHero,
  size,
  side,
  dealKey,
  from,
  winningCards,
}: {
  cards: (Card | null)[];
  isHero: boolean;
  size: SeatSize;
  side: SeatLayout["cardsSide"];
  dealKey: string;
  from: Point;
  winningCards?: Card[];
}) {
  // Hero's cards cover the avatar (like PokerStars); opponents' sit beside it, towards the table centre.
  const style: CSSProperties = isHero
    ? { top: size.heroTop, left: "50%", transform: "translateX(-50%)" }
    : { top: size.cardsTop, left: size.cardsLeft[side] };
  return (
    <div className="absolute flex" style={style}>
      {cards.map((card, i) => (
        <div
          key={`${dealKey}-${i}`}
          className="anim-deal"
          style={
            {
              "--from-x": `${from.x}px`,
              "--from-y": `${from.y}px`,
              animationDelay: `${i * 120}ms`,
              marginLeft: i === 0 ? 0 : isHero ? size.cardOverlap.hero : size.cardOverlap.other,
            } as CSSProperties
          }
        >
          <div style={{ transform: `rotate(${i === 0 ? -6 : 6}deg)`, transformOrigin: "50% 100%" }}>
            <PlayingCard
              card={card}
              size={isHero ? size.heroCard : size.card}
              dimmed={!!card && !!winningCards && !winningCards.includes(card)}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Timer bar that continues from where the server's clock was. The starting
 * offset is captured once per turn (the component is keyed by turn), so later
 * state updates don't make the bar jump.
 */
function TurnTimer({ durationMs, elapsedMs }: { durationMs: number; elapsedMs: number }) {
  const [initialElapsed] = useState(elapsedMs);
  return (
    <div
      className="turn-timer h-full"
      style={{ animationDuration: `${durationMs}ms`, animationDelay: `-${initialElapsed}ms` }}
    />
  );
}

export function EmptySeat({ pos, compact, onSit }: { pos: Point; compact: boolean; onSit?: () => void }) {
  const className = `absolute z-30 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-lg border-2 border-dashed ${
    compact ? "h-[40px] w-[92px] text-[11px]" : "h-[54px] w-[150px] text-sm"
  }`;
  if (onSit) {
    return (
      <button
        type="button"
        onClick={onSit}
        className={`${className} border-brass/60 bg-black/45 font-bold text-[#f0c65a] transition hover:border-brass hover:bg-black/60`}
        style={{ left: pos.x, top: pos.y }}
      >
        Сесть сюда
      </button>
    );
  }
  return (
    <div className={`${className} border-cream/25 bg-black/35 text-cream/55`} style={{ left: pos.x, top: pos.y }}>
      {compact ? "Свободно" : "Свободное место"}
    </div>
  );
}
