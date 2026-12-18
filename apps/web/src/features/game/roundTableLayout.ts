export interface SeatCoord {
  seatIndex: number;
  xPct: number;
  yPct: number;
  svgX: number;
  svgY: number;
  facingLeft: boolean;
  zIndex: number;
}

const SVG_W = 1000;
const SVG_H = 620;
const CENTER_X = 50;
const CENTER_Y = 50;
const RADIUS_X = 36;
const RADIUS_Y = 33.5;

/**
 * Computes deterministic non-overlapping 3/4 Top-Down ellipse coordinates around the center campfire.
 */
export function getSeatCoord(seatIndex: number, totalSeats: number): SeatCoord {
  const safeTotal = Math.max(5, Math.min(8, Math.floor(totalSeats)));
  const idx = ((seatIndex % safeTotal) + safeTotal) % safeTotal;
  const angle = -Math.PI / 2 + (idx / safeTotal) * Math.PI * 2;
  const xPct = Number((CENTER_X + RADIUS_X * Math.cos(angle)).toFixed(2));
  const yPct = Number((CENTER_Y + RADIUS_Y * Math.sin(angle)).toFixed(2));
  const svgX = Math.round((xPct / 100) * SVG_W);
  const svgY = Math.round((yPct / 100) * SVG_H);
  return {
    seatIndex: idx,
    xPct,
    yPct,
    svgX,
    svgY,
    facingLeft: xPct > CENTER_X + 2,
    zIndex: Math.round(yPct),
  };
}

