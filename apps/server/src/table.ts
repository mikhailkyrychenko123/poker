import {
  type HandState,
  IllegalActionError,
  type PlayerAction,
  act,
  nextDealerSeat,
  startHand,
  timeoutAction,
} from "@poker/engine";
import { type AvatarLook, type LogEntry, MAX_CHAT_LENGTH, MAX_NAME_LENGTH, type SitRequest, type Weapon, WEAPONS } from "@poker/protocol";
import { avatarFor } from "./avatar";
import { describeEvent, describeShowdown } from "./log";

export type TableSettings = {
  name: string;
  smallBlind: number;
  bigBlind: number;
  ante: number;
  seats: number;
  buyIn: number;
  turnTimeMs: number;
  /** Pause before the first hand once enough players sit down. */
  startDelayMs: number;
  /** How long results stay on the table before the next hand. */
  nextHandDelayMs: number;
  /** An offline player loses the seat after this long; null = keeps it forever. */
  disconnectGraceMs: number | null;
};

export type SeatedPlayer = {
  playerId: string;
  name: string;
  weapon: Weapon;
  avatar: AvatarLook;
  /** Chips behind while not in a hand; during a hand the engine's stack is authoritative. */
  stack: number;
  sittingOut: boolean;
  connected: boolean;
  /** Stood up during a hand: leaves when it ends, auto-folds meanwhile. */
  leaving: boolean;
};

/** A user-facing error (shown to the player as is). */
export class TableError extends Error {
  override name = "TableError";
}

const LOG_LIMIT = 100;
const CHAT_INTERVAL_MS = 500;

/**
 * One poker table: seats, the current hand, timers and the hand history.
 * Calls `onChange` whenever anything visible changes.
 */
export class Table {
  readonly seats: (SeatedPlayer | null)[];
  hand: HandState | null = null;
  handNumber = 0;
  log: LogEntry[] = [];
  turnStartedAt = 0;

