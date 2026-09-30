import { type Card, type HandEvent, type HandState, getLegalActions } from "@poker/engine";
import type { ActionType, PlayerView, SeatView, TableView } from "@poker/protocol";
import type { Table } from "./table";

const VISIBLE_LOG = 60;

/**
 * What one viewer is allowed to see. Other players' hole cards are only
 * included after they were shown at showdown — never before.
 */
export function buildView(table: Table, viewerId: string | null): TableView {
  const { settings, hand } = table;
  const heroSeat = table.seatOf(viewerId);
  const running = table.isHandRunning;
  const complete = !!hand?.isComplete;

  const showdown = hand?.events.find((e): e is Extract<HandEvent, { type: "showdown" }> => e.type === "showdown");
  const shown = new Map(showdown?.hands.map((h) => [h.seat, h]) ?? []);
  const winnings = new Map<number, number>();
  if (complete) for (const a of hand!.awards) winnings.set(a.seat, (winnings.get(a.seat) ?? 0) + a.amount);
  const lastActions = running ? lastActionsOnStreet(hand!) : new Map();

  const seats: SeatView[] = table.seats.map((player, index) => {
    if (!player) return { index, player: null };
    const inHand = hand?.players.find((p) => p.seat === index && p.id === player.playerId);

    let cards: PlayerView["cards"] = null;
    if (inHand && !inHand.folded) {
      if (index === heroSeat) cards = inHand.holeCards;
      else cards = shown.get(index)?.cards ?? (running ? [null, null] : null);
    }

    const view: PlayerView = {
      id: player.playerId,
      name: player.name,
      avatar: player.avatar,
      weapon: player.weapon,
      stack: inHand ? inHand.stack : player.stack,
      bet: inHand && running ? inHand.streetBet : 0,
      status:
        inHand?.folded && running
          ? "folded"
          : inHand?.allIn && running
            ? "allin"
            : player.sittingOut
              ? "sittingOut"
              : "active",
      cards,
      connected: player.connected,
    };
    const lastAction = lastActions.get(index);
    if (lastAction) view.lastAction = lastAction;
    const label = shown.get(index)?.label;
    if (label && inHand && !inHand.folded) view.handLabel = label;
    const won = winnings.get(index);
    if (won) view.win = { amount: won };
    return { index, player: view };
  });

  const legal = running && hand!.toAct === heroSeat ? getLegalActions(hand!) : null;
  const mainWinner = complete ? hand!.awards.find((a) => a.potIndex === 0)?.seat : undefined;
  const heroPlayer = heroSeat === null ? null : table.seats[heroSeat]!;

  return {
    tableName: settings.name,
    smallBlind: settings.smallBlind,
    bigBlind: settings.bigBlind,
    ante: settings.ante,
    buyIn: settings.buyIn,
    handNumber: table.handNumber,
    status: running ? "playing" : table.isNextHandScheduled ? "handOver" : "waiting",
    street: complete && showdown ? "showdown" : (hand?.street ?? "preflop"),
    board: hand?.board ?? [],
    pots: running ? collectedPots(hand!) : [],
    seats,
    dealerSeat: hand?.dealerSeat ?? null,
    heroSeat,
    activeSeat: running ? hand!.toAct : null,
    turnId: `${table.handNumber}:${hand?.events.length ?? 0}`,
    turnTimeMs: settings.turnTimeMs,
    turnElapsedMs: running ? table.now() - table.turnStartedAt : 0,
    heroOptions: legal && {
      callAmount: legal.callAmount,
      canCheck: legal.canCheck,
      minRaiseTo: legal.canRaise ? legal.minRaiseTo : null,
      maxRaiseTo: legal.canRaise ? legal.maxRaiseTo : null,
    },
    ...(mainWinner !== undefined && shown.has(mainWinner) ? { winningCards: shown.get(mainWinner)!.best as Card[] } : {}),
    log: table.log.slice(-VISIBLE_LOG),
    me: heroPlayer && {
      sittingOut: heroPlayer.sittingOut,
      canRebuy: heroPlayer.stack === 0 && !table.inHand(heroSeat!),
    },
  };
}

function collectedPots(hand: HandState) {
  const total = hand.players.reduce((sum, p) => sum + p.totalBet - p.streetBet, 0);
  return total > 0 ? [total] : [];
}

/** Each player's latest action since the current street began. */
function lastActionsOnStreet(hand: HandState) {
  const result = new Map<number, { type: ActionType; amount?: number }>();
  for (const e of hand.events) {
    switch (e.type) {
      case "street":
        result.clear();
        break;
      case "fold":
      case "check":
        result.set(e.seat, { type: e.type });
        break;
      case "call":
        result.set(e.seat, { type: e.allIn ? "allin" : "call", amount: e.amount });
        break;
      case "bet":
      case "raise":
        result.set(e.seat, { type: e.allIn ? "allin" : e.type, amount: e.to });
        break;
    }
  }
  return result;
}
