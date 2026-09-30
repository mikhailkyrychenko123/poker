import { RANKS, SUITS } from "@poker/engine";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 bg-emerald-950 text-emerald-50">
      <h1 className="text-4xl font-bold">Poker</h1>
      <p className="text-emerald-300">
        Stage 0: project skeleton. Engine connected: {SUITS.length * RANKS.length} cards in a deck.
      </p>
    </main>
  );
}