  private dealerSeat: number | null = null;
  private loggedEvents = 0;
  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private nextHandTimer: ReturnType<typeof setTimeout> | null = null;
  private lastChatAt = new Map<string, number>();
  private disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    readonly settings: TableSettings,
    private readonly onChange: () => void,
    readonly now: () => number = Date.now,
  ) {
    this.seats = Array.from({ length: settings.seats }, () => null);
  }

  get isHandRunning() {
    return !!this.hand && !this.hand.isComplete;
  }

  get isNextHandScheduled() {
    return this.nextHandTimer !== null;
  }

  seatOf(playerId: string | null): number | null {
    if (!playerId) return null;
    const index = this.seats.findIndex((s) => s?.playerId === playerId);
    return index === -1 ? null : index;
  }

  /** Whether the seat takes part in the running hand (even if folded). */
  inHand(seat: number) {
    return this.isHandRunning && this.hand!.players.some((p) => p.seat === seat);
  }

  sit(playerId: string, request: SitRequest) {
    if (!request || typeof request !== "object") throw new TableError("Некорректный запрос");
    const { seat, name, weapon } = request;
    if (!Number.isInteger(seat) || seat < 0 || seat >= this.seats.length) throw new TableError("Нет такого места");
    if (this.seatOf(playerId) !== null) throw new TableError("Вы уже за столом");
    if (this.seats[seat] || this.inHand(seat)) throw new TableError("Место занято");
    if (!WEAPONS.includes(weapon)) throw new TableError("Выберите оружие");
    const cleanName = sanitize(name, MAX_NAME_LENGTH);
    if (!cleanName) throw new TableError("Введите имя");
    if (this.seats.some((s) => s?.name.toLowerCase() === cleanName.toLowerCase())) {
      throw new TableError("Такое имя уже за столом");
    }

    this.seats[seat] = {
      playerId,
      name: cleanName,
      weapon,
      avatar: avatarFor(playerId),
      stack: this.settings.buyIn,
      sittingOut: false,
      connected: true,
      leaving: false,
    };
    this.addLog({ kind: "system", text: `${cleanName} садится за стол` });
    this.scheduleNextHand(this.settings.startDelayMs);
    this.onChange();
  }

  standUp(playerId: string) {
    const seat = this.requireSeat(playerId);
    const player = this.seats[seat]!;
    if (this.inHand(seat)) {
      player.leaving = true;
      player.sittingOut = true;
      this.addLog({ kind: "system", text: `${player.name} встаёт после раздачи` });
      this.autoPlay();
    } else {
      this.seats[seat] = null;
      this.addLog({ kind: "system", text: `${player.name} встаёт из-за стола` });
    }
    this.onChange();
  }

  setSittingOut(playerId: string, value: boolean) {
    const seat = this.requireSeat(playerId);
    const player = this.seats[seat]!;
    if (!value && this.chipsOf(seat) === 0) throw new TableError("Сначала докупите фишки");
    if (player.leaving) throw new TableError("Вы уже встаёте из-за стола");
    player.sittingOut = value;
    if (value) this.autoPlay();
    else this.scheduleNextHand(this.settings.startDelayMs);
    this.onChange();
  }

  rebuy(playerId: string) {
    const seat = this.requireSeat(playerId);
    const player = this.seats[seat]!;
    if (this.inHand(seat) || player.stack > 0) throw new TableError("Докупиться можно только когда фишки закончились");
    player.stack = this.settings.buyIn;
    player.sittingOut = false;
    this.addLog({ kind: "system", text: `${player.name} докупает ${this.settings.buyIn} фишек` });
    this.scheduleNextHand(this.settings.startDelayMs);
    this.onChange();
  }

  setConnected(playerId: string, connected: boolean) {
    const seat = this.seatOf(playerId);
    if (seat === null) return;
    this.seats[seat]!.connected = connected;

    // A player who stays offline gives up the seat, so ghosts don't block the table.
    clearTimeout(this.disconnectTimers.get(playerId));
    this.disconnectTimers.delete(playerId);
    if (!connected && this.settings.disconnectGraceMs !== null) {
      const timer = setTimeout(() => {
        this.disconnectTimers.delete(playerId);
        const current = this.seatOf(playerId);
        const player = current === null ? null : this.seats[current]!;
        if (!player || player.connected || player.leaving) return;
        this.addLog({ kind: "system", text: `${player.name}: нет связи` });
        this.standUp(playerId);
      }, this.settings.disconnectGraceMs);
      this.disconnectTimers.set(playerId, timer);
    }
    this.onChange();
  }

  act(playerId: string, action: PlayerAction) {
    const seat = this.requireSeat(playerId);
    if (!isPlayerAction(action)) throw new TableError("Неизвестное действие");
    if (!this.isHandRunning) throw new TableError("Раздача не идёт");
    if (this.hand!.toAct !== seat) throw new TableError("Сейчас не ваш ход");
    this.apply(seat, action);
  }

  chat(playerId: string, text: string) {
    const seat = this.requireSeat(playerId);
    const clean = sanitize(text, MAX_CHAT_LENGTH);
    if (!clean) return;
    const now = this.now();
    if (now - (this.lastChatAt.get(playerId) ?? 0) < CHAT_INTERVAL_MS) throw new TableError("Не так быстро");
    this.lastChatAt.set(playerId, now);
    this.addLog({ kind: "chat", author: this.seats[seat]!.name, text: clean });
    this.onChange();
  }

  /** Stops timers (tests, shutdown). */
  dispose() {
    this.clearTurnTimer();
    for (const timer of this.disconnectTimers.values()) clearTimeout(timer);
    this.disconnectTimers.clear();
    if (this.nextHandTimer) clearTimeout(this.nextHandTimer);
    this.nextHandTimer = null;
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
    this.addLog({ kind: "system", text: `${player.name} не успевает походить` });
    // Folding on time means the player is away: skip their hands until they come back.
    if (action.type === "fold") player.sittingOut = true;
    this.apply(seat, action);
  }

  private finishHand() {
    for (const p of this.hand!.players) {
      const player = this.seats[p.seat];
      if (player?.playerId === p.id) player.stack = p.stack;
    }
    this.seats.forEach((player, seat) => {
      if (!player) return;
      if (player.leaving) {
        this.seats[seat] = null;
        this.addLog({ kind: "system", text: `${player.name} встаёт из-за стола` });
        return;
      }
      if (player.stack === 0) player.sittingOut = true;
      if (!player.connected) player.sittingOut = true;
    });
    this.scheduleNextHand(this.settings.nextHandDelayMs);
    this.onChange();
  }

  private scheduleNextHand(delayMs: number) {
    if (this.isHandRunning || this.nextHandTimer || this.readySeats().length < 2) return;
    this.nextHandTimer = setTimeout(() => this.startNextHand(), delayMs);
  }

  private startNextHand() {
    this.nextHandTimer = null;
    const ready = this.readySeats();
    if (ready.length < 2) {
      this.onChange();
      return;
    }
    this.dealerSeat = nextDealerSeat(this.dealerSeat, ready);
    this.handNumber++;
    this.loggedEvents = 0;
    const { smallBlind, bigBlind, ante } = this.settings;
    this.hand = startHand({
      config: { smallBlind, bigBlind, ante },
      dealerSeat: this.dealerSeat,
      players: ready.map((seat) => ({ seat, id: this.seats[seat]!.playerId, stack: this.seats[seat]!.stack })),
    });
    this.afterHandChange();
  }

  private readySeats() {
    return this.seats.flatMap((p, seat) => (p && !p.sittingOut && !p.leaving && p.stack > 0 ? [seat] : []));
  }

  private clearTurnTimer() {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = null;
  }

  // ---------- helpers ----------

  private flushLog() {
    const events = this.hand!.events;
    const nameOf = (seat: number) => this.seats[seat]?.name ?? `Место ${seat + 1}`;
    const blinds = `${this.settings.smallBlind}/${this.settings.bigBlind}`;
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

  private chipsOf(seat: number) {
    const inHand = this.isHandRunning ? this.hand!.players.find((p) => p.seat === seat) : undefined;
    return inHand ? inHand.stack : this.seats[seat]!.stack;
  }

  private requireSeat(playerId: string) {
    const seat = this.seatOf(playerId);
    if (seat === null) throw new TableError("Вы не за столом");
    return seat;
  }
}

function isPlayerAction(value: unknown): value is PlayerAction {
  if (!value || typeof value !== "object") return false;
  const { type, to } = value as { type?: unknown; to?: unknown };
  if (type === "raise") return typeof to === "number";
  return type === "fold" || type === "check" || type === "call" || type === "allin";
}

/** Trims, collapses whitespace and drops control characters. */
function sanitize(text: unknown, maxLength: number) {
  if (typeof text !== "string") return "";
  return text
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}
