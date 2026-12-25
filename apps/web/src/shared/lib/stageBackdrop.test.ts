import { describe, expect, it } from 'vitest';
import {
  computeStageBackdropRect,
  estimateAuthGlassCenter,
  STAGE_TV_ANCHOR_X,
  STAGE_TV_ANCHOR_Y,
} from './stageBackdrop';

describe('stageBackdrop seamless TV centering geometry', () => {
  it.each([
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [2560, 1440],
  ])('locks the TV anchor dead-center inside the Auth glass box at %ix%i with full edge coverage', (w, h) => {
    const target = estimateAuthGlassCenter(w, h);
    const rect = computeStageBackdropRect(w, h, target.x, target.y);

    // Exact TV center alignment
    const renderedTvX = rect.left + rect.width * STAGE_TV_ANCHOR_X;
    const renderedTvY = rect.top + rect.height * STAGE_TV_ANCHOR_Y;
    expect(renderedTvX).toBeCloseTo(target.x, 3);
    expect(renderedTvY).toBeCloseTo(target.y, 3);

    // 100% viewport coverage on all 4 edges (zero exposed gaps)
    expect(rect.left).toBeLessThanOrEqual(0.001);
    expect(rect.top).toBeLessThanOrEqual(0.001);
    expect(rect.left + rect.width).toBeGreaterThanOrEqual(w - 0.001);
    expect(rect.top + rect.height).toBeGreaterThanOrEqual(h - 0.001);
  });
});
