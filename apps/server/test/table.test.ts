import { getLegalActions } from "@poker/engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Table, type TableSettings } from "../src/table";
import { buildView } from "../src/view";

const GRACE_MS = 60_000;

const SETTINGS: TableSettings = {
  name: "Тестовый стол",
  smallBlind: 10,
  bigBlind: 20,
  ante: 0,
  seats: 6,
  buyIn: 1000,
  turnTimeMs: 10_000,
  startDelayMs: 1_000,
  nextHandDelayMs: 2_000,
  disconnectGraceMs: GRACE_MS,
};

let table: Table;

beforeEach(() => {
  vi.useFakeTimers();
  table = new Table(SETTINGS, () => {});
});

afterEach(() => {
  table.dispose();
  vi.useRealTimers();
});

/** Seats "a" in seat 0 and "b" in seat 3 and waits for the first hand. */
function headsUp() {
  table.sit("a", { seat: 0, name: "Алиса", weapon: "blaster" });
  table.sit("b", { seat: 3, name: "Боб", weapon: "toyGun" });
  vi.advanceTimersByTime(SETTINGS.startDelayMs);
}

const idAt = (seat: number) => table.seats[seat]!.playerId;

/** Checks or calls until the hand ends. */
function checkDown() {
  while (table.isHandRunning) {
    const legal = getLegalActions(table.hand!)!;
    table.act(idAt(legal.seat), legal.canCheck ? { type: "check" } : { type: "call" });
  }
}

const chipsOnTable = () => table.seats.reduce((sum, s) => sum + (s?.stack ?? 0), 0);

describe("seating and starting hands", () => {
  it("starts a hand only once two players are seated and the delay has passed", () => {
    table.sit("a", { seat: 0, name: "Алиса", weapon: "blaster" });
    vi.advanceTimersByTime(60_000);
    expect(table.hand).toBeNull();
    expect(buildView(table, "a").status).toBe("waiting");

    table.sit("b", { seat: 3, name: "Боб", weapon: "toyGun" });
    vi.advanceTimersByTime(SETTINGS.startDelayMs - 1);
    expect(table.hand).toBeNull();
    vi.advanceTimersByTime(1);
    expect(table.isHandRunning).toBe(true);
    expect(table.handNumber).toBe(1);
  });

  it("rejects bad seating requests", () => {
    table.sit("a", { seat: 0, name: "Алиса", weapon: "blaster" });
    expect(() => table.sit("b", { seat: 0, name: "Боб", weapon: "blaster" })).toThrow("Место занято");
    expect(() => table.sit("a", { seat: 1, name: "Алиса2", weapon: "blaster" })).toThrow("Вы уже за столом");
    expect(() => table.sit("b", { seat: 1, name: " алиса ", weapon: "blaster" })).toThrow("Такое имя уже за столом");
    expect(() => table.sit("b", { seat: 9, name: "Боб", weapon: "blaster" })).toThrow("Нет такого места");
    expect(() => table.sit("b", { seat: 1, name: "   ", weapon: "blaster" })).toThrow("Введите имя");
    // @ts-expect-error — unknown weapon from a tampered client
    expect(() => table.sit("b", { seat: 1, name: "Боб", weapon: "bazooka" })).toThrow("Выберите оружие");
  });

  it("plays a full hand, keeps every chip, then moves the button", () => {
    headsUp();
    expect(table.hand!.dealerSeat).toBe(0);
    checkDown();
    expect(table.hand!.isComplete).toBe(true);
    expect(chipsOnTable()).toBe(2000);
    expect(buildView(table, "a").status).toBe("handOver");

    vi.advanceTimersByTime(SETTINGS.nextHandDelayMs);
    expect(table.handNumber).toBe(2);
    expect(table.hand!.dealerSeat).toBe(3);
  });
});

describe("what each player sees", () => {
  it("never reveals other players' hole cards before showdown", () => {
    headsUp();
    const bobCards = table.hand!.players.find((p) => p.seat === 3)!.holeCards;
    const aliceView = buildView(table, "a");

    expect(aliceView.seats[0].player!.cards).toEqual(table.hand!.players[0].holeCards);
    expect(aliceView.seats[3].player!.cards).toEqual([null, null]);
    const raw = JSON.stringify(aliceView);
    for (const card of bobCards) expect(raw).not.toContain(`"${card}"`);

    const spectator = buildView(table, "someone-else");
    expect(spectator.heroSeat).toBeNull();
    expect(spectator.seats[0].player!.cards).toEqual([null, null]);
    expect(spectator.heroOptions).toBeNull();
  });

  it("reveals hands at showdown with labels, winnings and the winning cards", () => {
    headsUp();
    checkDown();
    const view = buildView(table, "a");
    expect(view.street).toBe("showdown");
    expect(view.seats[3].player!.cards).toHaveLength(2);
    expect(view.seats[3].player!.cards!.every((c) => c !== null)).toBe(true);
    expect(view.seats[3].player!.handLabel).toBeTruthy();
    expect(view.winningCards).toHaveLength(5);
    const won = [view.seats[0], view.seats[3]].reduce((s, seat) => s + (seat.player!.win?.amount ?? 0), 0);
    expect(won).toBe(40);
  });

  it("offers actions only to the player whose turn it is", () => {
    headsUp();
    expect(buildView(table, "a").heroOptions).toMatchObject({ callAmount: 10, canCheck: false, minRaiseTo: 40 });
    expect(buildView(table, "b").heroOptions).toBeNull();
  });

  it("shows the last action on the current street", () => {
    headsUp();
    table.act("a", { type: "raise", to: 60 });
    expect(buildView(table, "b").seats[0].player!.lastAction).toEqual({ type: "raise", amount: 60 });
  });
});

