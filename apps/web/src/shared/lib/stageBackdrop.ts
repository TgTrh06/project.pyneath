/**
 * Pure geometry helper that computes the exact position & size of `/login-stage-vero.webp`
 * (1600x900) so the CRT TV center aligns pixel-for-pixel at `(targetX, targetY)` while
 * seamlessly covering 100% of the stage viewport with zero uncovered edges.
 */
export const STAGE_IMAGE_WIDTH = 1600;
export const STAGE_IMAGE_HEIGHT = 900;

/** Measured visual center of the Vero CRT TV cabinet in `/login-stage-vero.webp`. */
export const STAGE_TV_ANCHOR_X = 0.6756;
export const STAGE_TV_ANCHOR_Y = 0.475;

export interface StageBackdropRect {
  left: number;
  top: number;
  width: number;
  height: number;
  tvX: number;
  tvY: number;
}

export function computeStageBackdropRect(
  stageWidth: number,
  stageHeight: number,
  targetX: number,
  targetY: number,
): StageBackdropRect {
  const safeW = Math.max(1, stageWidth);
  const safeH = Math.max(1, stageHeight);

  const minWidthForLeft = targetX / STAGE_TV_ANCHOR_X;
  const minWidthForRight = (safeW - targetX) / (1 - STAGE_TV_ANCHOR_X);
  const minHeightForTop = targetY / STAGE_TV_ANCHOR_Y;
  const minHeightForBottom = (safeH - targetY) / (1 - STAGE_TV_ANCHOR_Y);

  const reqW = Math.max(safeW, minWidthForLeft, minWidthForRight);
  const reqH = Math.max(safeH, minHeightForTop, minHeightForBottom);

  const scale = Math.max(reqW / STAGE_IMAGE_WIDTH, reqH / STAGE_IMAGE_HEIGHT);
  const width = STAGE_IMAGE_WIDTH * scale;
  const height = STAGE_IMAGE_HEIGHT * scale;

  return {
    left: targetX - STAGE_TV_ANCHOR_X * width,
    top: targetY - STAGE_TV_ANCHOR_Y * height,
    width,
    height,
    tvX: targetX,
    tvY: targetY,
  };
}

/**
 * Predicts the desktop Auth glass-window TV target coordinates for any viewport size
 * matching `max-w-[1260px]` with `45% / 55%` split and horizontal outer padding.
 */
export function estimateAuthGlassCenter(viewportWidth: number, viewportHeight: number): { x: number; y: number } {
  if (viewportWidth < 1024) {
    return { x: viewportWidth * 0.5, y: viewportHeight * 0.42 };
  }
  const outerPadX = 80; // lg:px-10 -> 40px each side
  const cardWidth = Math.min(viewportWidth - outerPadX, 1260);
  const cardLeft = (viewportWidth - cardWidth) / 2;
  const glassLeft = cardLeft + cardWidth * 0.45;
  const glassWidth = cardWidth * 0.55;
  return {
    x: glassLeft + glassWidth / 2,
    y: viewportHeight / 2,
  };
}
