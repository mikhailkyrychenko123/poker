import { type Card, type RandomInt, createDeck, shuffle } from "./cards";
import { evaluateHand } from "./evaluator";

// No-limit Texas Hold'em, one hand at a time. The state is a plain
// JSON-serialisable object; `act` never mutates its input.

export type TableConfig = {
  smallBlind: number;
  bigBlind: number;
  ante?: number;
};

export type SeatedPlayer = { seat: number; id: string; stack: number };

export type Street = "preflop" | "flop" | "turn" | "river";

export type PlayerState = {
  seat: number;
  id: string;
  stack: number;
  holeCards: Card[];
  /** Chips put in during the current betting round (antes excluded). */
  streetBet: number;
  /** Chips put in during the whole hand, antes included. */
  totalBet: number;
  folded: boolean;
  allIn: boolean;
  /** Acted voluntarily in the current round; posting a blind doesn't count. */
  hasActed: boolean;
  /** Table bet right after this player's last action; decides whether they may raise again. */
  actedAtBet: number;
};

export type PlayerAction =
  | { type: "fold" }
  | { type: "check" }
  | { type: "call" }
  /** Bet or raise to a street total of `to`. */
  | { type: "raise"; to: number }
  | { type: "allin" };

export type Pot = { amount: number; eligible: number[] };

export type Award = { seat: number; amount: number; potIndex: number };

export type HandEvent =
  | { type: "handStart"; dealerSeat: number; smallBlindSeat: number; bigBlindSeat: number }
  | { type: "ante"; seat: number; amount: number }
  | { type: "blind"; seat: number; amount: number; blind: "small" | "big" }
  | { type: "holeCards"; seat: number; cards: Card[] }
  | { type: "fold"; seat: number }
  | { type: "check"; seat: number }
  | { type: "call"; seat: number; amount: number; allIn: boolean }
  | { type: "bet" | "raise"; seat: number; to: number; allIn: boolean }
  | { type: "uncalledReturned"; seat: number; amount: number }
  | { type: "street"; street: Exclude<Street, "preflop">; cards: Card[] }
  | { type: "showdown"; hands: { seat: number; cards: Card[]; label: string; best: Card[] }[] }
  | { type: "award"; seat: number; amount: number; potIndex: number; label?: string }
  | { type: "handEnd" };

export type HandState = {
  config: TableConfig;
  dealerSeat: number;
  smallBlindSeat: number;
  bigBlindSeat: number;
  /** Sorted by seat. */
  players: PlayerState[];
  deck: Card[];
  board: Card[];
  street: Street;
  /** Highest street bet in the current round. */
  currentBet: number;
  /** Size of the last full bet or raise: a new raise must add at least this much. */
  minRaise: number;
  toAct: number | null;
  isComplete: boolean;
  awards: Award[];
  events: HandEvent[];
};

export type LegalActions = {
  seat: number;
  /** 0 means the player can check. Capped at the player's stack. */
  callAmount: number;
  canCheck: boolean;
  canRaise: boolean;
  /** Street totals; only meaningful when `canRaise`. */
  minRaiseTo: number;
  maxRaiseTo: number;
};

export class IllegalActionError extends Error {
  override name = "IllegalActionError";
}

export type StartHandOptions = {
  config: TableConfig;
  players: SeatedPlayer[];
  dealerSeat: number;
  /** Pre-arranged deck (tests); shuffled with `randomInt` otherwise. */
  deck?: Card[];
  randomInt?: RandomInt;
};

const MAX_PLAYERS = 10;

