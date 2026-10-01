"use client";

import type { HandSummary, HandsResponse, PlayerStats, StatsResponse } from "@poker/protocol";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { NetChart, SERIES_COLORS } from "@/components/stats/NetChart";
import { Panel } from "@/components/ui";
import { apiGet, getToken } from "@/lib/auth";
import { formatChips } from "@/lib/format";

/** A player's colour depends only on who they are, never on their rank. */
const colorOf = (userId: string) => SERIES_COLORS[(Number(userId) - 1) % SERIES_COLORS.length];

const percent = (share: number) => `${Math.round(share * 100)}%`;
const signed = (n: number) => `${n > 0 ? "+" : ""}${formatChips(n)}`;
const date = (ms: number) =>
  new Date(ms).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function StatsPage() {
  const router = useRouter();
  const [game, setGame] = useState<string | null>(null);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getToken()) router.replace("/login");
  }, [router]);

  useEffect(() => {
    // First load: the running (or latest) game; afterwards whatever is picked.
    apiGet<StatsResponse>(`/api/stats?game=${game ?? "all"}`).then((r) => {
      if (!r.ok) {
        setError(r.error);
        return;
      }
      // Open on the latest game that has hands; otherwise stay on "all games".
      const latest = r.data.games.find((g) => g.hands > 0);
      if (game === null && latest) {
        setGame(String(latest.id));
        return;
      }
      setStats(r.data);
    });
  }, [game]);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <Link href="/" className="btn-preset rounded px-3 py-1 text-sm">
          ← Лобби
        </Link>
        <h1 className="flex-1 font-slab text-3xl text-cream">Статистика</h1>
        {stats && stats.games.length > 0 && (
          <select
            aria-label="Какая игра"
            value={game ?? "all"}
            onChange={(e) => setGame(e.target.value)}
            className="rounded border border-[#1a0c05] bg-[#f3e6c8] px-3 py-2 font-bold text-[#2a1608]"
          >
            {stats.games.map((g) => (
              <option key={g.id} value={g.id}>
                Игра от {date(g.startedAt)}
                {g.endedAt === null ? " (идёт)" : ""} · {g.hands} разд.
              </option>
            ))}
            <option value="all">Все игры</option>
          </select>
        )}
      </header>

      {error && <p className="text-red-300">{error}</p>}
      {!stats && !error && <p className="font-slab text-xl text-cream/70">Считаем…</p>}
      {stats && stats.totals.hands === 0 && (
        <Panel>
          <p className="text-cream/75">Пока не сыграно ни одной раздачи — статистика появится после первой.</p>
        </Panel>
      )}

      {stats && stats.totals.hands > 0 && (
        <>
          <Totals stats={stats} />
          <Panel title="Таблица лидеров">
            <Leaderboard players={stats.players} />
          </Panel>
          {stats.chart && stats.chart.handNumbers.length > 1 && (
            <Panel title="Кто сколько в плюсе по ходу игры">
              <NetChart chart={stats.chart} colorOf={colorOf} />
            </Panel>
          )}
        </>
      )}

      {stats && <HandHistory key={game ?? "all"} game={game ?? "all"} />}
    </main>
  );
}

function Totals({ stats }: { stats: StatsResponse }) {
  const { hands, biggestPot } = stats.totals;
  const tile = "plate-wood rounded-xl px-4 py-3 text-cream";
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div className={tile}>
        <div className="text-sm text-cream/65">Раздач сыграно</div>
        <div className="font-slab text-3xl text-[#f0c65a]">{formatChips(hands)}</div>
      </div>
      <div className={tile}>
        <div className="text-sm text-cream/65">Игроков</div>
        <div className="font-slab text-3xl text-[#f0c65a]">{stats.players.length}</div>
      </div>
      {biggestPot && (
        <Link href={`/stats/hand/${biggestPot.handId}`} className={`${tile} col-span-2 transition hover:brightness-110 sm:col-span-1`}>
          <div className="text-sm text-cream/65">Крупнейший банк · раздача #{biggestPot.number}</div>
          <div className="font-slab text-3xl text-[#f0c65a]">{formatChips(biggestPot.amount)}</div>
          <div className="truncate text-sm text-cream/80">{biggestPot.winners.join(", ")} ▶</div>
        </Link>
      )}
    </div>
  );
}

