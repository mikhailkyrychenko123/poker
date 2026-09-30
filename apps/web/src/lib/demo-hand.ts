import type { Card } from "@poker/engine";
import { cardText } from "./format";
import type { LogEntry, PlayerView, SeatView, TableView } from "./table-view";

// A scripted hand for designing the table before the engine and server exist.
// Seats: 0 hero (CO), 1 dealer, 2 SB, 3 BB, 4 UTG, 5 MP. Blinds 10/20.

const PEOPLE = {
  hero: { id: "hero", name: "Михаил", avatar: { bg: "#8a3b20", hat: "#2b1a10", scarf: "#b3261e", skin: "#e0b48c" } },
  doc: { id: "doc", name: "Док Холлидей", avatar: { bg: "#35566b", hat: "#1a1a1a", scarf: "#e8e0cc", skin: "#e8c29c" } },
  bill: { id: "bill", name: "Дикий Билл", avatar: { bg: "#6b5634", hat: "#8a6a3e", scarf: "#2a5bb3", skin: "#d9a878" } },
  jane: { id: "jane", name: "Каламити Джейн", avatar: { bg: "#6b3557", hat: "#6e4124", scarf: "#d98a2b", skin: "#f0c8a4" } },
  kid: { id: "kid", name: "Билли Кид", avatar: { bg: "#356b47", hat: "#c9b27a", scarf: "#1a1a1a", skin: "#e6b890" } },
  jesse: { id: "jesse", name: "Джесси Джеймс", avatar: { bg: "#5c3434", hat: "#3a2012", scarf: "#7a1f16", skin: "#c89468" } },
};

type Who = keyof typeof PEOPLE;

const player = (who: Who, fields: Partial<PlayerView> & { stack: number }): PlayerView => ({
  ...PEOPLE[who],
  bet: 0,
  status: "active",
  cards: [null, null],
  ...fields,
});

const seats = (...players: PlayerView[]): SeatView[] => players.map((p, index) => ({ index, player: p }));

const folded = (who: Who, stack: number) => player(who, { stack, status: "folded", cards: null });

const action = (text: string): LogEntry => ({ kind: "action", text });
const street = (text: string): LogEntry => ({ kind: "street", text });
const system = (text: string): LogEntry => ({ kind: "system", text });
const chat = (author: string, text: string): LogEntry => ({ kind: "chat", author, text });

const HERO_CARDS: Card[] = ["Ah", "Kh"];
const BOARD: Card[] = ["Kd", "7s", "2h", "9c", "7d"];
const cards = (list: Card[]) => list.map(cardText).join(" ");

const base = {
  tableName: "Салун «Пыльное ущелье»",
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
        player("doc", { stack: 1850 }),
        player("bill", { stack: 3110, bet: 10 }),
        player("jane", { stack: 940, bet: 20 }),
        player("kid", { stack: 2450, status: "folded", cards: null, lastAction: { type: "fold" } }),
        player("jesse", { stack: 1480, bet: 60, lastAction: { type: "raise", amount: 60 } }),
      ),
    },
    log: [
      chat("Док Холлидей", "Ну что, джентльмены, раздаём?"),
      chat("Каламити Джейн", "Только без тузов в рукаве."),
      system("Раздача #1024 · блайнды 10/20"),
      action("Дикий Билл ставит малый блайнд 10"),
      action("Каламити Джейн ставит большой блайнд 20"),
      action("Билли Кид: фолд"),
      action("Джесси Джеймс: рейз до 60"),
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
        folded("doc", 1850),
        folded("bill", 3110),
        folded("jane", 940),
        folded("kid", 2450),
        player("jesse", { stack: 1360, lastAction: { type: "check" } }),
      ),
    },
    log: [
      action("Михаил: рейз до 180"),
      action("Док Холлидей: фолд"),
      action("Дикий Билл: фолд"),
      action("Каламити Джейн: фолд"),
      action("Джесси Джеймс: колл 120"),
      street(`Флоп: ${cards(BOARD.slice(0, 3))}`),
      action("Джесси Джеймс: чек"),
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
        folded("doc", 1850),
        folded("bill", 3110),
        folded("jane", 940),
        folded("kid", 2450),
        player("jesse", { stack: 710, bet: 400, lastAction: { type: "bet", amount: 400 } }),
      ),
    },
    log: [
      action("Михаил: ставка 250"),
      action("Джесси Джеймс: колл 250"),
      street(`Тёрн: ${cards(BOARD.slice(3, 4))}`),
      action("Джесси Джеймс: ставка 400"),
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
        folded("doc", 1850),
        folded("bill", 3110),
        folded("jane", 940),
        folded("kid", 2450),
        player("jesse", { stack: 0, bet: 710, status: "allin", lastAction: { type: "allin", amount: 710 } }),
      ),
    },
    log: [
      action("Михаил: колл 400"),
      street(`Ривер: ${cards(BOARD.slice(4))}`),
      action("Джесси Джеймс: ва-банк 710"),
    ],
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
        folded("doc", 1850),
        folded("bill", 3110),
        folded("jane", 940),
        folded("kid", 2450),
        player("jesse", { stack: 0, cards: ["Qs", "Qd"], handLabel: "Две пары: дамы и семёрки" }),
      ),
    },
    log: [
      action("Михаил: колл 710"),
      street("Вскрытие"),
      action(`Джесси Джеймс показывает ${cards(["Qs", "Qd"])} — две пары, дамы и семёрки`),
      action(`Михаил показывает ${cards(HERO_CARDS)} — две пары, короли и семёрки`),
      system("Михаил выигрывает банк 3 110"),
      chat("Джесси Джеймс", "Чёртов король..."),
    ],
  },
];