export function startHand({ config, players, dealerSeat, deck, randomInt }: StartHandOptions): HandState {
  validateConfig(config);
  if (players.length < 2 || players.length > MAX_PLAYERS) {
    throw new Error(`A hand needs 2–${MAX_PLAYERS} players, got ${players.length}`);
  }
  if (new Set(players.map((p) => p.seat)).size !== players.length) throw new Error("Duplicate seats");
  for (const p of players) {
    if (!isPositiveInt(p.stack)) throw new Error(`Seat ${p.seat} has no chips`);
  }
  if (!players.some((p) => p.seat === dealerSeat)) throw new Error("Dealer must be one of the players");

  const state: HandState = {
    config,
    dealerSeat,
    smallBlindSeat: -1,
    bigBlindSeat: -1,
    players: [...players]
      .sort((a, b) => a.seat - b.seat)
      .map((p) => ({
        seat: p.seat,
        id: p.id,
        stack: p.stack,
        holeCards: [],
        streetBet: 0,
        totalBet: 0,
        folded: false,
        allIn: false,
        hasActed: false,
        actedAtBet: 0,
      })),
    deck: deck ? [...deck] : shuffle(createDeck(), randomInt),
    board: [],
    street: "preflop",
    currentBet: config.bigBlind,
    minRaise: config.bigBlind,
    toAct: null,
    isComplete: false,
    awards: [],
    events: [],
  };

  // Heads-up the dealer posts the small blind and acts first preflop.
  const leftOfDealer = playersAfter(state, dealerSeat);
  const smallBlind = players.length === 2 ? player(state, dealerSeat) : leftOfDealer[0];
  const bigBlind = players.length === 2 ? leftOfDealer[0] : leftOfDealer[1];
  state.smallBlindSeat = smallBlind.seat;
  state.bigBlindSeat = bigBlind.seat;
  state.events.push({ type: "handStart", dealerSeat, smallBlindSeat: smallBlind.seat, bigBlindSeat: bigBlind.seat });

  if (config.ante) {
    for (const p of leftOfDealer) {
      const amount = Math.min(config.ante, p.stack);
      p.stack -= amount;
      p.totalBet += amount;
      p.allIn = p.stack === 0;
      state.events.push({ type: "ante", seat: p.seat, amount });
    }
  }
  for (const [p, blind, size] of [
    [smallBlind, "small", config.smallBlind],
    [bigBlind, "big", config.bigBlind],
  ] as const) {
    const amount = putIn(p, size);
    state.events.push({ type: "blind", seat: p.seat, amount, blind });
  }

  // One card at a time, starting left of the dealer.
  for (let round = 0; round < 2; round++) {
    for (const p of leftOfDealer) p.holeCards.push(draw(state));
  }
  for (const p of leftOfDealer) state.events.push({ type: "holeCards", seat: p.seat, cards: p.holeCards });

  advance(state, bigBlind.seat);
  return state;
}

export function getLegalActions(state: HandState): LegalActions | null {
  if (state.isComplete || state.toAct === null) return null;
  return legalActionsFor(state, player(state, state.toAct));
}

export function act(previous: HandState, seat: number, action: PlayerAction): HandState {
  if (previous.isComplete) throw new IllegalActionError("Раздача уже завершена");
  if (previous.toAct !== seat) throw new IllegalActionError("Сейчас не ваш ход");

  const state = structuredClone(previous);
  const p = player(state, seat);
  const legal = legalActionsFor(state, p);

  let resolved = action;
  if (action.type === "allin") {
    resolved = legal.canRaise ? { type: "raise", to: legal.maxRaiseTo } : { type: "call" };
    if (!legal.canRaise && legal.callAmount === 0) throw new IllegalActionError("Ва-банк сейчас невозможен");
  }

  switch (resolved.type) {
    case "fold":
      p.folded = true;
      state.events.push({ type: "fold", seat });
      break;

    case "check":
      if (!legal.canCheck) throw new IllegalActionError("Нельзя чекнуть: нужно уравнять ставку");
      state.events.push({ type: "check", seat });
      break;

    case "call": {
      if (legal.callAmount === 0) throw new IllegalActionError("Нечего уравнивать — можно чекнуть");
      const amount = putIn(p, legal.callAmount);
      state.events.push({ type: "call", seat, amount, allIn: p.allIn });
      break;
    }

    case "raise": {
      const { to } = resolved;
      if (!legal.canRaise) throw new IllegalActionError("Повышать ставку сейчас нельзя");
      if (!Number.isInteger(to) || to < legal.minRaiseTo || to > legal.maxRaiseTo) {
        throw new IllegalActionError(`Ставка должна быть от ${legal.minRaiseTo} до ${legal.maxRaiseTo}`);
      }
      const isBet = state.currentBet === 0;
      // An all-in for less than a full raise doesn't change the minimum raise.
      if (to - state.currentBet >= state.minRaise) state.minRaise = to - state.currentBet;
      state.currentBet = to;
      putIn(p, to - p.streetBet);
      state.events.push({ type: isBet ? "bet" : "raise", seat, to, allIn: p.allIn });
      break;
    }
  }

  p.hasActed = true;
  p.actedAtBet = state.currentBet;
  advance(state, seat);
  return state;
}

