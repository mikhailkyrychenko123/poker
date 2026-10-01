import {
  type HandState,
  IllegalActionError,
  type PlayerAction,
  act,
  nextDealerSeat,
  startHand,
  timeoutAction,
} from "@poker/engine";
import { type LogEntry, MAX_CHAT_LENGTH, type SitRequest, type TableSettingsInput, WEAPONS } from "@poker/protocol";
import type { Db, GameMember } from "./db";
import { describeEvent, describeShowdown } from "./log";

export type TableSettings = {
  name: string;
  seats: number;
  smallBlind: number;
  bigBlind: number;
  ante: number;
  turnTimeMs: number;
  /** Pause before the first hand once enough players sit down. */
  startDelayMs: number;
  /** How long results stay on the table before the next hand. */
  nextHandDelayMs: number;
  /** An offline player loses the seat after this long; null = keeps it forever. */
  disconnectGraceMs: number | null;
};

/** Why a seated player isn't being dealt in; decides when they come back on their own. */
type AwayReason = "manual" | "timeout" | "offline" | "broke";

export type SeatedPlayer = {
  userId: string;
  sittingOut: boolean;
  awayReason: AwayReason | null;
  connected: boolean;
  /** Stood up during a hand: leaves when it ends, auto-folds meanwhile. */
  leaving: boolean;
};

export type Game = { id: number; startedAt: number; members: Map<string, GameMember> };

/** A user-facing error (shown to the player as is). */
export class TableError extends Error {
  override name = "TableError";
}

const LOG_LIMIT = 100;
const CHAT_INTERVAL_MS = 500;
const MAX_CHIPS = 1_000_000_000;

/**
 * The poker table: seats, the current hand, timers, the big game with each
 * player's chips, and the hand history. Chips are saved to the database at
 * hand boundaries. Calls `onChange` whenever anything visible changes.
 */
export class Table {
  readonly seats: (SeatedPlayer | null)[];
  game: Game | null = null;
  hand: HandState | null = null;
  handNumber = 0;
  log: LogEntry[] = [];
  turnStartedAt = 0;

