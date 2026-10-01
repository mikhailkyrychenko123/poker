import type { Card, HandEvent, PlayerAction } from "@poker/engine";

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
  /** Chips the admin added during the current hand; credited when it ends. */
  pendingChips?: number;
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
  /** Whether a "big game" is running; players can only sit during one. */
  gameActive: boolean;
  /** The logged-in viewer. */
  viewer: {
    userId: string;
    name: string;
    isAdmin: boolean;
    /** Part of the current big game (the admin added them). */
    inGame: boolean;
    /** Chips in the current big game, outside a running hand. */
    chips: number | null;
    weapon: Weapon;
  };
  /** Controls for a seated viewer. */
  me: { sittingOut: boolean } | null;
  /** Results of the last finished big game, shown while no game is running. */
  lastResults: GameResult[] | null;
};

export type GameResult = { name: string; startingChips: number; addedChips: number; finalChips: number };

export type Ack = { ok: true } | { ok: false; error: string };

export type SitRequest = { seat: number; weapon: Weapon };

// ---------- accounts (HTTP API on the game server) ----------

export type User = { id: string; name: string; isAdmin: boolean };

export const MIN_PASSWORD_LENGTH = 6;

export type AuthResponse = { token: string; user: User };

/** GET /api/status */
export type ServerStatus = { needsSetup: boolean };

// ---------- admin ----------

export type TableSettingsInput = {
  smallBlind: number;
  bigBlind: number;
  ante: number;
  /** Seconds per turn. */
  turnTimeSec: number;
};

export type AdminState = {
  /** Address friends use from the internet (e.g. https://1.2.3.4); invite links are built on it. */
  publicUrl: string | null;
  settings: TableSettingsInput;
  game: {
    startedAt: number;
    players: {
      userId: string;
      name: string;
      startingChips: number;
      addedChips: number;
      /** Chips outside the running hand (a running hand is refunded on reset). */
      chips: number;
      /** What the player has in front of them right now (their stack in the running hand, if any; pending not included). */
      liveChips: number;
      /** Added by the admin during the running hand; credited when it ends. */
      pendingChips: number;
      seat: number | null;
      connected: boolean;
      inHand: boolean;
    }[];
  } | null;
  lastResults: GameResult[] | null;
  hand: { running: boolean; number: number; dealerSeat: number | null; nextDealerSeat: number | null };
  seats: { seat: number; userId: string; name: string }[];
  users: { id: string; name: string; isAdmin: boolean; createdAt: number }[];
  invites: { code: string; createdAt: number }[];
};

export type AdminCommands = {
  "admin:settings": (settings: TableSettingsInput, ack: (result: Ack) => void) => void;
  "admin:startGame": (players: { userId: string; chips: number }[], ack: (result: Ack) => void) => void;
  "admin:endGame": (ack: (result: Ack) => void) => void;
  "admin:addPlayer": (player: { userId: string; chips: number }, ack: (result: Ack) => void) => void;
  "admin:setChips": (player: { userId: string; chips: number }, ack: (result: Ack) => void) => void;
  /** Adds chips to a player; during a hand they are credited as soon as it ends. */
  "admin:addChips": (player: { userId: string; amount: number }, ack: (result: Ack) => void) => void;
  /** Aborts the running hand, refunds every bet and deals the next hand with this dealer (null = next in turn). */
  "admin:resetHand": (dealerSeat: number | null, ack: (result: Ack) => void) => void;
  "admin:kick": (userId: string, ack: (result: Ack) => void) => void;
  "admin:createInvite": (ack: (result: Ack) => void) => void;
  "admin:deleteInvite": (code: string, ack: (result: Ack) => void) => void;
  "admin:setPassword": (request: { userId: string; password: string }, ack: (result: Ack) => void) => void;
};

export interface ServerToClientEvents {
  state: (view: TableView) => void;
  admin: (state: AdminState) => void;
}

export interface ClientToServerEvents extends AdminCommands {
  sit: (request: SitRequest, ack: (result: Ack) => void) => void;
  standUp: (ack: (result: Ack) => void) => void;
  sitOut: (value: boolean, ack: (result: Ack) => void) => void;
  action: (action: PlayerAction, ack: (result: Ack) => void) => void;
  chat: (text: string, ack: (result: Ack) => void) => void;
}

// ---------- statistics & hand history (HTTP API, any logged-in user) ----------

export type GameInfo = { id: number; startedAt: number; endedAt: number | null; hands: number };

export type PlayerStats = {
  userId: string;
  name: string;
  /** Hands dealt in (aborted hands don't count). */
  hands: number;
  /** Hands where the player won chips. */
  won: number;
  /** Chips won minus chips put in. */
  net: number;
  /** Share of hands with a voluntary call or raise before the flop (0–1). */
  vpip: number;
  /** Share of hands with a raise before the flop (0–1). */
  pfr: number;
  showdowns: number;
  showdownsWon: number;
  biggestPot: number;
  bestHand: string | null;
};

/** GET /api/stats?game=<id|all> */
export type StatsResponse = {
  games: GameInfo[];
  /** The game the numbers are for; null = all games. */
  gameId: number | null;
  totals: {
    hands: number;
    biggestPot: { amount: number; handId: number; number: number; winners: string[] } | null;
  };
  /** Sorted by net, best first. */
  players: PlayerStats[];
  /** Running net per player after each hand of one game (null before they joined). */
  chart: { handNumbers: number[]; series: { userId: string; name: string; net: (number | null)[] }[] } | null;
};

export type HandSummary = {
  id: number;
  gameId: number;
  number: number;
  startedAt: number;
  aborted: boolean;
  pot: number;
  winners: { name: string; amount: number }[];
  /** Winning hand at showdown, if there was one. */
  label: string | null;
  players: number;
};

/** GET /api/hands?game=<id|all>&before=<handId> */
export type HandsResponse = { hands: HandSummary[]; hasMore: boolean };

/** GET /api/hands/<id>: everything needed to replay a hand, with hidden cards removed. */
export type HandDetail = {
  id: number;
  gameId: number;
  number: number;
  startedAt: number;
  aborted: boolean;
  seatCount: number;
  config: { smallBlind: number; bigBlind: number; ante: number };
  dealerSeat: number;
  /** The viewer's seat in this hand, if they played it. */
  viewerSeat: number | null;
  players: {
    seat: number;
    userId: string;
    name: string;
    avatar: AvatarLook;
    weapon: Weapon;
    startStack: number;
    /** null = the viewer may not see them (folded or never shown). */
    holeCards: Card[] | null;
  }[];
  /** Engine events in order, without private hole-card events. */
  events: HandEvent[];
};
