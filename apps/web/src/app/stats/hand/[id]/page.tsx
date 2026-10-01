"use client";

import type { HandDetail, TableView, User } from "@poker/protocol";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { DESKTOP_LAYOUT, PORTRAIT_LAYOUT } from "@/components/table/layout";
import { Stage } from "@/components/table/Stage";
import { TableFelt } from "@/components/table/TableFelt";
import { TableContents } from "@/components/table/TableScreen";
import { apiGet, fetchMe } from "@/lib/auth";
import { buildReplay } from "@/lib/replay";
import { usePortrait } from "@/lib/use-portrait";

const AUTOPLAY_MS = 1300;

export default function HandReplayPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const portrait = usePortrait();
  const [hand, setHand] = useState<HandDetail | null>(null);
  const [me, setMe] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    fetchMe().then((user) => {
      if (!user) {
        router.replace("/login");
        return;
      }
      setMe(user);
      apiGet<HandDetail>(`/api/hands/${id}`).then((r) => (r.ok ? setHand(r.data) : setError(r.error)));
    });
  }, [id, router]);

  const steps = useMemo(() => {
    if (!hand || !me) return [];
    const viewer: TableView["viewer"] = {
      userId: me.id,
      name: me.name,
      isAdmin: me.isAdmin,
      inGame: false,
      chips: null,
      weapon: "toyGun",
    };
    return buildReplay(hand, viewer);
  }, [hand, me]);

  const last = steps.length - 1;

  useEffect(() => {
    if (!playing || step >= last) return;
    const timer = setTimeout(() => {
      setStep(step + 1);
      if (step + 1 >= last) setPlaying(false);
    }, AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [playing, step, last]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-step="${step}"]`)?.scrollIntoView({ block: "nearest" });
  }, [step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setStep((s) => Math.min(last, s + 1));
      if (e.key === "ArrowLeft") setStep((s) => Math.max(0, s - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  if (error) return <p className="m-auto font-slab text-2xl text-cream/80">{error}</p>;
  if (!hand || steps.length === 0) return <p className="m-auto font-slab text-2xl text-cream/80">Загружаем раздачу…</p>;

  const current = steps[step];
  const layout = portrait ? PORTRAIT_LAYOUT : DESKTOP_LAYOUT;
  const collected = current.view.pots.reduce((sum, p) => sum + p, 0);
  const bets = current.view.seats.reduce((sum, s) => sum + (s.player?.bet ?? 0), 0);
  const button = "btn-preset grid h-11 min-w-11 place-items-center rounded px-3 text-lg disabled:opacity-35";

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex shrink-0 items-center gap-3 border-b-2 border-brass-dark bg-[linear-gradient(180deg,#3a2012,#1f1008)] px-3 py-2">
        <Link href="/stats" className="btn-preset rounded px-3 py-1 text-sm">
          ← Статистика
        </Link>
        <div className="min-w-0 flex-1">
          <div className="truncate font-slab text-[18px] leading-tight text-cream">Повтор раздачи #{hand.number}</div>
          <div className="truncate text-[12px] text-cream/60">
            {new Date(hand.startedAt).toLocaleString("ru-RU")} · Блайнды {hand.config.smallBlind}/{hand.config.bigBlind}
            {me?.isAdmin ? " · вы админ: видны все карты" : ""}
          </div>
        </div>
      </header>

      <Stage width={layout.stage.width} height={layout.stage.height}>
        <TableFelt layout={layout} />
        <TableContents view={current.view} layout={layout} collected={collected} bets={bets} waitingMessage="" />
      </Stage>

      <div
        className="shrink-0 border-t-2 border-brass-dark bg-[linear-gradient(180deg,#2e190d,#160a04)] px-3 pt-2"
        style={{ paddingBottom: "max(10px, env(safe-area-inset-bottom))" }}
      >
        <p className="min-h-[2.6em] text-center text-[15px] leading-snug text-cream" aria-live="polite">
          {current.caption}
        </p>
        <div className="mt-2 flex items-center justify-center gap-2">
          <button type="button" aria-label="В начало" className={button} disabled={step === 0} onClick={() => setStep(0)}>
            ⏮
          </button>
          <button type="button" aria-label="Шаг назад" className={button} disabled={step === 0} onClick={() => setStep(step - 1)}>
            ◀
          </button>
          <button
            type="button"
            aria-label={playing ? "Пауза" : "Проиграть"}
            className="btn-western btn-raise grid h-11 min-w-24 place-items-center px-4 text-[16px]"
            onClick={() => {
              if (step >= last) setStep(0);
              setPlaying(!playing);
            }}
          >
            {playing ? "❚❚ Пауза" : "▶ Играть"}
          </button>
          <button type="button" aria-label="Шаг вперёд" className={button} disabled={step === last} onClick={() => setStep(step + 1)}>
            ▶
          </button>
          <button type="button" aria-label="В конец" className={button} disabled={step === last} onClick={() => setStep(last)}>
            ⏭
          </button>
        </div>
        <div className="mt-1 text-center text-xs text-cream/50">
          шаг {step + 1} из {steps.length}
        </div>

        {!portrait && (
          <ol ref={listRef} className="mx-auto mt-2 max-h-28 max-w-3xl overflow-y-auto text-[13px]">
            {steps.map((s, i) => (
              <li key={i} data-step={i}>
                <button
                  type="button"
                  onClick={() => setStep(i)}
                  className={`w-full rounded px-2 py-0.5 text-left ${i === step ? "bg-[#4a2913] text-cream" : "text-cream/60 hover:bg-white/5"}`}
                >
                  {i + 1}. {s.caption}
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
