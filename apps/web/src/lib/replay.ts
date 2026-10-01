import { type Card, type HandEvent, cardText } from "@poker/engine";
import type { ActionType, HandDetail, PlayerView, TableView } from "@poker/protocol";
import { formatChips } from "./format";

export type ReplayStep = { view: TableView; caption: string };

type Seat = {
  stack: number;
  streetBet: number;
  totalBet: number;
  folded: boolean;
  allIn: boolean;
  cards: Card[] | null;
  lastAction?: { type: ActionType; amount?: number };
  handLabel?: string;
  win: number;
};

const STREET_NAMES = { flop: "Флоп", turn: "Тёрн", river: "Ривер" } as const;

/**
 * Re-plays a stored hand event by event and returns one table snapshot per
 * visible moment (after the deal, every action, every new street, showdown,
 * result) — ready to draw with the same components as the live table.
 */
export function buildReplay(hand: HandDetail, viewer: TableView["viewer"]): ReplayStep[] {
  const name = (seat: number) => hand.players.find((p) => p.seat === seat)?.name ?? `Место ${seat + 1}`;
  const seats = new Map<number, Seat>(
    hand.players.map((p) => [
      p.seat,
      { stack: p.startStack, streetBet: 0, totalBet: 0, folded: false, allIn: false, cards: p.holeCards, win: 0 },
    ]),
  );
  let board: Card[] = [];
  let street: TableView["street"] = "preflop";
  let winningCards: Card[] | undefined;
  let finished = false;
  const steps: ReplayStep[] = [];

  const put = (s: Seat, amount: number) => {
    s.stack -= amount;
    s.streetBet += amount;
    s.totalBet += amount;
    s.allIn = s.stack === 0;
  };

  const snapshot = (caption: string, actor: number | null = null) => {
    const collected = [...seats.values()].reduce((sum, s) => sum + s.totalBet - s.streetBet, 0);
    const view: TableView = {
      tableName: `Раздача #${hand.number}`,
      smallBlind: hand.config.smallBlind,
      bigBlind: hand.config.bigBlind,
      ante: hand.config.ante,
      handNumber: hand.number,
      status: "playing",
      street,
      board: [...board],
      pots: finished || collected === 0 ? [] : [collected],
      seats: Array.from({ length: hand.seatCount }, (_, index) => {
        const p = hand.players.find((x) => x.seat === index);
        const s = seats.get(index);
        if (!p || !s) return { index, player: null };
        const player: PlayerView = {
          id: p.userId,
          name: p.name,
          avatar: p.avatar,
          weapon: p.weapon,
          stack: s.stack,
          bet: finished ? 0 : s.streetBet,
          status: s.folded ? "folded" : s.allIn && !finished ? "allin" : "active",
          // Unknown cards are shown face down while the player is still in the hand.
          cards: s.folded ? null : (s.cards ?? (finished ? null : [null, null])),
          connected: true,
        };
        if (s.lastAction && !finished) player.lastAction = { ...s.lastAction };
        if (s.handLabel) player.handLabel = s.handLabel;
        if (finished && s.win) player.win = { amount: s.win };
        return { index, player };
      }),
      dealerSeat: hand.dealerSeat,
      heroSeat: hand.viewerSeat,
      // The player who just acted gets the highlight (no timer is drawn in replays).
      activeSeat: actor,
      turnId: `replay:${steps.length}`,
      turnTimeMs: 0,
      turnElapsedMs: 0,
      heroOptions: null,
      ...(winningCards ? { winningCards } : {}),
      log: [],
      gameActive: true,
      viewer,
      me: null,
      lastResults: null,
    };
    steps.push({ view, caption });
  };

  const events = hand.events;
  let i = 0;
  // Setup: antes and blinds become the first picture.
  const setup: string[] = [];
  for (; i < events.length; i++) {
    const e = events[i];
    if (e.type === "handStart") continue;
    if (e.type === "ante") {
      const s = seats.get(e.seat)!;
      s.stack -= e.amount;
      s.totalBet += e.amount;
      continue;
    }
    if (e.type === "blind") {
      put(seats.get(e.seat)!, e.amount);
      setup.push(`${name(e.seat)} — ${e.blind === "small" ? "малый" : "большой"} блайнд ${formatChips(e.amount)}`);
      continue;
    }
    break;
  }
  snapshot(`Раздача карт. ${setup.join(", ")}`);

  for (; i < events.length; i++) {
    const e: HandEvent = events[i];
    switch (e.type) {
      case "fold": {
        const s = seats.get(e.seat)!;
        s.folded = true;
        s.lastAction = { type: "fold" };
        snapshot(`${name(e.seat)}: фолд`, e.seat);
        break;
      }
      case "check":
        seats.get(e.seat)!.lastAction = { type: "check" };
        snapshot(`${name(e.seat)}: чек`, e.seat);
        break;
      case "call": {
        const s = seats.get(e.seat)!;
        put(s, e.amount);
        s.lastAction = { type: e.allIn ? "allin" : "call", amount: e.amount };
        snapshot(`${name(e.seat)}: колл ${formatChips(e.amount)}${e.allIn ? " (ва-банк)" : ""}`, e.seat);
        break;
      }
      case "bet":
      case "raise": {
        const s = seats.get(e.seat)!;
        put(s, e.to - s.streetBet);
        s.lastAction = { type: e.allIn ? "allin" : e.type, amount: e.to };
        const verb = e.type === "bet" ? "ставка" : "рейз до";
        snapshot(`${name(e.seat)}: ${verb} ${formatChips(e.to)}${e.allIn ? " (ва-банк)" : ""}`, e.seat);
        break;
      }
      case "uncalledReturned": {
        const s = seats.get(e.seat)!;
        s.stack += e.amount;
        s.streetBet -= e.amount;
        s.totalBet -= e.amount;
        s.allIn = false;
        snapshot(`${name(e.seat)} забирает несыгранные ${formatChips(e.amount)}`);
        break;
      }
      case "street":
        for (const s of seats.values()) {
          s.streetBet = 0;
          s.lastAction = undefined;
        }
        board = [...board, ...e.cards];
        street = e.street;
        snapshot(`${STREET_NAMES[e.street]}: ${e.cards.map(cardText).join(" ")}`);
        break;
      case "showdown":
        street = "showdown";
        for (const h of e.hands) {
          const s = seats.get(h.seat)!;
          s.cards = h.cards;
          s.handLabel = h.label;
        }
        snapshot("Вскрытие: " + e.hands.map((h) => `${name(h.seat)} — ${h.label}`).join(", "));
        break;
      case "award": {
        const s = seats.get(e.seat)!;
        s.stack += e.amount;
        s.win += e.amount;
        const showdown = events.find((x): x is Extract<HandEvent, { type: "showdown" }> => x.type === "showdown");
        if (e.potIndex === 0 && showdown) winningCards = showdown.hands.find((h) => h.seat === e.seat)?.best;
        // Several awards in a row (split or side pots) make one final picture.
        if (events[i + 1]?.type !== "award") {
          finished = true;
          const winners = [...seats.entries()].filter(([, x]) => x.win > 0);
          snapshot(`Итог: ${winners.map(([seat, x]) => `${name(seat)} +${formatChips(x.win)}`).join(", ")}`);
        }
        break;
      }
      default:
        break;
    }
  }

  if (hand.aborted) snapshot("Раздача прервана админом — все ставки вернулись игрокам");
  return steps;
}
