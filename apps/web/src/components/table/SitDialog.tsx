"use client";

import { MAX_NAME_LENGTH, type SitRequest, WEAPON_NAMES, WEAPONS, type Weapon as WeaponKind } from "@poker/protocol";
import { type FormEvent, useState } from "react";
import { Weapon } from "./Weapon";

const PREFS_KEY = "poker.sitPrefs";

type Prefs = { name: string; weapon: WeaponKind };

function loadPrefs(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null") as Partial<Prefs> | null;
    return {
      name: typeof saved?.name === "string" ? saved.name : "",
      weapon: WEAPONS.find((w) => w === saved?.weapon) ?? "toyGun",
    };
  } catch {
    return { name: "", weapon: "toyGun" };
  }
}

type SitDialogProps = {
  seat: number;
  buyIn: number;
  onSit: (request: SitRequest) => Promise<string | null>;
  onClose: () => void;
};

/** Asks for a name and a weapon before taking a seat. Resolves `onSit` with an error text or null. */
export function SitDialog({ seat, buyIn, onSit, onClose }: SitDialogProps) {
  const [prefs, setPrefs] = useState(loadPrefs);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const problem = await onSit({ seat, name: prefs.name, weapon: prefs.weapon });
    setBusy(false);
    if (problem) {
      setError(problem);
      return;
    }
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // not important
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="plate-wood w-full max-w-sm rounded-xl p-5 text-cream"
      >
        <h2 className="font-slab text-2xl">Место {seat + 1}</h2>
        <p className="mt-1 text-sm text-cream/65">Вы получите {buyIn} фишек. Фишки виртуальные.</p>

        <label className="mt-4 block text-sm text-cream/80" htmlFor="sit-name">
          Имя за столом
        </label>
        <input
          id="sit-name"
          autoFocus
          maxLength={MAX_NAME_LENGTH}
          value={prefs.name}
          onChange={(e) => setPrefs({ ...prefs, name: e.target.value })}
          className="mt-1 w-full rounded border border-[#1a0c05] bg-[#f3e6c8] px-3 py-2 text-[16px] font-bold text-[#2a1608] outline-none focus:ring-2 focus:ring-brass"
        />

        <div className="mt-4 text-sm text-cream/80">Что положить на стол</div>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {WEAPONS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setPrefs({ ...prefs, weapon: w })}
              className={`flex flex-col items-center gap-1 rounded-lg border-2 px-2 py-2 text-[13px] transition ${
                prefs.weapon === w ? "border-brass bg-black/40 text-cream" : "border-transparent bg-black/20 text-cream/70 hover:bg-black/30"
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
          <button type="submit" disabled={busy || !prefs.name.trim()} className="btn-western btn-raise h-11 flex-1 disabled:opacity-50">
            Сесть
          </button>
        </div>
      </form>
    </div>
  );
}
