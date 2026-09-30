// Fixed design canvas; <Stage> scales it to the window.
export const STAGE = { width: 1280, height: 800 } as const;

export const TABLE = { cx: 640, cy: 360, feltRx: 430, feltRy: 215, railRx: 470, railRy: 255 } as const;

export type Point = { x: number; y: number };

export const POT_POS: Point = { x: 640, y: 282 };
export const BOARD_POS: Point = { x: 640, y: 368 };

/** Point on the middle of the wooden rail; 0° = right, 90° = bottom. */
export function railPoint(deg: number): Point {
  const r = (deg * Math.PI) / 180;
  return {
    x: Math.round(TABLE.cx + 450 * Math.cos(r)),
    y: Math.round(TABLE.cy + 235 * Math.sin(r)),
  };
}

export type SeatLayout = {
  seat: Point;
  bet: Point;
  dealer: Point;
  /** Whiskey glass + cigar, anchored at their bottom centre. */
  props: Point;
  propsMirrored: boolean;
};

// Screen positions for a 6-max table. Position 0 is always the hero at the
// bottom, the rest go clockwise (the direction of play).
export const SEAT_LAYOUT: SeatLayout[] = [
  { seat: { x: 640, y: 668 }, bet: { x: 640, y: 520 }, dealer: { x: 722, y: 548 }, props: railPoint(66), propsMirrored: false },
  { seat: { x: 236, y: 560 }, bet: { x: 380, y: 478 }, dealer: { x: 428, y: 524 }, props: railPoint(166), propsMirrored: true },
  { seat: { x: 236, y: 172 }, bet: { x: 380, y: 250 }, dealer: { x: 428, y: 204 }, props: railPoint(194), propsMirrored: true },
  { seat: { x: 640, y: 74 }, bet: { x: 640, y: 206 }, dealer: { x: 560, y: 204 }, props: railPoint(247), propsMirrored: true },
  { seat: { x: 1044, y: 172 }, bet: { x: 900, y: 250 }, dealer: { x: 852, y: 204 }, props: railPoint(346), propsMirrored: false },
  { seat: { x: 1044, y: 560 }, bet: { x: 900, y: 478 }, dealer: { x: 852, y: 524 }, props: railPoint(14), propsMirrored: false },
];

/** Rotates the table so the hero always sits at the bottom (spectators see seat 0 there). */
export const screenPosition = (seatIndex: number, heroSeat: number | null) =>
  (seatIndex - (heroSeat ?? 0) + SEAT_LAYOUT.length) % SEAT_LAYOUT.length;
