import { type Card, createDeck } from "../src/cards";
import { type HandState, type PlayerAction, type SeatedPlayer, type TableConfig, act, startHand } from "../src/game";

export const BLINDS_10_20: TableConfig = { smallBlind: 10, bigBlind: 20 };

export const seated = (stacks: Record<number, number>): SeatedPlayer[] =>
  Object.entries(stacks).map(([seat, stack]) => ({ seat: Number(seat), id: `p${seat}`, stack }));

/**
 * Builds a deck that deals the given hole cards and board, mirroring the
 * engine's dealing order (one card at a time from the dealer's left, burn
 * before each street).
 */
export function stackedDeck(
  dealerSeat: number,
  holes: Record<number, [Card, Card]>,
  board: Card[] = [],
): Card[] {
  const seats = Object.keys(holes)
    .map(Number)
    .sort((a, b) => a - b);
  const order = [...seats.filter((s) => s > dealerSeat), ...seats.filter((s) => s <= dealerSeat)];
  const used = new Set<Card>([...Object.values(holes).flat(), ...board]);
  const spare = createDeck().filter((c) => !used.has(c));
  const deck: Card[] = [];
  for (const i of [0, 1]) for (const s of order) deck.push(holes[s][i]);
  if (board.length === 5) {
    deck.push(spare.pop()!, ...board.slice(0, 3), spare.pop()!, board[3], spare.pop()!, board[4]);
  }
  return [...deck, ...spare];
}

/** Starts a hand and plays a list of [seat, action] steps. */
export function play(
  options: Parameters<typeof startHand>[0],
  steps: [number, PlayerAction][] = [],
): HandState {
  return steps.reduce((state, [seat, action]) => act(state, seat, action), startHand(options));
}

export const stacks = (state: HandState) => Object.fromEntries(state.players.map((p) => [p.seat, p.stack]));

/** All chips on the table: stacks plus what's in the middle (already paid out once the hand is over). */
export const totalChips = (state: HandState) =>
  state.players.reduce((sum, p) => sum + p.stack + (state.isComplete ? 0 : p.totalBet), 0);

/** Deterministic PRNG (mulberry32) for reproducible random tests. */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (maxExclusive: number) => Math.floor(next() * maxExclusive) };
}
