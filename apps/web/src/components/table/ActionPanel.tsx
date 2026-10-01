"use client";

import { useState } from "react";
import { formatChips } from "@/lib/format";
import type { ActionType, HeroOptions } from "@poker/protocol";

type ActionPanelProps = {
  options: HeroOptions;
  /** What the hero has already put in on this street. */
  heroBet: number;
  /** Everything in the middle, including bets of the current street. */
  potTotal: number;
  onAction: (type: ActionType, amount?: number) => void;
};

// Remount (via `key`) whenever the options change so the slider resets to the minimum.
export function ActionPanel({ options, heroBet, potTotal, onAction }: ActionPanelProps) {
  const { callAmount, canCheck, minRaiseTo, maxRaiseTo } = options;
  const canRaise = minRaiseTo !== null && maxRaiseTo !== null;
  const min = minRaiseTo ?? 0;
  const max = maxRaiseTo ?? 0;

  const [raiseTo, setRaiseTo] = useState(min);
  const [draft, setDraft] = useState<string | null>(null);

  const clamp = (value: number) => Math.min(max, Math.max(min, Math.round(value)));

  // Pot-sized raise: match the current bet, then add the pot after calling.
  const highestBet = heroBet + callAmount;
  const potAfterCall = potTotal + callAmount;
  const presets = [
    { label: "Мин", short: "Мин", value: min },
    { label: "½ банка", short: "½", value: highestBet + potAfterCall / 2 },
    { label: "¾ банка", short: "¾", value: highestBet + potAfterCall * 0.75 },
    { label: "Банк", short: "Банк", value: highestBet + potAfterCall },
    { label: "Ва-банк", short: "Ва-банк", value: max },
  ];

  const commitDraft = () => {
    if (draft !== null) {
      const parsed = Number.parseInt(draft.replace(/\D/g, ""), 10);
      if (!Number.isNaN(parsed)) setRaiseTo(clamp(parsed));
      setDraft(null);
    }
  };

  const raiseLabel = raiseTo === max ? "Ва-банк" : highestBet === 0 ? "Ставка" : "Рейз до";

  return (
    <div className="flex w-full flex-col gap-2">
      {canRaise && (
        <>
          <div className="flex items-center gap-1.5">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                title={p.label}
                onClick={() => setRaiseTo(clamp(p.value))}
                className="btn-preset min-w-0 flex-1 truncate rounded px-0.5 py-1 text-[12px]"
              >
                {/* Short labels on narrow phones */}
                <span className="hidden sm:inline">{p.label}</span>
                <span className="sm:hidden">{p.short}</span>
              </button>
            ))}
            <input
              aria-label="Сумма ставки"
              inputMode="numeric"
              value={draft ?? String(raiseTo)}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitDraft}
              onKeyDown={(e) => e.key === "Enter" && commitDraft()}
              className="w-[78px] rounded border border-[#1a0c05] bg-[#f3e6c8] px-2 py-1 text-right text-[14px] font-bold text-[#2a1608] outline-none focus:ring-2 focus:ring-brass"
            />
          </div>
          <input
            type="range"
            aria-label="Размер ставки"
            min={min}
            max={max}
            value={raiseTo}
            onChange={(e) => setRaiseTo(Number(e.target.value))}
            className="bet-slider h-[22px] w-full cursor-pointer accent-[#c9a24a]"
          />
        </>
      )}

      <div className="flex gap-2">
        <ActionButton variant="fold" onClick={() => onAction("fold")} label="Фолд" />
        {canCheck ? (
          <ActionButton variant="call" onClick={() => onAction("check")} label="Чек" />
        ) : (
          <ActionButton variant="call" onClick={() => onAction("call", callAmount)} label="Колл" amount={callAmount} />
        )}
        {canRaise && (
          <ActionButton
            variant="raise"
            onClick={() => onAction(raiseTo === max ? "allin" : highestBet === 0 ? "bet" : "raise", raiseTo)}
            label={raiseLabel}
            amount={raiseTo}
          />
        )}
      </div>
    </div>
  );
}

function ActionButton({
  variant,
  label,
  amount,
  onClick,
}: {
  variant: "fold" | "call" | "raise";
  label: string;
  amount?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`btn-western btn-${variant} flex h-[52px] flex-1 flex-col items-center justify-center leading-tight`}
    >
      <span className="text-[15px]">{label}</span>
      {amount !== undefined && <span className="text-[17px]">{formatChips(amount)}</span>}
    </button>
  );
}