describe("actions and timers", () => {
  it("rejects actions out of turn, from spectators and garbage payloads", () => {
    headsUp();
    expect(() => table.act("b", { type: "check" })).toThrow("Сейчас не ваш ход");
    expect(() => table.act("x", { type: "check" })).toThrow("Вы не за столом");
    // @ts-expect-error — tampered client
    expect(() => table.act("a", { type: "steal" })).toThrow("Неизвестное действие");
    expect(() => table.act("a", { type: "raise", to: 25 })).toThrow("Ставка должна быть от 40 до 1000");
  });

  it("folds a player who runs out of time and sits them out", () => {
    headsUp();
    vi.advanceTimersByTime(SETTINGS.turnTimeMs);
    expect(table.hand!.isComplete).toBe(true);
    expect(table.seats[0]!.sittingOut).toBe(true);
    expect(table.log.some((e) => e.text === "Алиса не успевает походить")).toBe(true);

    vi.advanceTimersByTime(SETTINGS.nextHandDelayMs);
    expect(table.handNumber).toBe(1); // only one player ready
    expect(buildView(table, "b").status).toBe("waiting");

    table.setSittingOut("a", false);
    vi.advanceTimersByTime(SETTINGS.startDelayMs);
    expect(table.handNumber).toBe(2);
  });

  it("checks (not folds) on timeout when checking is free", () => {
    headsUp();
    table.act("a", { type: "call" });
    vi.advanceTimersByTime(SETTINGS.turnTimeMs); // big blind's option
    expect(table.hand!.street).toBe("flop");
    expect(table.seats[3]!.sittingOut).toBe(false);
  });

  it("standing up during your turn folds and frees the seat after the hand", () => {
    headsUp();
    table.standUp("a");
    expect(table.hand!.isComplete).toBe(true);
    expect(table.seats[0]).toBeNull();
    expect(table.seats[3]!.stack).toBe(1010);
  });

  it("a player who stands up out of turn is auto-played until the hand ends", () => {
    headsUp();
    table.standUp("b");
    expect(table.seats[3]!.leaving).toBe(true);
    table.act("a", { type: "call" }); // bob auto-checks his option
    while (table.isHandRunning) table.act("a", { type: "check" });
    expect(table.seats[3]).toBeNull();
    expect(chipsOnTable()).toBeLessThanOrEqual(2000);
  });

  it("a player offline for too long gives up the seat", () => {
    table.sit("a", { seat: 0, name: "Алиса", weapon: "blaster" });
    table.setConnected("a", false);
    vi.advanceTimersByTime(GRACE_MS - 1);
    expect(table.seats[0]).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(table.seats[0]).toBeNull();
  });

  it("with no grace limit an offline player keeps the seat forever", () => {
    table.dispose();
    table = new Table({ ...SETTINGS, disconnectGraceMs: null }, () => {});
    table.sit("a", { seat: 0, name: "Алиса", weapon: "blaster" });
    table.setConnected("a", false);
    vi.advanceTimersByTime(24 * 60 * 60_000);
    expect(table.seats[0]?.name).toBe("Алиса");
  });

  it("coming back in time keeps the seat", () => {
    table.sit("a", { seat: 0, name: "Алиса", weapon: "blaster" });
    table.setConnected("a", false);
    vi.advanceTimersByTime(GRACE_MS / 2);
    table.setConnected("a", true);
    vi.advanceTimersByTime(GRACE_MS);
    expect(table.seats[0]?.name).toBe("Алиса");
  });

  it("going offline mid-hand plays the hand out, then frees the seat", () => {
    table.dispose();
    // Grace shorter than a turn, so the hand is still running when it expires.
    table = new Table({ ...SETTINGS, disconnectGraceMs: 1_000 }, () => {});
    headsUp();
    table.setConnected("b", false);
    vi.advanceTimersByTime(1_000);
    expect(table.seats[3]!.leaving).toBe(true);
    while (table.isHandRunning) {
      const legal = getLegalActions(table.hand!)!;
      table.act("a", legal.canCheck ? { type: "check" } : { type: "call" });
    }
    expect(table.seats[3]).toBeNull();
  });

  it("disconnected players are sat out when the hand ends", () => {
    headsUp();
    table.setConnected("b", false);
    expect(buildView(table, "a").seats[3].player!.connected).toBe(false);
    checkDown();
    expect(table.seats[3]!.sittingOut).toBe(true);
  });
});

describe("rebuy and chat", () => {
  it("allows a rebuy only when out of chips", () => {
    headsUp();
    checkDown();
    expect(() => table.rebuy("a")).toThrow("Докупиться можно только когда фишки закончились");
    table.seats[0]!.stack = 0;
    table.seats[0]!.sittingOut = true;
    expect(buildView(table, "a").me).toEqual({ sittingOut: true, canRebuy: true });
    expect(() => table.setSittingOut("a", false)).toThrow("Сначала докупите фишки");
    table.rebuy("a");
    expect(table.seats[0]!.stack).toBe(SETTINGS.buyIn);
    expect(table.seats[0]!.sittingOut).toBe(false);
  });

  it("cleans chat messages and limits their rate", () => {
    table.sit("a", { seat: 0, name: "Алиса", weapon: "blaster" });
    table.chat("a", "  привет\u0007   всем  ");
    expect(table.log.at(-1)).toEqual({ kind: "chat", author: "Алиса", text: "привет всем" });
    expect(() => table.chat("a", "ещё")).toThrow("Не так быстро");
    vi.advanceTimersByTime(600);
    table.chat("a", "x".repeat(500));
    expect(table.log.at(-1)!.text).toHaveLength(200);
    expect(() => table.chat("spectator", "hi")).toThrow("Вы не за столом");
  });
});
