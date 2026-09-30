import type { Card } from "@poker/engine";
import { cardText } from "./format";
import type { LogEntry, PlayerView, SeatView, TableView } from "./table-view";

// A scripted hand for designing the table before the engine and server exist.
// Seats: 0 hero (CO), 1 dealer, 2 SB, 3 BB, 4 UTG, 5 MP. Blinds 10/20.

const PEOPLE = {
  hero: {
    id: "miha",
    name: "Сумасшедшекод Миха",
    weapon: "blaster",
    avatar: { bg: "#8a3b20", hat: "#2b1a10", scarf: "#b3261e", skin: "#e0b48c" },
  },
  s1: {
    id: "belka",
    name: "Електро Белка",
    weapon: "slingshot",
    avatar: { bg: "#35566b", hat: "#1a1a1a", scarf: "#e8e0cc", skin: "#e8c29c" },
  },
  s2: {
    id: "spesh",
    name: "Пластик Спеш",
    weapon: "toyGun",
    avatar: { bg: "#6b5634", hat: "#8a6a3e", scarf: "#2a5bb3", skin: "#d9a878" },
  },
  s3: {
    id: "vetal",
    name: "Подьемник Веталь",
    weapon: "nunchaku",
    avatar: { bg: "#6b3557", hat: "#6e4124", scarf: "#d98a2b", skin: "#f0c8a4" },
  },
  s4: {
    id: "chaba",
    name: "Видео Чаба",
    weapon: "blaster",
    avatar: { bg: "#356b47", hat: "#c9b27a", scarf: "#1a1a1a", skin: "#e6b890" },
  },
  s5: {
    id: "noname",
    name: "Ноунейм",
    weapon: "toyGun",
    avatar: { bg: "#5c3434", hat: "#3a2012", scarf: "#7a1f16", skin: "#c89468" },
  },
} satisfies Record<string, Pick<PlayerView, "id" | "name" | "weapon" | "avatar">>;

type Who = keyof typeof PEOPLE;

const name = (who: Who) => PEOPLE[who].name;

const player = (who: Who, fields: Partial<PlayerView> & { stack: number }): PlayerView => ({
  ...PEOPLE[who],
  bet: 0,
  status: "active",
  cards: [null, null],
  ...fields,
});

const seats = (...players: PlayerView[]): SeatView[] => players.map((p, index) => ({ index, player: p }));

const folded = (who: Who, stack: number) => player(who, { stack, status: "folded", cards: null });

const action = (who: Who, text: string): LogEntry => ({ kind: "action", text: `${name(who)}: ${text}` });
const street = (text: string): LogEntry => ({ kind: "street", text });
const system = (text: string): LogEntry => ({ kind: "system", text });
const chat = (who: Who, text: string): LogEntry => ({ kind: "chat", author: name(who), text });

const HERO_CARDS: Card[] = ["Ah", "Kh"];
const VILLAIN_CARDS: Card[] = ["Qs", "Qd"];
const BOARD: Card[] = ["Kd", "7s", "2h", "9c", "7d"];
const cards = (list: Card[]) => list.map(cardText).join(" ");

const base = {
  tableName: "Покер по Теремковски",
  smallBlind: 10,
  bigBlind: 20,
  handNumber: 1024,
  dealerSeat: 1,
  heroSeat: 0,
  turnTimeMs: 15_000,
};

export type DemoStep = { view: TableView; log: LogEntry[] };

