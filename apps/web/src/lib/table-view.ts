import type { Card } from "@poker/engine";

// What a single client sees of the table. In stage 3 the server will send
// exactly this shape (with other players' hole cards hidden until showdown).

export type Street = "preflop" | "flop" | "turn" | "river" | "showdown";

export type ActionType = "fold" | "check" | "call" | "bet" | "raise" | "allin";

export type AvatarLook = { bg: string; hat: string; scarf: string; skin: string };

export type Weapon = "toyGun" | "blaster" | "slingshot" | "nunchaku";

export type PlayerView = {
  id: string;
  name: string;
  avatar: AvatarLook;
  /** Decoration next to the player's whiskey. */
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
};

export type SeatView = { index: number; player: PlayerView | null };

/** Available only when it's the hero's turn. Raise amounts are "raise to" totals for the street. */
export type HeroOptions = {
  callAmount: number;
  canCheck: boolean;
  minRaiseTo: number | null;
  maxRaiseTo: number | null;
};

export type TableView = {
  tableName: string;
  smallBlind: number;
  bigBlind: number;
  handNumber: number;
  street: Street;
  board: Card[];
  /** Collected pots: main first, then side pots. */
  pots: number[];
  seats: SeatView[];
  dealerSeat: number;
  heroSeat: number;
  activeSeat: number | null;
  turnTimeMs: number;
  heroOptions: HeroOptions | null;
  winningCards?: Card[];
};

export type LogEntry = {
  kind: "street" | "action" | "system" | "chat";
  text: string;
  author?: string;
};
