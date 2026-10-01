import { getLegalActions } from "@poker/engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Db } from "../src/db";
import { Table, type TableSettings } from "../src/table";
import { buildView } from "../src/view";

const GRACE_MS = 60_000;

const SETTINGS: TableSettings = {
  name: "Тестовый стол",
  seats: 6,
  smallBlind: 10,
  bigBlind: 20,
  ante: 0,
  turnTimeMs: 10_000,
  startDelayMs: 1_000,
  nextHandDelayMs: 2_000,
  disconnectGraceMs: GRACE_MS,
};

let db: Db;
let table: Table;
let alice: string;
let bob: string;
let carol: string;

beforeEach(() => {
  vi.useFakeTimers();
  db = new Db(":memory:");
  alice = db.createUser("Алиса", "x", true, 0).id;
  bob = db.createUser("Боб", "x", false, 1).id;
  carol = db.createUser("Кэрол", "x", false, 2).id;
  table = newTable();
});

afterEach(() => {
  table.dispose();
  db.close();
  vi.useRealTimers();
});

function newTable(overrides: Partial<TableSettings> = {}) {
  return new Table({ ...SETTINGS, ...overrides }, db, () => {});
}

function startGame(chips = 1000) {
  table.startGame([
    { userId: alice, chips },
    { userId: bob, chips },
  ]);
}

/** Alice in seat 0, Bob in seat 3, first hand dealt (Alice is the dealer). */
function headsUp() {
  startGame();
  table.sit(alice, { seat: 0, weapon: "blaster" });
  table.sit(bob, { seat: 3, weapon: "toyGun" });
  vi.advanceTimersByTime(SETTINGS.startDelayMs);
}

const view = (userId: string) => buildView(table, db.user(userId)!, db.lastResults());
const chipsOf = (userId: string) => table.member(userId)!.chips;
const savedChips = (userId: string) => db.members(table.game!.id).find((m) => m.userId === userId)!.chips;

/** Checks or calls until the hand ends. */
function checkDown() {
  while (table.isHandRunning) {
    const legal = getLegalActions(table.hand!)!;
    table.act(table.seats[legal.seat]!.userId, legal.canCheck ? { type: "check" } : { type: "call" });
  }
}

describe("big game and seating", () => {
  it("nobody can sit before the admin starts a big game", () => {
    expect(() => table.sit(alice, { seat: 0, weapon: "blaster" })).toThrow("Большая игра ещё не начата");
    expect(view(alice).gameActive).toBe(false);
  });

  it("only players added to the game can sit, with the chips the admin gave them", () => {
    table.startGame([{ userId: alice, chips: 5000 }]);
    expect(() => table.sit(bob, { seat: 1, weapon: "toyGun" })).toThrow("Вас нет в этой игре");
    table.sit(alice, { seat: 0, weapon: "nunchaku" });
    const v = view(alice);
    expect(v.seats[0].player).toMatchObject({ name: "Алиса", stack: 5000, weapon: "nunchaku" });
    expect(v.viewer).toMatchObject({ inGame: true, chips: 5000, isAdmin: true });
    expect(db.user(alice)!.weapon).toBe("nunchaku");
  });

  it("starts a hand once two players sit and the delay passes", () => {
    startGame();
    table.sit(alice, { seat: 0, weapon: "blaster" });
    vi.advanceTimersByTime(60_000);
    expect(table.hand).toBeNull();
    table.sit(bob, { seat: 3, weapon: "toyGun" });
    vi.advanceTimersByTime(SETTINGS.startDelayMs);
    expect(table.isHandRunning).toBe(true);
  });

  it("rejects bad seating requests", () => {
    startGame();
    table.sit(alice, { seat: 0, weapon: "blaster" });
    expect(() => table.sit(bob, { seat: 0, weapon: "blaster" })).toThrow("Место занято");
    expect(() => table.sit(alice, { seat: 1, weapon: "blaster" })).toThrow("Вы уже за столом");
    expect(() => table.sit(bob, { seat: 9, weapon: "blaster" })).toThrow("Нет такого места");
    // @ts-expect-error — tampered client
    expect(() => table.sit(bob, { seat: 1, weapon: "bazooka" })).toThrow("Выберите оружие");
  });

  it("validates the start of a big game", () => {
    expect(() => table.startGame([])).toThrow("Выберите хотя бы одного игрока");
    expect(() => table.startGame([{ userId: "999", chips: 10 }])).toThrow("Нет такого игрока");
    expect(() => table.startGame([{ userId: alice, chips: -5 }])).toThrow("Фишки");
    expect(() => table.startGame([{ userId: alice, chips: 1 }, { userId: alice, chips: 1 }])).toThrow("дважды");
    startGame();
    expect(() => startGame()).toThrow("уже идёт");
  });

  it("plays a hand, keeps every chip, saves chips to the database and moves the button", () => {
    headsUp();
    expect(table.hand!.dealerSeat).toBe(0);
    checkDown();
    expect(chipsOf(alice) + chipsOf(bob)).toBe(2000);
    expect(savedChips(alice)).toBe(chipsOf(alice));
    expect(db.countHands(table.game!.id)).toBe(1);
    vi.advanceTimersByTime(SETTINGS.nextHandDelayMs);
    expect(table.handNumber).toBe(2);
    expect(table.hand!.dealerSeat).toBe(3);
  });
});

