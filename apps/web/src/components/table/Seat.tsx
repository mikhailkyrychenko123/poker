"use client";

import { type CSSProperties, useState } from "react";
import type { Card } from "@poker/engine";
import { formatChips } from "@/lib/format";
import type { ActionType, PlayerView } from "@poker/protocol";
import { Avatar } from "./Avatar";
import type { Point } from "./layout";
import { PlayingCard } from "./PlayingCard";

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

type SeatProps = {
  player: PlayerView;
  pos: Point;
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
  isHero,
  isActive,
  turnTimeMs,
  turnElapsedMs,
  turnKey,
  dealKey,
  dealFrom,
  winningCards,
}: SeatProps) {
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
      className="absolute z-30 flex w-[190px] -translate-x-1/2 -translate-y-1/2 flex-col items-center"
      style={{ left: pos.x, top: pos.y }}
    >
      <div className={`relative size-[76px] transition-[filter,opacity] ${folded ? "opacity-50 grayscale" : ""}`}>
        <Avatar look={player.avatar} />
        {!player.connected && (
          <span
            className="absolute right-0 top-0 grid size-[22px] place-items-center rounded-full border-2 border-[#1a0c05] bg-red-700 text-[12px] font-bold text-white"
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
          dealKey={dealKey}
          from={{ x: dealFrom.x - pos.x, y: dealFrom.y - pos.y }}
          winningCards={winningCards}
        />
      )}

      <div
        className={`plate-wood relative z-10 -mt-3 w-[170px] rounded-lg px-3 pb-1.5 pt-1 text-center ${
          isActive ? "seat-active" : ""
        } ${player.win ? "seat-winner" : ""} ${folded ? "opacity-60" : ""}`}
      >
        <div className="truncate text-[14px] leading-tight text-cream/90">{player.name}</div>
        <div
          className={`text-[17px] font-bold leading-tight ${
            player.status === "allin" ? "text-[#ff8a5c]" : "text-[#f0c65a]"
          }`}
        >
          {stackText}
        </div>

        {isActive && (
          <div className="absolute inset-x-1 bottom-0.5 h-[3px] overflow-hidden rounded-full bg-black/50">
            <TurnTimer key={turnKey} durationMs={turnTimeMs} elapsedMs={turnElapsedMs} />
          </div>
        )}

        {player.lastAction && !isActive && !player.win && (
          <div
            className={`absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-2 py-px text-[11px] font-bold uppercase tracking-wide text-white shadow-[0_2px_4px_rgba(0,0,0,.6)] ${
              ACTION_COLOR[player.lastAction.type]
            }`}
          >
            {ACTION_LABEL[player.lastAction.type]}
            {player.lastAction.amount ? ` ${formatChips(player.lastAction.amount)}` : ""}
          </div>
        )}
      </div>

      {player.handLabel && (
        <div
          className={`mt-1 whitespace-nowrap rounded px-2 py-px text-[12px] shadow ${
            player.win ? "bg-[#e0b43a] font-bold text-[#2a1608]" : "bg-black/65 text-cream/85"
          }`}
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
  dealKey,
  from,
  winningCards,
}: {
  cards: (Card | null)[];
  isHero: boolean;
  dealKey: string;
  from: Point;
  winningCards?: Card[];
}) {
  return (
    // Hero's cards cover the avatar (like PokerStars); opponents' sit to the right so faces stay visible.
    <div className={`absolute flex ${isHero ? "-top-2 left-1/2 -translate-x-1/2" : "left-[112px] top-[18px]"}`}>
      {cards.map((card, i) => (
        <div
          key={`${dealKey}-${i}`}
          className="anim-deal"
          style={
            {
              "--from-x": `${from.x}px`,
              "--from-y": `${from.y}px`,
              animationDelay: `${i * 120}ms`,
              marginLeft: i === 0 ? 0 : isHero ? -12 : -18,
            } as CSSProperties
          }
        >
          <div style={{ transform: `rotate(${i === 0 ? -6 : 6}deg)`, transformOrigin: "50% 100%" }}>
            <PlayingCard
              card={card}
              size={isHero ? "md" : "sm"}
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

export function EmptySeat({ pos, onSit }: { pos: Point; onSit?: () => void }) {
  const className =
    "absolute z-30 grid h-[54px] w-[150px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-lg border-2 border-dashed text-sm";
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
      Свободное место
    </div>
  );
}
