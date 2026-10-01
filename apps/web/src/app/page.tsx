"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { GameResults } from "@/components/GameResults";
import { Button, Panel } from "@/components/ui";
import { logout } from "@/lib/auth";
import { formatChips } from "@/lib/format";
import { useTable } from "@/lib/use-table";

export default function Lobby() {
  const router = useRouter();
  const { view, connected } = useTable();

  if (!view) {
    return (
      <p className="m-auto font-slab text-2xl text-cream/80">{connected ? "Загружаем салун…" : "Подключаемся к салуну…"}</p>
    );
  }

  const seated = view.seats.flatMap((s) => (s.player ? [s.player] : []));
  const { viewer } = view;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 p-4 sm:p-6">
      <header className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-western text-[12px] tracking-[0.4em] text-brass">★ EST. 1878 ★</p>
          <h1 className="font-slab text-3xl text-cream sm:text-4xl">Покер по Теремковски</h1>
        </div>
        <div className="text-right text-sm text-cream/70">
          <div className="font-bold text-cream">{viewer.name}</div>
          <button
            type="button"
            className="underline-offset-2 hover:underline"
            onClick={async () => {
              await logout();
              router.replace("/login");
            }}
          >
            Выйти
          </button>
        </div>
      </header>

      <p className="text-cream/70">
        Закрытый покер в ковбойском стиле. Если админ выигрывает, то это не означает, что он допилил скрипт, что может
        видеть ваши карты. В админа и пианиста стрелять строго запрещено, как, впрочем, и бить.
      </p>

      <Panel title={view.tableName}>
        <p className="text-sm text-cream/70">
          Холдем без лимита · Блайнды {view.smallBlind}/{view.bigBlind}
          {view.ante ? ` · Анте ${view.ante}` : ""}
        </p>

        {view.gameActive ? (
          <>
            <p className="mt-3">
              {viewer.inGame ? (
                <>
                  Ваши фишки в этой игре: <b className="text-[#f0c65a]">{formatChips(viewer.chips ?? 0)}</b>
                </>
              ) : (
                <span className="text-cream/70">Вас нет в текущей игре — попросите админа добавить. Смотреть можно.</span>
              )}
            </p>
            <div className="mt-3 text-sm text-cream/80">
              За столом: {seated.length ? seated.map((p) => p.name).join(", ") : "пока никого"}
            </div>
          </>
        ) : (
          <p className="mt-3 text-cream/80">Большая игра ещё не начата — ждём админа.</p>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/table" className="btn-western btn-raise px-8 py-2.5 text-lg">
            За стол
          </Link>
          <Button variant="call" className="text-lg" onClick={() => router.push("/stats")}>
            Статистика
          </Button>
          {viewer.isAdmin && (
            <Button variant="call" className="text-lg" onClick={() => router.push("/admin")}>
              Админка
            </Button>
          )}
        </div>
      </Panel>

      {view.lastResults && (
        <Panel title="Итоги прошлой игры">
          <GameResults results={view.lastResults} />
        </Panel>
      )}
    </main>
  );
}
