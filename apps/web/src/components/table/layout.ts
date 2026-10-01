import type { CardSize } from "./PlayingCard";

export type Point = { x: number; y: number };

export type SeatLayout = {
  seat: Point;
  bet: Point;
  dealer: Point;
  /** Whiskey glass + cigar + weapon, anchored at the bottom of the glass. */
  props: Point;
  propsMirrored: boolean;
  /** Which side of the avatar opponents' cards go (towards the table centre). */
  cardsSide: "left" | "right";
};

/**
 * Everything positional about the table. All coordinates live on a fixed
 * design canvas that <Stage> scales to the screen.
 */
export type TableLayout = {
  stage: { width: number; height: number };
  table: { cx: number; cy: number; feltRx: number; feltRy: number; railRx: number; railRy: number; studs: number };
  pot: Point;
  board: Point;
  boardCard: CardSize;
  /** Smaller seats, props and texts for the phone layout. */
  compact: boolean;
  logo: { y: number; size: number; subSize: number; spacing: number };
  /** Position 0 is always the hero at the bottom, the rest go clockwise (the direction of play). */
  seats: SeatLayout[];
};

/** Point on the middle of the wooden rail; 0° = right, 90° = bottom. */
function railPoint(t: TableLayout["table"], deg: number): Point {
  const r = (deg * Math.PI) / 180;
  return {
    x: Math.round(t.cx + ((t.feltRx + t.railRx) / 2) * Math.cos(r)),
    y: Math.round(t.cy + ((t.feltRy + t.railRy) / 2) * Math.sin(r)),
  };
}

const DESKTOP_TABLE = { cx: 640, cy: 360, feltRx: 430, feltRy: 215, railRx: 470, railRy: 255, studs: 48 };

/** Wide oval for computers, tablets in landscape and phones held sideways. */
export const DESKTOP_LAYOUT: TableLayout = {
  stage: { width: 1280, height: 800 },
  table: DESKTOP_TABLE,
  pot: { x: 640, y: 282 },
  board: { x: 640, y: 368 },
  boardCard: "lg",
  compact: false,
  logo: { y: 478, size: 26, subSize: 13, spacing: 4 },
  seats: [
    { seat: { x: 640, y: 668 }, bet: { x: 640, y: 520 }, dealer: { x: 722, y: 548 }, props: railPoint(DESKTOP_TABLE, 66), propsMirrored: false, cardsSide: "right" },
    { seat: { x: 236, y: 560 }, bet: { x: 380, y: 478 }, dealer: { x: 428, y: 524 }, props: railPoint(DESKTOP_TABLE, 166), propsMirrored: true, cardsSide: "right" },
    { seat: { x: 236, y: 172 }, bet: { x: 380, y: 250 }, dealer: { x: 428, y: 204 }, props: railPoint(DESKTOP_TABLE, 194), propsMirrored: true, cardsSide: "right" },
    { seat: { x: 640, y: 74 }, bet: { x: 640, y: 206 }, dealer: { x: 560, y: 204 }, props: railPoint(DESKTOP_TABLE, 247), propsMirrored: true, cardsSide: "right" },
    { seat: { x: 1044, y: 172 }, bet: { x: 900, y: 250 }, dealer: { x: 852, y: 204 }, props: railPoint(DESKTOP_TABLE, 346), propsMirrored: false, cardsSide: "right" },
    { seat: { x: 1044, y: 560 }, bet: { x: 900, y: 478 }, dealer: { x: 852, y: 524 }, props: railPoint(DESKTOP_TABLE, 14), propsMirrored: false, cardsSide: "right" },
  ],
};

/** Tall oval for phones (and tablets) held upright. The action panel and chat live outside the canvas. */
export const PORTRAIT_LAYOUT: TableLayout = {
  stage: { width: 400, height: 580 },
  table: { cx: 200, cy: 280, feltRx: 140, feltRy: 205, railRx: 158, railRy: 223, studs: 36 },
  pot: { x: 200, y: 200 },
  board: { x: 200, y: 286 },
  boardCard: "sm",
  compact: true,
  logo: { y: 412, size: 14, subSize: 8, spacing: 2 },
  // Bets sit between the seat and the board, clear of the opponents' cards (which face the centre).
  seats: [
    { seat: { x: 200, y: 530 }, bet: { x: 200, y: 438 }, dealer: { x: 270, y: 446 }, props: { x: 292, y: 545 }, propsMirrored: false, cardsSide: "right" },
    { seat: { x: 60, y: 398 }, bet: { x: 128, y: 340 }, dealer: { x: 132, y: 372 }, props: { x: 52, y: 336 }, propsMirrored: true, cardsSide: "right" },
    { seat: { x: 60, y: 172 }, bet: { x: 128, y: 236 }, dealer: { x: 128, y: 206 }, props: { x: 52, y: 268 }, propsMirrored: true, cardsSide: "right" },
    { seat: { x: 200, y: 44 }, bet: { x: 200, y: 118 }, dealer: { x: 156, y: 122 }, props: { x: 292, y: 96 }, propsMirrored: false, cardsSide: "right" },
    { seat: { x: 340, y: 172 }, bet: { x: 272, y: 236 }, dealer: { x: 272, y: 206 }, props: { x: 348, y: 268 }, propsMirrored: false, cardsSide: "left" },
    { seat: { x: 340, y: 398 }, bet: { x: 272, y: 340 }, dealer: { x: 268, y: 372 }, props: { x: 348, y: 336 }, propsMirrored: false, cardsSide: "left" },
  ],
};

/** Rotates the table so the hero always sits at the bottom (spectators see seat 0 there). */
export const screenPosition = (seatIndex: number, heroSeat: number | null, seatCount: number) =>
  (seatIndex - (heroSeat ?? 0) + seatCount) % seatCount;