export const DEMO_HAND: DemoStep[] = [
  {
    view: {
      ...base,
      street: "preflop",
      board: [],
      pots: [],
      activeSeat: 0,
      heroOptions: { callAmount: 60, canCheck: false, minRaiseTo: 100, maxRaiseTo: 2000 },
      seats: seats(
        player("hero", { stack: 2000, cards: HERO_CARDS }),
        player("s1", { stack: 1850 }),
        player("s2", { stack: 3110, bet: 10 }),
        player("s3", { stack: 940, bet: 20 }),
        player("s4", { stack: 2450, status: "folded", cards: null, lastAction: { type: "fold" } }),
        player("s5", { stack: 1480, bet: 60, lastAction: { type: "raise", amount: 60 } }),
      ),
    },
    log: [
      chat("s1", "Ну что, ковбои, раздаём?"),
      chat("s3", "Админ, покажи руки. Обе. И скрипт тоже."),
      system("Раздача #1024 · блайнды 10/20"),
      action("s2", "малый блайнд 10"),
      action("s3", "большой блайнд 20"),
      action("s4", "фолд"),
      action("s5", "рейз до 60"),
    ],
  },
  {
    view: {
      ...base,
      street: "flop",
      board: BOARD.slice(0, 3),
      pots: [390],
      activeSeat: 0,
      heroOptions: { callAmount: 0, canCheck: true, minRaiseTo: 20, maxRaiseTo: 1820 },
      seats: seats(
        player("hero", { stack: 1820, cards: HERO_CARDS }),
        folded("s1", 1850),
        folded("s2", 3110),
        folded("s3", 940),
        folded("s4", 2450),
        player("s5", { stack: 1360, lastAction: { type: "check" } }),
      ),
    },
    log: [
      action("hero", "рейз до 180"),
      action("s1", "фолд"),
      action("s2", "фолд"),
      action("s3", "фолд"),
      action("s5", "колл 120"),
      street(`Флоп: ${cards(BOARD.slice(0, 3))}`),
      action("s5", "чек"),
    ],
  },
  {
    view: {
      ...base,
      street: "turn",
      board: BOARD.slice(0, 4),
      pots: [890],
      activeSeat: 0,
      heroOptions: { callAmount: 400, canCheck: false, minRaiseTo: 800, maxRaiseTo: 1570 },
      seats: seats(
        player("hero", { stack: 1570, cards: HERO_CARDS }),
        folded("s1", 1850),
        folded("s2", 3110),
        folded("s3", 940),
        folded("s4", 2450),
        player("s5", { stack: 710, bet: 400, lastAction: { type: "bet", amount: 400 } }),
      ),
    },
    log: [
      action("hero", "ставка 250"),
      action("s5", "колл 250"),
      street(`Тёрн: ${cards(BOARD.slice(3, 4))}`),
      action("s5", "ставка 400"),
    ],
  },
  {
    view: {
      ...base,
      street: "river",
      board: BOARD,
      pots: [1690],
      activeSeat: 0,
      heroOptions: { callAmount: 710, canCheck: false, minRaiseTo: null, maxRaiseTo: null },
      seats: seats(
        player("hero", { stack: 1170, cards: HERO_CARDS }),
        folded("s1", 1850),
        folded("s2", 3110),
        folded("s3", 940),
        folded("s4", 2450),
        player("s5", { stack: 0, bet: 710, status: "allin", lastAction: { type: "allin", amount: 710 } }),
      ),
    },
    log: [action("hero", "колл 400"), street(`Ривер: ${cards(BOARD.slice(4))}`), action("s5", "ва-банк 710")],
  },
  {
    view: {
      ...base,
      street: "showdown",
      board: BOARD,
      pots: [],
      activeSeat: null,
      heroOptions: null,
      winningCards: ["Ah", "Kh", "Kd", "7s", "7d"],
      seats: seats(
        player("hero", {
          stack: 3570,
          cards: HERO_CARDS,
          handLabel: "Две пары: короли и семёрки",
          win: { amount: 3110 },
        }),
        folded("s1", 1850),
        folded("s2", 3110),
        folded("s3", 940),
        folded("s4", 2450),
        player("s5", { stack: 0, cards: VILLAIN_CARDS, handLabel: "Две пары: дамы и семёрки" }),
      ),
    },
    log: [
      action("hero", "колл 710"),
      street("Вскрытие"),
      action("s5", `показывает ${cards(VILLAIN_CARDS)} — две пары, дамы и семёрки`),
      action("hero", `показывает ${cards(HERO_CARDS)} — две пары, короли и семёрки`),
      system(`${name("hero")} выигрывает банк 3 110`),
      chat("s5", "Опять админ выиграл. Подозрительно..."),
      chat("hero", "Никаких скриптов, чистое везение!"),
    ],
  },
];