describe("what each player sees", () => {
  it("never reveals other players' hole cards before showdown", () => {
    headsUp();
    const bobCards = table.hand!.players.find((p) => p.seat === 3)!.holeCards;
    const v = view(alice);
    expect(v.seats[0].player!.cards).toEqual(table.hand!.players[0].holeCards);
    expect(v.seats[3].player!.cards).toEqual([null, null]);
    for (const card of bobCards) expect(JSON.stringify(v)).not.toContain(`"${card}"`);

    const spectator = view(carol);
    expect(spectator.heroSeat).toBeNull();
    expect(spectator.viewer.inGame).toBe(false);
    expect(spectator.seats[0].player!.cards).toEqual([null, null]);
  });

  it("reveals hands at showdown with labels, winnings and the winning cards", () => {
    headsUp();
    checkDown();
    const v = view(alice);
    expect(v.street).toBe("showdown");
    expect(v.seats[3].player!.cards!.every((c) => c !== null)).toBe(true);
    expect(v.seats[3].player!.handLabel).toBeTruthy();
    expect(v.winningCards).toHaveLength(5);
  });

  it("offers actions only to the player whose turn it is", () => {
    headsUp();
    expect(view(alice).heroOptions).toMatchObject({ callAmount: 10, canCheck: false, minRaiseTo: 40 });
    expect(view(bob).heroOptions).toBeNull();
  });
});

describe("actions and timers", () => {
  it("rejects actions out of turn, from spectators and garbage payloads", () => {
    headsUp();
    expect(() => table.act(bob, { type: "check" })).toThrow("Сейчас не ваш ход");
    expect(() => table.act(carol, { type: "check" })).toThrow("Вы не за столом");
    // @ts-expect-error — tampered client
    expect(() => table.act(alice, { type: "steal" })).toThrow("Неизвестное действие");
    expect(() => table.act(alice, { type: "raise", to: 25 })).toThrow("Ставка должна быть от 40 до 1000");
  });

  it("folds a player who runs out of time and sits them out", () => {
    headsUp();
    vi.advanceTimersByTime(SETTINGS.turnTimeMs);
    expect(table.hand!.isComplete).toBe(true);
    expect(table.seats[0]!.sittingOut).toBe(true);
    vi.advanceTimersByTime(SETTINGS.nextHandDelayMs);
    expect(table.handNumber).toBe(1);
    table.setSittingOut(alice, false);
    vi.advanceTimersByTime(SETTINGS.startDelayMs);
    expect(table.handNumber).toBe(2);
  });

  it("standing up during your turn folds and frees the seat after the hand", () => {
    headsUp();
    table.standUp(alice);
    expect(table.hand!.isComplete).toBe(true);
    expect(table.seats[0]).toBeNull();
    expect(chipsOf(bob)).toBe(1010);
    expect(table.member(alice)!.seat).toBeNull();
    expect(chipsOf(alice)).toBe(990); // chips stay in the game after standing up
  });

  it("a player offline for too long gives up the seat; unlimited grace keeps it", () => {
    startGame();
    table.sit(alice, { seat: 0, weapon: "blaster" });
    table.setConnected(alice, false);
    vi.advanceTimersByTime(GRACE_MS);
    expect(table.seats[0]).toBeNull();

    table.dispose();
    table = newTable({ disconnectGraceMs: null });
    table.sit(alice, { seat: 0, weapon: "blaster" });
    table.setConnected(alice, false);
    vi.advanceTimersByTime(24 * 60 * 60_000);
    expect(table.seats[0]).not.toBeNull();
  });

  it("players who went offline are dealt in again as soon as they reconnect", () => {
    headsUp();
    table.setConnected(bob, false);
    checkDown();
    expect(table.seats[3]).toMatchObject({ sittingOut: true, awayReason: "offline" });
    table.setConnected(bob, true);
    expect(table.seats[3]!.sittingOut).toBe(false);
    vi.advanceTimersByTime(SETTINGS.nextHandDelayMs);
    expect(table.handNumber).toBe(2);
  });

  it("cleans chat messages and limits their rate", () => {
    startGame();
    table.sit(alice, { seat: 0, weapon: "blaster" });
    table.chat(alice, "  привет\u0007   всем  ");
    expect(table.log.at(-1)).toEqual({ kind: "chat", author: "Алиса", text: "привет всем" });
    expect(() => table.chat(alice, "ещё")).toThrow("Не так быстро");
    expect(() => table.chat(carol, "hi")).toThrow("Вы не за столом");
  });
});