/** What the server does when a player's clock runs out. */
export function timeoutAction(state: HandState): PlayerAction {
  return getLegalActions(state)?.canCheck ? { type: "check" } : { type: "fold" };
}

/** Next occupied seat clockwise from the previous button (or the first seat for the first hand). */
export function nextDealerSeat(previous: number | null, occupiedSeats: readonly number[]): number {
  const seats = [...occupiedSeats].sort((a, b) => a - b);
  if (seats.length === 0) throw new Error("No players");
  if (previous === null) return seats[0];
  return seats.find((s) => s > previous) ?? seats[0];
}

/**
 * Splits contributions into the main pot and side pots. Each pot lists the
 * seats (still in the hand) that can win it.
 */
export function computePots(players: readonly Pick<PlayerState, "seat" | "totalBet" | "folded">[]): Pot[] {
  const left = players.map((p) => ({ seat: p.seat, amount: p.totalBet, folded: p.folded }));
  const pots: Pot[] = [];
  for (;;) {
    const live = left.filter((c) => !c.folded && c.amount > 0);
    if (live.length === 0) break;
    const level = Math.min(...live.map((c) => c.amount));
    let amount = 0;
    for (const c of left) {
      const take = Math.min(c.amount, level);
      amount += take;
      c.amount -= take;
    }
    const eligible = live.map((c) => c.seat);
    const last = pots.at(-1);
    if (last && last.eligible.length === eligible.length && last.eligible.every((s, i) => s === eligible[i])) {
      last.amount += amount;
    } else {
      pots.push({ amount, eligible });
    }
  }
  // Folded money above every live player's contribution (can only be dead antes/blinds).
  const leftover = left.reduce((sum, c) => sum + c.amount, 0);
  if (leftover > 0 && pots.length > 0) pots[pots.length - 1].amount += leftover;
  return pots;
}

// ---------- internals ----------

function legalActionsFor(state: HandState, p: PlayerState): LegalActions {
  const callAmount = Math.min(state.currentBet - p.streetBet, p.stack);
  const someoneCanRespond = state.players.some((o) => o !== p && !o.folded && !o.allIn);
  // After an all-in that wasn't a full raise, players who already acted may only call or fold.
  const actionReopened = !p.hasActed || state.currentBet - p.actedAtBet >= state.minRaise;
  const maxRaiseTo = p.streetBet + p.stack;
  return {
    seat: p.seat,
    callAmount,
    canCheck: callAmount === 0,
    canRaise: p.stack > callAmount && actionReopened && someoneCanRespond,
    minRaiseTo: Math.min(state.currentBet + state.minRaise, maxRaiseTo),
    maxRaiseTo,
  };
}

/** Moves the hand forward after an action: next player, next street, or the end of the hand. */
function advance(state: HandState, lastSeat: number) {
  let fromSeat = lastSeat;
  for (;;) {
    const live = state.players.filter((p) => !p.folded);
    if (live.length === 1) {
      returnUncalledBet(state);
      winUncontested(state, live[0]);
      return;
    }

    const next = playersAfter(state, fromSeat).find((p) => needsToAct(state, p));
    if (next) {
      state.toAct = next.seat;
      return;
    }

    state.toAct = null;
    returnUncalledBet(state);
    if (state.street === "river") {
      showdown(state);
      return;
    }
    // Nobody left to bet (e.g. everyone all-in): keep dealing until the river.
    dealNextStreet(state);
    fromSeat = state.dealerSeat;
  }
}

function needsToAct(state: HandState, p: PlayerState) {
  if (p.folded || p.allIn) return false;
  if (p.streetBet < state.currentBet) return true;
  if (p.hasActed) return false;
  // Matched but hasn't acted (big blind option, first to act post-flop) — pointless if nobody can respond.
  return state.players.some((o) => o !== p && !o.folded && !o.allIn);
}