function Leaderboard({ players }: { players: PlayerStats[] }) {
  const th = "px-2 py-1.5 text-right font-normal";
  const td = "px-2 py-2 text-right";
  return (
    <div className="-mx-2 overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-cream/60">
          <tr>
            <th className="px-2 py-1.5 text-left font-normal">#</th>
            <th className="px-2 py-1.5 text-left font-normal">Игрок</th>
            <th className={th}>Итог</th>
            <th className={th}>Раздач</th>
            <th className={th}>Выиграл</th>
            <th className={th} title="Как часто добровольно вкладывает фишки до флопа">
              VPIP
            </th>
            <th className={th} title="Как часто повышает ставку до флопа">
              PFR
            </th>
            <th className={th} title="Дошёл до вскрытия / выиграл на вскрытии">
              Вскрытия
            </th>
            <th className={th}>Макс. банк</th>
            <th className="px-2 py-1.5 text-left font-normal">Лучшая рука</th>
          </tr>
        </thead>
        <tbody>
          {players.map((p, i) => (
            <tr key={p.userId} className="border-t border-black/30">
              <td className="px-2 py-2 text-cream/60">{i + 1}</td>
              <td className="px-2 py-2 font-bold">
                <span className="mr-2 inline-block size-2.5 rounded-full align-middle" style={{ background: colorOf(p.userId) }} />
                {p.name}
              </td>
              <td className={`${td} font-bold ${p.net >= 0 ? "text-emerald-300" : "text-red-300"}`}>{signed(p.net)}</td>
              <td className={td}>{p.hands}</td>
              <td className={td}>
                {p.won} <span className="text-cream/50">({percent(p.hands ? p.won / p.hands : 0)})</span>
              </td>
              <td className={td}>{percent(p.vpip)}</td>
              <td className={td}>{percent(p.pfr)}</td>
              <td className={td}>
                {p.showdowns} / {p.showdownsWon}
              </td>
              <td className={td}>{p.biggestPot ? formatChips(p.biggestPot) : "—"}</td>
              <td className="px-2 py-2 text-cream/85">{p.bestHand ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HandHistory({ game }: { game: string }) {
  const [hands, setHands] = useState<HandSummary[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);

  const fetchPage = useCallback(
    (before: number | null) => apiGet<HandsResponse>(`/api/hands?game=${game}${before ? `&before=${before}` : ""}`),
    [game],
  );

  useEffect(() => {
    fetchPage(null).then((r) => {
      if (!r.ok) return;
      setHands(r.data.hands);
      setHasMore(r.data.hasMore);
    });
  }, [fetchPage]);

  const loadMore = async () => {
    setLoading(true);
    const r = await fetchPage(hands.at(-1)!.id);
    setLoading(false);
    if (!r.ok) return;
    setHands((h) => [...h, ...r.data.hands]);
    setHasMore(r.data.hasMore);
  };

  if (hands.length === 0) return null;

  return (
    <Panel title="История раздач">
      <ul className="divide-y divide-black/30">
        {hands.map((h) => (
          <li key={h.id}>
            <Link
              href={`/stats/hand/${h.id}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded px-1 py-2 transition hover:bg-white/5"
            >
              <span className="w-14 font-bold text-cream/90">#{h.number}</span>
              <span className="w-24 text-sm text-cream/55">{date(h.startedAt)}</span>
              {h.aborted ? (
                <span className="flex-1 text-sm text-cream/55">прервана — ставки возвращены</span>
              ) : (
                <span className="min-w-0 flex-1 truncate text-sm">
                  <b className="text-[#f0c65a]">{formatChips(h.pot)}</b>
                  {" → "}
                  {h.winners.map((w) => w.name).join(", ")}
                  {h.label && <span className="text-cream/60"> · {h.label}</span>}
                </span>
              )}
              <span className="text-sm text-cream/60">Повтор ▶</span>
            </Link>
          </li>
        ))}
      </ul>
      {hasMore && (
        <button
          type="button"
          disabled={loading}
          onClick={loadMore}
          className="btn-preset mt-3 rounded px-4 py-2 text-sm"
        >
          {loading ? "Загружаем…" : "Показать ещё"}
        </button>
      )}
    </Panel>
  );
}
