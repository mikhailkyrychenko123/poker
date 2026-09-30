import type { GameResult } from "@poker/protocol";
import { formatChips } from "@/lib/format";

/** Standings of a finished big game: profit = final − starting − chips added by the admin. */
export function GameResults({ results }: { results: GameResult[] }) {
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-cream/60">
        <tr>
          <th className="py-1 font-normal">Игрок</th>
          <th className="py-1 text-right font-normal">Начал</th>
          <th className="py-1 text-right font-normal">Закончил</th>
          <th className="py-1 text-right font-normal">Итог</th>
        </tr>
      </thead>
      <tbody>
        {results.map((r) => {
          const profit = r.finalChips - r.startingChips - r.addedChips;
          return (
            <tr key={r.name} className="border-t border-black/30">
              <td className="py-1.5">{r.name}</td>
              <td className="py-1.5 text-right">
                {formatChips(r.startingChips)}
                {r.addedChips ? <span className="text-cream/50"> +{formatChips(r.addedChips)}</span> : null}
              </td>
              <td className="py-1.5 text-right">{formatChips(r.finalChips)}</td>
              <td className={`py-1.5 text-right font-bold ${profit >= 0 ? "text-emerald-300" : "text-red-300"}`}>
                {profit > 0 ? "+" : ""}
                {formatChips(profit)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
