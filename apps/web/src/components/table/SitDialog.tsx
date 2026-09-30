"use client";

import { type SitRequest, WEAPON_NAMES, WEAPONS, type Weapon as WeaponKind } from "@poker/protocol";
import { type FormEvent, useState } from "react";
import { formatChips } from "@/lib/format";
import { Weapon } from "./Weapon";

type SitDialogProps = {
  seat: number;
  chips: number;
  initialWeapon: WeaponKind;
  onSit: (request: SitRequest) => Promise<string | null>;
  onClose: () => void;
};

/** Picks the weapon to put on the table before taking a seat. `onSit` resolves with an error text or null. */
export function SitDialog({ seat, chips, initialWeapon, onSit, onClose }: SitDialogProps) {
  const [weapon, setWeapon] = useState(initialWeapon);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const problem = await onSit({ seat, weapon });
    setBusy(false);
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="plate-wood w-full max-w-sm rounded-xl p-5 text-cream"
      >
        <h2 className="font-slab text-2xl">Место {seat + 1}</h2>
        <p className="mt-1 text-sm text-cream/65">С вами за стол садятся {formatChips(chips)} фишек.</p>

        <div className="mt-4 text-sm text-cream/80">Что положить на стол</div>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {WEAPONS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setWeapon(w)}
              className={`flex flex-col items-center gap-1 rounded-lg border-2 px-2 py-2 text-[13px] transition ${
                weapon === w ? "border-brass bg-black/40 text-cream" : "border-transparent bg-black/20 text-cream/70 hover:bg-black/30"
              }`}
            >
              <svg viewBox="0 0 100 34" className="h-8 w-24" aria-hidden>
                <Weapon kind={w} />
              </svg>
              {WEAPON_NAMES[w]}
            </button>
          ))}
        </div>

        {error && <p className="mt-3 rounded bg-red-900/60 px-3 py-1.5 text-sm">{error}</p>}

        <div className="mt-5 flex gap-2">
          <button type="button" onClick={onClose} className="btn-western btn-call h-11 flex-1">
            Отмена
          </button>
          <button type="submit" disabled={busy} className="btn-western btn-raise h-11 flex-1 disabled:opacity-50">
            Сесть
          </button>
        </div>
      </form>
    </div>
  );
}
