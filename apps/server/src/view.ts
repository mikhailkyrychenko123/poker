import { type HandEvent, type HandState, getLegalActions } from "@poker/engine";
import type { ActionType, AdminState, GameResult, PlayerView, SeatView, TableView } from "@poker/protocol";
import { avatarFor } from "./avatar";
import type { Db, UserRow } from "./db";
import type { Table } from "./table";

const VISIBLE_LOG = 60;

/**
 * What one viewer is allowed to see. Other players' hole cards are only
 * included after they were shown at showdown — never before.
 */
export function buildView(table: Table, viewer: UserRow, lastResults: GameResult[] | null): TableView {
  const { settings, hand } = table;
  const heroSeat = table.seatOf(viewer.id);
  const running = table.isHandRunning;
  const complete = !!hand?.isComplete;

  const showdown = hand?.events.find((e): e is Extract<HandEvent, { type: "showdown" }> => e.type === "showdown");
  const shown = new Map(showdown?.hands.map((h) => [h.seat, h]) ?? []);
  const winnings = new Map<number, number>();
  if (complete) for (const a of hand!.awards) winnings.set(a.seat, (winnings.get(a.seat) ?? 0) + a.amount);
  const lastActions = running ? lastActionsOnStreet(hand!) : new Map();

  const seats: SeatView[] = table.seats.map((player, index) => {
    const member = player && table.member(player.userId);
    if (!player || !member) return { index, player: null };
    const inHand = hand?.players.find((p) => p.seat === index && p.id === player.userId);

    let cards: PlayerView["cards"] = null;
    if (inHand && !inHand.folded) {
      if (index === heroSeat) cards = inHand.holeCards;
      else cards = shown.get(index)?.cards ?? (running ? [null, null] : null);
    }

    const view: PlayerView = {
      id: player.userId,
      name: member.name,
      avatar: avatarFor(player.userId),
      weapon: member.weapon,
      // Once a hand is over the saved chips are the truth (they include any top-up).
      stack: inHand && running ? inHand.stack : member.chips,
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
    const pending = table.pendingFor(player.userId);
    if (pending) view.pendingChips = pending;
    return { index, player: view };
  });

  const legal = running && hand!.toAct === heroSeat ? getLegalActions(hand!) : null;
  const mainWinner = complete ? hand!.awards.find((a) => a.potIndex === 0)?.seat : undefined;
  const heroPlayer = heroSeat === null ? null : table.seats[heroSeat]!;
  const member = table.member(viewer.id);

  return {
    tableName: settings.name,
    smallBlind: settings.smallBlind,
    bigBlind: settings.bigBlind,
    ante: settings.ante,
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
    ...(mainWinner !== undefined && shown.has(mainWinner) ? { winningCards: shown.get(mainWinner)!.best } : {}),
    log: table.log.slice(-VISIBLE_LOG),
    gameActive: !!table.game,
    viewer: {
      userId: viewer.id,
      name: viewer.name,
      isAdmin: viewer.isAdmin,
      inGame: !!member,
      chips: member?.chips ?? null,
      weapon: member?.weapon ?? viewer.weapon,
    },
    me: heroPlayer && { sittingOut: heroPlayer.sittingOut },
    lastResults: table.game ? null : lastResults,
  };
}

/** Everything the admin panel shows. */
export function buildAdminState(
  table: Table,
  db: Db,
  connectedUsers: Set<string>,
  publicUrl: string | null,
): AdminState {
  const { settings } = table;
  const handStacks = new Map(table.isHandRunning ? table.hand!.players.map((p) => [p.id, p.stack]) : []);
  return {
    publicUrl,
    settings: {
      smallBlind: settings.smallBlind,
      bigBlind: settings.bigBlind,
      ante: settings.ante,
      turnTimeSec: Math.round(settings.turnTimeMs / 1000),
    },
    game: table.game && {
      startedAt: table.game.startedAt,
      players: [...table.game.members.values()].map((m) => ({
        userId: m.userId,
        name: m.name,
        startingChips: m.startingChips,
        addedChips: m.addedChips,
        chips: m.chips,
        liveChips: handStacks.get(m.userId) ?? m.chips,
        pendingChips: table.pendingFor(m.userId),
        seat: table.seatOf(m.userId),
        connected: connectedUsers.has(m.userId),
        inHand: handStacks.has(m.userId),
      })),
    },
    lastResults: db.lastResults(),
    hand: {
      running: table.isHandRunning,
      number: table.handNumber,
      dealerSeat: table.hand?.dealerSeat ?? null,
      nextDealerSeat: table.upcomingDealer,
    },
    seats: table.seats.flatMap((p, seat) => (p ? [{ seat, userId: p.userId, name: table.nameAt(seat) }] : [])),
    users: db.users().map((u) => ({ id: u.id, name: u.name, isAdmin: u.isAdmin, createdAt: u.createdAt })),
    invites: db.openInvites(),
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