function dealNextStreet(state: HandState) {
  const next = ({ preflop: "flop", flop: "turn", turn: "river" } as const)[state.street as Exclude<Street, "river">];
  for (const p of state.players) {
    p.streetBet = 0;
    p.hasActed = false;
    p.actedAtBet = 0;
  }
  state.street = next;
  state.currentBet = 0;
  state.minRaise = state.config.bigBlind;

  draw(state); // burn
  const cards = Array.from({ length: next === "flop" ? 3 : 1 }, () => draw(state));
  state.board.push(...cards);
  state.events.push({ type: "street", street: next, cards });
}

/** A bet nobody matched goes back to its owner. */
function returnUncalledBet(state: HandState) {
  const [top, second] = [...state.players].sort((a, b) => b.streetBet - a.streetBet);
  const excess = top.streetBet - (second?.streetBet ?? 0);
  if (excess <= 0) return;
  top.streetBet -= excess;
  top.totalBet -= excess;
  top.stack += excess;
  top.allIn = false;
  state.events.push({ type: "uncalledReturned", seat: top.seat, amount: excess });
}

function winUncontested(state: HandState, winner: PlayerState) {
  const amount = state.players.reduce((sum, p) => sum + p.totalBet, 0);
  award(state, { seat: winner.seat, amount, potIndex: 0 });
  finish(state);
}

function showdown(state: HandState) {
  const live = state.players.filter((p) => !p.folded);
  const hands = new Map(live.map((p) => [p.seat, evaluateHand([...p.holeCards, ...state.board])]));
  state.events.push({
    type: "showdown",
    hands: live.map((p) => {
      const hand = hands.get(p.seat)!;
      return { seat: p.seat, cards: p.holeCards, label: hand.label, best: hand.cards };
    }),
  });

  computePots(state.players).forEach((pot, potIndex) => {
    const best = Math.max(...pot.eligible.map((s) => hands.get(s)!.score));
    // Odd chips go to the winners closest to the dealer's left.
    const winners = playersAfter(state, state.dealerSeat).filter(
      (p) => pot.eligible.includes(p.seat) && hands.get(p.seat)!.score === best,
    );
    const share = Math.floor(pot.amount / winners.length);
    let oddChips = pot.amount - share * winners.length;
    for (const w of winners) {
      const extra = oddChips > 0 ? 1 : 0;
      oddChips -= extra;
      award(state, { seat: w.seat, amount: share + extra, potIndex }, hands.get(w.seat)!.label);
    }
  });
  finish(state);
}

function award(state: HandState, a: Award, label?: string) {
  player(state, a.seat).stack += a.amount;
  state.awards.push(a);
  state.events.push({ type: "award", ...a, ...(label ? { label } : {}) });
}

function finish(state: HandState) {
  state.toAct = null;
  state.isComplete = true;
  state.events.push({ type: "handEnd" });
}

/** Moves chips from stack to the current bet (capped by the stack); returns the amount. */
function putIn(p: PlayerState, amount: number) {
  const paid = Math.min(amount, p.stack);
  p.stack -= paid;
  p.streetBet += paid;
  p.totalBet += paid;
  p.allIn = p.stack === 0;
  return paid;
}

function draw(state: HandState): Card {
  const card = state.deck.shift();
  if (!card) throw new Error("Deck is empty");
  return card;
}

function player(state: HandState, seat: number): PlayerState {
  const p = state.players.find((x) => x.seat === seat);
  if (!p) throw new Error(`No player in seat ${seat}`);
  return p;
}

/** All players clockwise, starting with the one after `seat` and ending with `seat` itself. */
function playersAfter(state: HandState, seat: number): PlayerState[] {
  return [...state.players.filter((p) => p.seat > seat), ...state.players.filter((p) => p.seat <= seat)];
}

function validateConfig({ smallBlind, bigBlind, ante = 0 }: TableConfig) {
  if (!isPositiveInt(smallBlind) || !isPositiveInt(bigBlind) || smallBlind > bigBlind) {
    throw new Error("Blinds must be positive integers with small ≤ big");
  }
  if (!Number.isInteger(ante) || ante < 0) throw new Error("Ante must be a non-negative integer");
}

const isPositiveInt = (n: number) => Number.isInteger(n) && n > 0;