  private dealerSeat: number | null = null;
  /** Dealer the admin picked for the next hand. */
  private forcedDealer: number | null = null;
  private handStartedAt = 0;
  private loggedEvents = 0;
  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private nextHandTimer: ReturnType<typeof setTimeout> | null = null;
  private lastChatAt = new Map<string, number>();
  /**
   * Chips the admin added to players who are in the running hand. They are
   * already counted in the member's saved chips (so an aborted hand or a
   * restart keeps them) and are put on top of the hand result when it ends.
   */
  private pendingChips = new Map<string, number>();
  private disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    readonly settings: TableSettings,
    private readonly db: Db,
    private readonly onChange: () => void,
    readonly now: () => number = Date.now,
  ) {
    this.seats = Array.from({ length: settings.seats }, () => null);
    this.restore();
  }

  /** Picks up where the server left off: settings, the big game, chips and seats. */
  private restore() {
    const saved = this.db.tableSettings();
    if (saved) this.applySettings(saved);
    const meta = this.db.tableMeta();
    this.handNumber = meta.handNumber;
    this.dealerSeat = meta.dealerSeat;

    const game = this.db.activeGame();
    if (!game) return;
    this.loadGame(game.id, game.startedAt);
    for (const m of this.game!.members.values()) {
      if (m.seat === null || m.seat >= this.seats.length) continue;
      // Everyone starts offline; they're dealt in again as soon as they reconnect.
      this.seats[m.seat] = { userId: m.userId, sittingOut: true, awayReason: "offline", connected: false, leaving: false };
    }
  }

  private loadGame(id: number, startedAt: number) {
    this.game = { id, startedAt, members: new Map(this.db.members(id).map((m) => [m.userId, m])) };
  }

  get isHandRunning() {
    return !!this.hand && !this.hand.isComplete;
  }

  get isNextHandScheduled() {
    return this.nextHandTimer !== null;
  }

  member(userId: string): GameMember | null {
    return this.game?.members.get(userId) ?? null;
  }

  seatOf(userId: string | null): number | null {
    if (!userId) return null;
    const index = this.seats.findIndex((s) => s?.userId === userId);
    return index === -1 ? null : index;
  }

  /** Whether the seat takes part in the running hand (even if folded). */
  inHand(seat: number) {
    return this.isHandRunning && this.hand!.players.some((p) => p.seat === seat);
  }

  nameAt(seat: number) {
    const player = this.seats[seat];
    return (player && this.member(player.userId)?.name) ?? `Место ${seat + 1}`;
  }

  /** Dealer of the next hand, if one could start now. */
  get upcomingDealer(): number | null {
    const ready = this.readySeats();
    if (ready.length < 2) return null;
    if (this.forcedDealer !== null && ready.includes(this.forcedDealer)) return this.forcedDealer;
    return nextDealerSeat(this.dealerSeat, ready);
  }

  // ---------- player commands ----------

  sit(userId: string, request: SitRequest) {
    if (!request || typeof request !== "object") throw new TableError("Некорректный запрос");
    const { seat, weapon } = request;
    if (!this.game) throw new TableError("Большая игра ещё не начата");
    const member = this.member(userId);
    if (!member) throw new TableError("Вас нет в этой игре — попросите админа добавить");
    if (!Number.isInteger(seat) || seat < 0 || seat >= this.seats.length) throw new TableError("Нет такого места");
    if (this.seatOf(userId) !== null) throw new TableError("Вы уже за столом");
    if (this.seats[seat] || this.inHand(seat)) throw new TableError("Место занято");
    if (!WEAPONS.includes(weapon)) throw new TableError("Выберите оружие");

    const broke = member.chips === 0;
    this.seats[seat] = { userId, sittingOut: broke, awayReason: broke ? "broke" : null, connected: true, leaving: false };
    member.weapon = weapon;
    member.seat = seat;
    this.db.setWeapon(userId, weapon);
    this.saveMember(member);
    this.addLog({ kind: "system", text: `${member.name} садится за стол` });
    this.scheduleNextHand(this.settings.startDelayMs);
    this.onChange();
  }

  standUp(userId: string) {
    const seat = this.requireSeat(userId);
    const player = this.seats[seat]!;
    if (this.inHand(seat)) {
      player.leaving = true;
      player.sittingOut = true;
      this.addLog({ kind: "system", text: `${this.nameAt(seat)} встаёт после раздачи` });
      this.autoPlay();
    } else {
      this.removeFromSeat(seat);
    }
    this.onChange();
  }

  setSittingOut(userId: string, value: boolean) {
    const seat = this.requireSeat(userId);
    const player = this.seats[seat]!;
    if (!value && this.member(userId)!.chips === 0 && !this.inHand(seat)) {
      throw new TableError("У вас нет фишек — попросите админа");
    }
    if (player.leaving) throw new TableError("Вы уже встаёте из-за стола");
    player.sittingOut = value;
    player.awayReason = value ? "manual" : null;
    if (value) this.autoPlay();
    else this.scheduleNextHand(this.settings.startDelayMs);
    this.onChange();
  }

  setConnected(userId: string, connected: boolean) {
    const seat = this.seatOf(userId);
    if (seat === null) return;
    const player = this.seats[seat]!;
    player.connected = connected;
    if (connected && player.awayReason === "offline") {
      player.sittingOut = false;
      player.awayReason = null;
      this.scheduleNextHand(this.settings.startDelayMs);
    }

    // A player who stays offline gives up the seat (unless the grace is unlimited).
    clearTimeout(this.disconnectTimers.get(userId));
    this.disconnectTimers.delete(userId);
    if (!connected && this.settings.disconnectGraceMs !== null) {
      const timer = setTimeout(() => {
        this.disconnectTimers.delete(userId);
        const current = this.seatOf(userId);
        const p = current === null ? null : this.seats[current]!;
        if (!p || p.connected || p.leaving) return;
        this.addLog({ kind: "system", text: `${this.nameAt(current!)}: нет связи` });
        this.standUp(userId);
      }, this.settings.disconnectGraceMs);
      this.disconnectTimers.set(userId, timer);
    }
    this.onChange();
  }

  act(userId: string, action: PlayerAction) {
    const seat = this.requireSeat(userId);
    if (!isPlayerAction(action)) throw new TableError("Неизвестное действие");
    if (!this.isHandRunning) throw new TableError("Раздача не идёт");
    if (this.hand!.toAct !== seat) throw new TableError("Сейчас не ваш ход");
    this.apply(seat, action);
  }

  chat(userId: string, text: string) {
    const seat = this.requireSeat(userId);
    const clean = sanitize(text, MAX_CHAT_LENGTH);
    if (!clean) return;
    const now = this.now();
    if (now - (this.lastChatAt.get(userId) ?? 0) < CHAT_INTERVAL_MS) throw new TableError("Не так быстро");
    this.lastChatAt.set(userId, now);
    this.addLog({ kind: "chat", author: this.nameAt(seat), text: clean });
    this.onChange();
  }

  // ---------- admin commands ----------

  updateSettings(input: TableSettingsInput) {
    const { smallBlind, bigBlind, ante, turnTimeSec } = input ?? ({} as TableSettingsInput);
    if (!isInt(smallBlind, 1, MAX_CHIPS) || !isInt(bigBlind, smallBlind, MAX_CHIPS)) {
      throw new TableError("Блайнды: целые числа, малый ≥ 1, большой ≥ малого");
    }
    if (!isInt(ante, 0, bigBlind)) throw new TableError("Анте: от 0 до большого блайнда");
    if (!isInt(turnTimeSec, 10, 3600)) throw new TableError("Время на ход: от 10 секунд до часа");
    this.applySettings(input);
    this.db.saveTableSettings({ smallBlind, bigBlind, ante, turnTimeSec });
    const suffix = this.isHandRunning ? " (со следующей раздачи)" : "";
    this.addLog({ kind: "system", text: `Админ: блайнды ${smallBlind}/${bigBlind}${ante ? `, анте ${ante}` : ""}${suffix}` });
    this.onChange();
  }

  startGame(players: { userId: string; chips: number }[]) {
    if (this.game) throw new TableError("Большая игра уже идёт — сначала завершите её");
    if (!Array.isArray(players) || players.length === 0) throw new TableError("Выберите хотя бы одного игрока");
    const ids = new Set<string>();
    for (const p of players) {
      if (!p || typeof p.userId !== "string" || !this.db.user(p.userId)) throw new TableError("Нет такого игрока");
      if (ids.has(p.userId)) throw new TableError("Игрок указан дважды");
      if (!isInt(p.chips, 0, MAX_CHIPS)) throw new TableError("Фишки — целое число от 0");
      ids.add(p.userId);
    }
    const now = this.now();
    const id = this.db.startGame(players, now);
    this.loadGame(id, now);
    this.forcedDealer = null;
    this.addLog({ kind: "street", text: "Началась большая игра!" });
    this.onChange();
  }

  endGame() {
    const game = this.requireGame();
    this.abortHand();
    this.cancelNextHand();
    for (let seat = 0; seat < this.seats.length; seat++) this.seats[seat] = null;
    for (const m of game.members.values()) {
      m.seat = null;
      this.saveMember(m);
    }
    this.db.endGame(game.id, this.now());
    this.game = null;
    this.addLog({ kind: "street", text: "Большая игра завершена" });
    this.onChange();
  }

  addPlayer(userId: string, chips: number) {
    const game = this.requireGame();
    const user = typeof userId === "string" ? this.db.user(userId) : null;
    if (!user) throw new TableError("Нет такого игрока");
    if (game.members.has(userId)) throw new TableError("Игрок уже в игре");
    if (!isInt(chips, 0, MAX_CHIPS)) throw new TableError("Фишки — целое число от 0");
    this.db.addMember(game.id, userId, chips);
    this.loadGame(game.id, game.startedAt);
    this.addLog({ kind: "system", text: `${user.name} присоединяется к игре с ${chips} фишками` });
    this.onChange();
  }

  setChips(userId: string, chips: number) {
    this.requireGame();
    const member = this.member(userId);
    if (!member) throw new TableError("Игрок не в игре");
    if (!isInt(chips, 0, MAX_CHIPS)) throw new TableError("Фишки — целое число от 0");
    const seat = this.seatOf(userId);
    if (seat !== null && this.inHand(seat)) {
      throw new TableError("Игрок сейчас в раздаче — дождитесь её конца или сбросьте раздачу");
    }
    member.addedChips += chips - member.chips;
    member.chips = chips;
    this.saveMember(member);
    const player = seat === null ? null : this.seats[seat]!;
    if (player && chips > 0 && player.awayReason === "broke") {
      player.sittingOut = false;
      player.awayReason = null;
      this.scheduleNextHand(this.settings.startDelayMs);
    }
    if (player && chips === 0) {
      player.sittingOut = true;
      player.awayReason = "broke";
    }
    this.addLog({ kind: "system", text: `Админ: у ${member.name} теперь ${chips} фишек` });
    this.onChange();
  }

  /**
   * Aborts the running hand and gives every chip bet in it back, then deals a
   * fresh hand with the chosen dealer (null = the next one in turn).
   */
  resetHand(dealerSeat: number | null) {
    this.requireGame();
    if (dealerSeat !== null && (!Number.isInteger(dealerSeat) || !this.seats[dealerSeat])) {
      throw new TableError("Дилером может быть только занятое место");
    }
    const wasRunning = this.isHandRunning;
    this.abortHand();
    this.forcedDealer = dealerSeat;
    this.cancelNextHand();
    this.addLog({
      kind: "street",
      text: `${wasRunning ? "Админ сбросил раздачу — ставки возвращены. " : ""}Дилер: ${
        dealerSeat === null ? "по очереди" : this.nameAt(dealerSeat)
      }`,
    });
    this.scheduleNextHand(this.settings.startDelayMs);
    this.onChange();
  }

  /** Tops a player up. During a hand the chips are credited as soon as it ends (table stakes). */
  addChips(userId: string, amount: number) {
    this.requireGame();
    const member = this.member(userId);
    if (!member) throw new TableError("Игрок не в игре");
    if (!isInt(amount, 1, MAX_CHIPS)) throw new TableError("Сколько добавить: целое число больше 0");
    if (member.chips + amount > MAX_CHIPS) throw new TableError("Слишком много фишек");

    member.chips += amount;
    member.addedChips += amount;
    this.saveMember(member);

    const seat = this.seatOf(userId);
    const inHand = seat !== null && this.inHand(seat);
    if (inHand) {
      this.pendingChips.set(userId, (this.pendingChips.get(userId) ?? 0) + amount);
    } else {
      const player = seat === null ? null : this.seats[seat]!;
      if (player?.awayReason === "broke") {
        player.sittingOut = false;
        player.awayReason = null;
        this.scheduleNextHand(this.settings.startDelayMs);
      }
    }
    this.addLog({
      kind: "system",
      text: `Админ добавил ${member.name} ${amount} фишек${inHand ? " (после этой раздачи)" : ""}`,
    });
    this.onChange();
  }

  /** Chips added during the running hand that will be credited when it ends. */
  pendingFor(userId: string) {
    return this.pendingChips.get(userId) ?? 0;
  }

  kick(userId: string) {
    if (this.seatOf(userId) === null) throw new TableError("Игрок не за столом");
    this.standUp(userId);
  }

  /** Stops timers (tests, shutdown). */
  dispose() {
    this.clearTurnTimer();
    for (const timer of this.disconnectTimers.values()) clearTimeout(timer);
    this.disconnectTimers.clear();
    this.cancelNextHand();
  }

  // ---------- hand flow ----------

  private apply(seat: number, action: PlayerAction) {
    try {
      this.hand = act(this.hand!, seat, action);
    } catch (e) {
      if (e instanceof IllegalActionError) throw new TableError(e.message);
      throw e;
    }
    this.afterHandChange();
  }

  private afterHandChange() {
    this.clearTurnTimer();
    this.flushLog();
    if (this.hand!.isComplete) {
      this.finishHand();
      return;
    }
    if (this.autoPlay()) return;
    this.turnStartedAt = this.now();
    this.turnTimer = setTimeout(() => this.onTurnTimeout(), this.settings.turnTimeMs);
    this.onChange();
  }

  /** Players who are away check or fold instantly. Returns true if it acted. */
  private autoPlay(): boolean {
    if (!this.isHandRunning) return false;
    const seat = this.hand!.toAct!;
    const player = this.seats[seat];
    if (player && !player.sittingOut && !player.leaving) return false;
    this.apply(seat, timeoutAction(this.hand!));
    return true;
  }

  private onTurnTimeout() {
    this.turnTimer = null;
    if (!this.isHandRunning) return;
    const seat = this.hand!.toAct!;
    const action = timeoutAction(this.hand!);
    const player = this.seats[seat]!;
    this.addLog({ kind: "system", text: `${this.nameAt(seat)} не успевает походить` });
    // Folding on time means the player is away: skip their hands until they come back.
    if (action.type === "fold") {
      player.sittingOut = true;
      player.awayReason = "timeout";
    }
    this.apply(seat, action);
  }

  private finishHand() {
    const hand = this.hand!;
    for (const p of hand.players) {
      const member = this.member(p.id);
      if (member) member.chips = p.stack + this.pendingFor(p.id);
    }
    this.pendingChips.clear();
    this.db.transaction(() => {
      for (const p of hand.players) {
        const member = this.member(p.id);
        if (member) this.saveMember(member);
      }
      this.recordHand(false);
    });
    this.seats.forEach((player, seat) => {
      if (!player) return;
      if (player.leaving) {
        this.removeFromSeat(seat);
        return;
      }
      if (this.member(player.userId)!.chips === 0) {
        player.sittingOut = true;
        player.awayReason = "broke";
      } else if (!player.connected) {
        player.sittingOut = true;
        player.awayReason = "offline";
      }
    });
    this.scheduleNextHand(this.settings.nextHandDelayMs);
    this.onChange();
  }

  /**
   * Drops the current hand. Chips were never written back during it, so every
   * player simply keeps what they had before the hand started.
   */
  private abortHand() {
    this.clearTurnTimer();
    // Pending top-ups are already in the saved chips, which is exactly what the players keep now.
    this.pendingChips.clear();
    if (!this.hand) return;
    if (!this.hand.isComplete) this.recordHand(true);
    this.hand = null;
    this.seats.forEach((player, seat) => {
      if (player?.leaving) this.removeFromSeat(seat);
    });
  }

  private scheduleNextHand(delayMs: number) {
    if (!this.game || this.isHandRunning || this.nextHandTimer || this.readySeats().length < 2) return;
    this.nextHandTimer = setTimeout(() => this.startNextHand(), delayMs);
  }

  private cancelNextHand() {
    if (this.nextHandTimer) clearTimeout(this.nextHandTimer);
    this.nextHandTimer = null;
  }

  private startNextHand() {
    this.nextHandTimer = null;
    const dealer = this.upcomingDealer;
    if (dealer === null) {
      this.onChange();
      return;
    }
    const ready = this.readySeats();
    this.dealerSeat = dealer;
    this.forcedDealer = null;
    this.handNumber++;
    this.handStartedAt = this.now();
    this.loggedEvents = 0;
    this.db.saveTableMeta({ handNumber: this.handNumber, dealerSeat: this.dealerSeat });
    const { smallBlind, bigBlind, ante } = this.settings;
    this.hand = startHand({
      config: { smallBlind, bigBlind, ante },
      dealerSeat: dealer,
      players: ready.map((seat) => {
        const { userId } = this.seats[seat]!;
        return { seat, id: userId, stack: this.member(userId)!.chips };
      }),
    });
    this.afterHandChange();
  }

  private readySeats() {
    return this.seats.flatMap((p, seat) =>
      p && !p.sittingOut && !p.leaving && (this.member(p.userId)?.chips ?? 0) > 0 ? [seat] : [],
    );
  }

  private clearTurnTimer() {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = null;
  }

  // ---------- helpers ----------

  private applySettings({ smallBlind, bigBlind, ante, turnTimeSec }: TableSettingsInput) {
    Object.assign(this.settings, { smallBlind, bigBlind, ante, turnTimeMs: turnTimeSec * 1000 });
  }

  private removeFromSeat(seat: number) {
    const player = this.seats[seat]!;
    this.addLog({ kind: "system", text: `${this.nameAt(seat)} встаёт из-за стола` });
    this.seats[seat] = null;
    const member = this.member(player.userId);
    if (member) {
      member.seat = null;
      this.saveMember(member);
    }
  }

  private saveMember(member: GameMember) {
    if (this.game) this.db.saveMember(this.game.id, member);
  }

  private recordHand(aborted: boolean) {
    if (!this.game || !this.hand) return;
    this.db.recordHand({
      gameId: this.game.id,
      number: this.handNumber,
      dealerSeat: this.hand.dealerSeat,
      startedAt: this.handStartedAt,
      endedAt: this.now(),
      aborted,
      state: this.hand,
    });
  }

  private flushLog() {
    const events = this.hand!.events;
    const nameOf = (seat: number) => this.nameAt(seat);
    const blinds = `${this.hand!.config.smallBlind}/${this.hand!.config.bigBlind}`;
    for (const event of events.slice(this.loggedEvents)) {
      const entry = describeEvent(event, nameOf, this.handNumber, blinds);
      if (entry) this.addLog(entry);
      if (event.type === "showdown") describeShowdown(event, nameOf).forEach((e) => this.addLog(e));
    }
    this.loggedEvents = events.length;
  }

  private addLog(entry: LogEntry) {
    this.log.push(entry);
    if (this.log.length > LOG_LIMIT) this.log.splice(0, this.log.length - LOG_LIMIT);
  }

  private requireSeat(userId: string) {
    const seat = this.seatOf(userId);
    if (seat === null) throw new TableError("Вы не за столом");
    return seat;
  }

  private requireGame() {
    if (!this.game) throw new TableError("Большая игра не идёт");
    return this.game;
  }
}

const isInt = (n: unknown, min: number, max: number): n is number =>
  typeof n === "number" && Number.isInteger(n) && n >= min && n <= max;

function isPlayerAction(value: unknown): value is PlayerAction {
  if (!value || typeof value !== "object") return false;
  const { type, to } = value as { type?: unknown; to?: unknown };
  if (type === "raise") return typeof to === "number";
  return type === "fold" || type === "check" || type === "call" || type === "allin";
}

/** Trims, collapses whitespace and drops control characters. */
export function sanitize(text: unknown, maxLength: number) {
  if (typeof text !== "string") return "";
  return text
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}