describe("admin: reset, dealer, chips, end of game", () => {
  it("resetting mid-hand returns every bet, keeps seats and deals again with the chosen dealer", () => {
    headsUp();
    table.act(alice, { type: "raise", to: 300 });
    table.act(bob, { type: "call" });
    expect(table.hand!.street).toBe("flop");

    table.resetHand(3);
    expect(table.hand).toBeNull();
    expect(chipsOf(alice)).toBe(1000);
    expect(chipsOf(bob)).toBe(1000);
    expect(table.seats[0]?.userId).toBe(alice);
    expect(table.seats[3]?.userId).toBe(bob);
    expect(db.countHands(table.game!.id)).toBe(1); // the aborted hand is kept in history

    vi.advanceTimersByTime(SETTINGS.startDelayMs);
    expect(table.hand!.dealerSeat).toBe(3);
    expect(table.handNumber).toBe(2);
  });

  it("reset only accepts an occupied seat as dealer", () => {
    headsUp();
    expect(() => table.resetHand(2)).toThrow("Дилером может быть только занятое место");
  });

  it("chips can be changed between hands, not during one", () => {
    headsUp();
    expect(() => table.setChips(alice, 5000)).toThrow("в раздаче");
    checkDown();
    const before = chipsOf(alice);
    table.setChips(alice, 5000);
    expect(table.member(alice)).toMatchObject({ chips: 5000, addedChips: 5000 - before });
    expect(savedChips(alice)).toBe(5000);
  });

  it("a player who ran out of chips comes back once the admin gives more", () => {
    headsUp();
    table.act(alice, { type: "allin" });
    table.act(bob, { type: "call" });
    const loser = chipsOf(alice) === 0 ? alice : bob;
    const seat = table.seatOf(loser)!;
    if (chipsOf(alice) !== 0 && chipsOf(bob) !== 0) return; // split pot: nothing to test
    expect(table.seats[seat]).toMatchObject({ sittingOut: true, awayReason: "broke" });
    table.setChips(loser, 500);
    expect(table.seats[seat]!.sittingOut).toBe(false);
  });

  it("adding chips between hands shows up at once, for everyone", () => {
    headsUp();
    checkDown();
    const before = chipsOf(alice);
    table.addChips(alice, 500);
    expect(chipsOf(alice)).toBe(before + 500);
    expect(table.member(alice)!.addedChips).toBe(500);
    expect(savedChips(alice)).toBe(before + 500);
    expect(view(bob).seats[0].player!.stack).toBe(before + 500);
  });

  it("chips added mid-hand are credited when the hand ends, not before", () => {
    headsUp();
    table.addChips(bob, 700);
    const v = view(alice);
    expect(v.seats[3].player!.pendingChips).toBe(700);
    expect(v.seats[3].player!.stack).toBe(980); // still the in-hand stack: table stakes
    expect(table.hand!.players.find((p) => p.seat === 3)!.stack).toBe(980);

    checkDown();
    const handResult = table.hand!.players.find((p) => p.seat === 3)!.stack;
    expect(chipsOf(bob)).toBe(handResult + 700);
    expect(savedChips(bob)).toBe(handResult + 700);
    expect(view(alice).seats[3].player!.pendingChips).toBeUndefined();
    expect(chipsOf(alice) + chipsOf(bob)).toBe(2000 + 700);
  });

  it("a mid-hand top-up survives a reset and a server restart", () => {
    headsUp();
    table.act(alice, { type: "raise", to: 300 });
    table.addChips(alice, 400);
    table.resetHand(null);
    expect(chipsOf(alice)).toBe(1400); // refunded hand + top-up

    vi.advanceTimersByTime(SETTINGS.startDelayMs);
    table.addChips(bob, 250);
    table.dispose();
    table = newTable(); // restart mid-hand
    expect(chipsOf(bob)).toBe(1250);
  });

  it("validates top-ups and brings a broke player back", () => {
    headsUp();
    expect(() => table.addChips(alice, 0)).toThrow("больше 0");
    expect(() => table.addChips(alice, 2.5)).toThrow("больше 0");
    expect(() => table.addChips(carol, 100)).toThrow("Игрок не в игре");
    checkDown();
    table.setChips(alice, 0);
    expect(table.seats[0]).toMatchObject({ sittingOut: true, awayReason: "broke" });
    table.addChips(alice, 300);
    expect(table.seats[0]!.sittingOut).toBe(false);
  });

  it("ending the game refunds the running hand, clears the table and keeps the results", () => {
    headsUp();
    table.act(alice, { type: "raise", to: 500 });
    table.endGame();
    expect(table.game).toBeNull();
    expect(table.seats.every((s) => s === null)).toBe(true);
    const results = db.lastResults()!;
    expect(results.map((r) => r.finalChips)).toEqual([1000, 1000]);
    expect(view(alice).lastResults).toHaveLength(2);
    expect(() => table.sit(alice, { seat: 0, weapon: "blaster" })).toThrow("Большая игра ещё не начата");
  });

  it("adds a player to a running game", () => {
    startGame();
    table.addPlayer(carol, 700);
    expect(table.member(carol)!.chips).toBe(700);
    expect(() => table.addPlayer(carol, 700)).toThrow("уже в игре");
  });

  it("validates and applies new blinds from the next hand", () => {
    headsUp();
    expect(() => table.updateSettings({ smallBlind: 50, bigBlind: 20, ante: 0, turnTimeSec: 60 })).toThrow("Блайнды");
    table.updateSettings({ smallBlind: 25, bigBlind: 50, ante: 5, turnTimeSec: 60 });
    expect(table.hand!.config.bigBlind).toBe(20);
    checkDown();
    vi.advanceTimersByTime(SETTINGS.nextHandDelayMs);
    expect(table.hand!.config).toEqual({ smallBlind: 25, bigBlind: 50, ante: 5 });
    expect(db.tableSettings()).toEqual({ smallBlind: 25, bigBlind: 50, ante: 5, turnTimeSec: 60 });
  });
});

describe("surviving a server restart", () => {
  it("restores the game, chips, seats and settings; a hand cut short is refunded", () => {
    headsUp();
    checkDown();
    const afterFirst = { a: chipsOf(alice), b: chipsOf(bob) };
    table.updateSettings({ smallBlind: 5, bigBlind: 10, ante: 0, turnTimeSec: 600 });
    vi.advanceTimersByTime(SETTINGS.nextHandDelayMs);
    table.act(table.seats[table.hand!.toAct!]!.userId, { type: "raise", to: 200 }); // bets in the air

    // "Restart": a brand-new Table on the same database.
    table.dispose();
    table = newTable();
    expect(table.game).not.toBeNull();
    expect(chipsOf(alice)).toBe(afterFirst.a);
    expect(chipsOf(bob)).toBe(afterFirst.b);
    expect(table.seats[0]).toMatchObject({ userId: alice, sittingOut: true, awayReason: "offline" });
    expect(table.settings.turnTimeMs).toBe(600_000);
    expect(table.handNumber).toBe(2);

    table.setConnected(alice, true);
    table.setConnected(bob, true);
    vi.advanceTimersByTime(SETTINGS.startDelayMs);
    expect(table.handNumber).toBe(3);
  });
});
