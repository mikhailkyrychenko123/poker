import type { Card, PlayerAction } from "@poker/engine";

// Everything the game server and the browser say to each other.

export const GAME_SERVER_PORT = 3001;

export type Street = "preflop" | "flop" | "turn" | "river" | "showdown";

export type ActionType = "fold" | "check" | "call" | "bet" | "raise" | "allin";

export type AvatarLook = { bg: string; hat: string; scarf: string; skin: string };

export const WEAPONS = ["toyGun", "blaster", "slingshot", "nunchaku"] as const;
export type Weapon = (typeof WEAPONS)[number];

export const WEAPON_NAMES: Record<Weapon, string> = {
  toyGun: "Детский пистолет",
  blaster: "Бластер",
  slingshot: "Рогатка",
  nunchaku: "Нунчаки",
};

export const MAX_NAME_LENGTH = 20;
export const MAX_CHAT_LENGTH = 200;

export type PlayerView = {
  id: string;
  name: string;
  avatar: AvatarLook;
  weapon: Weapon;
  stack: number;
  /** Chips put in on the current street. */
  bet: number;
  status: "active" | "folded" | "allin" | "sittingOut";
  /** null = no cards in hand; a null entry = face-down card. */
  cards: (Card | null)[] | null;
  /** Last action on the current street. */
  lastAction?: { type: ActionType; amount?: number };
  handLabel?: string;
  win?: { amount: number };
  connected: boolean;
};

export type SeatView = { index: number; player: PlayerView | null };

/** Available only when it's the viewer's turn. Raise amounts are "raise to" totals for the street. */
export type HeroOptions = {
  callAmount: number;
  canCheck: boolean;
  minRaiseTo: number | null;
  maxRaiseTo: number | null;
};

export type LogEntry = {
  kind: "street" | "action" | "system" | "chat";
  text: string;
  author?: string;
};

export type TableView = {
  tableName: string;
  smallBlind: number;
  bigBlind: number;
  ante: number;
  buyIn: number;
  handNumber: number;
  /** waiting: not enough players; playing: a hand is running; handOver: results shown, next hand soon. */
  status: "waiting" | "playing" | "handOver";
  street: Street;
  board: Card[];
  /** Chips collected in the middle from previous streets. */
  pots: number[];
  seats: SeatView[];
  dealerSeat: number | null;
  /** The viewer's seat; null for spectators. */
  heroSeat: number | null;
  activeSeat: number | null;
  /** Changes whenever a new turn starts. */
  turnId: string;
  turnTimeMs: number;
  turnElapsedMs: number;
  heroOptions: HeroOptions | null;
  winningCards?: Card[];
  log: LogEntry[];
  /** Controls for a seated viewer. */
  me: { sittingOut: boolean; canRebuy: boolean } | null;
};

export type Ack = { ok: true } | { ok: false; error: string };

export type SitRequest = { seat: number; name: string; weapon: Weapon };

export interface ServerToClientEvents {
  session: (session: { token: string; playerId: string }) => void;
  state: (view: TableView) => void;
}

export interface ClientToServerEvents {
  sit: (request: SitRequest, ack: (result: Ack) => void) => void;
  standUp: (ack: (result: Ack) => void) => void;
  sitOut: (value: boolean, ack: (result: Ack) => void) => void;
  rebuy: (ack: (result: Ack) => void) => void;
  action: (action: PlayerAction, ack: (result: Ack) => void) => void;
  chat: (text: string, ack: (result: Ack) => void) => void;
}
