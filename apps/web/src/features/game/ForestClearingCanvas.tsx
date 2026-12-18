import { useEffect, useRef } from 'react';
import type { WerewolfPhase, WerewolfWinner } from '@pyneath/contracts';

interface PaletteColors {
  pineDeep: string;
  pineMid: string;
  pineLight: string;
  grassDeep: string;
  grassMid: string;
  grassTip: string;
  primary: string;
}

const FALLBACK_PALETTE: PaletteColors = {
  pineDeep: '#18573b',
  pineMid: '#287a52',
  pineLight: '#4fa173',
  grassDeep: '#3d8b57',
  grassMid: '#5ea96e',
  grassTip: '#84c588',
  primary: '#1d6b48',
};

function readCssPalette(): PaletteColors {
  if (typeof window === 'undefined' || typeof getComputedStyle !== 'function') {
    return FALLBACK_PALETTE;
  }
  const styles = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  return {
    pineDeep: pick('--pine-deep', FALLBACK_PALETTE.pineDeep),
    pineMid: pick('--pine-mid', FALLBACK_PALETTE.pineMid),
    pineLight: pick('--pine-light', FALLBACK_PALETTE.pineLight),
    grassDeep: pick('--grass-deep', FALLBACK_PALETTE.grassDeep),
    grassMid: pick('--grass-mid', FALLBACK_PALETTE.grassMid),
    grassTip: pick('--grass-tip', FALLBACK_PALETTE.grassTip),
    primary: pick('--primary', FALLBACK_PALETTE.primary),
  };
}

interface EmberParticle {
  x: number;
  y: number;
  vy: number;
  vx: number;
  life: number;
  maxLife: number;
  size: number;
  warm: boolean;
}

interface FireflyParticle {
  x: number;
  y: number;
  phase: number;
  speedX: number;
  speedY: number;
  size: number;
}

const PIXEL_W = 320;
const PIXEL_H = 200;

function drawPixelPineTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  sway: number,
  palette: PaletteColors,
  isNight: boolean,
) {
  const s = Math.max(1, Math.round(scale));
  const dx = Math.round(sway);
  ctx.fillStyle = isNight ? '#2a1d12' : '#4a3222';
  ctx.fillRect(x - 2 * s, y - 5 * s, 4 * s, 6 * s);

  const layers = [
    { w: 18, h: 5, dy: -8, fill: isNight ? '#0e2c1e' : palette.pineDeep },
    { w: 14, h: 5, dy: -13, fill: isNight ? '#16422d' : palette.pineMid },
    { w: 10, h: 5, dy: -18, fill: isNight ? '#1d563a' : palette.pineMid },
    { w: 6, h: 4, dy: -22, fill: isNight ? palette.pineMid : palette.pineLight },
    { w: 2, h: 3, dy: -25, fill: isNight ? palette.pineLight : palette.grassTip },
  ];
  for (const tier of layers) {
    ctx.fillStyle = tier.fill;
    ctx.fillRect(x - Math.floor((tier.w * s) / 2) + dx, y + tier.dy * s, tier.w * s, tier.h * s);
  }
}

export function ForestClearingCanvas({
  phase,
  winner,
  reducedMotion = false,
}: {
  phase: WerewolfPhase;
  winner: WerewolfWinner;
  reducedMotion?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const isNight = phase === 'night' || phase === 'hunter_shot';
    const isFinished = phase === 'finished';

    const fireflies: FireflyParticle[] = Array.from({ length: isNight || isFinished ? 24 : 10 }, (_, idx) => ({
      x: ((idx * 53) % (PIXEL_W - 24)) + 12,
      y: ((idx * 37) % (PIXEL_H - 36)) + 14,
      phase: idx * 0.7,
      speedX: ((idx % 3) - 1) * 0.14 + 0.06,
      speedY: ((idx % 2 === 0 ? 1 : -1) * 0.08),
      size: idx % 3 === 0 ? 2 : 1,
    }));

    const embers: EmberParticle[] = Array.from({ length: 14 }, (_, idx) => ({
      x: PIXEL_W / 2 + ((idx % 7) - 3) * 2,
      y: PIXEL_H / 2 - 4 - (idx % 5) * 3,
      vy: 0.18 + (idx % 4) * 0.06,
      vx: ((idx % 5) - 2) * 0.07,
      life: (idx * 7) % 45,
      maxLife: 45,
      size: idx % 3 === 0 ? 2 : 1,
      warm: idx % 2 === 0,
    }));

    const pineRing: Array<{ x: number; y: number; s: number }> = [
      { x: 24, y: 42, s: 1.3 },
      { x: 64, y: 34, s: 1.15 },
      { x: 112, y: 28, s: 1.05 },
      { x: 208, y: 28, s: 1.05 },
      { x: 256, y: 34, s: 1.15 },
      { x: 296, y: 42, s: 1.3 },
      { x: 18, y: 98, s: 1.4 },
      { x: 302, y: 98, s: 1.4 },
      { x: 22, y: 174, s: 1.45 },
      { x: 62, y: 190, s: 1.15 },
      { x: 258, y: 190, s: 1.15 },
      { x: 298, y: 174, s: 1.45 },
    ];

    let rafId = 0;
    let tick = 0;

    const renderFrame = () => {
      if (!ctx) return;
      const palette = readCssPalette();
      ctx.imageSmoothingEnabled = false;

      // 1. Sky / Forest Backdrop
      if (isNight) {
        ctx.fillStyle = '#0c1713';
        ctx.fillRect(0, 0, PIXEL_W, PIXEL_H);
        ctx.fillStyle = '#12241c';
        ctx.fillRect(0, 26, PIXEL_W, PIXEL_H - 26);

        // Twinkling pixel stars
        for (let s = 0; s < 18; s++) {
          const sx = (s * 43 + 19) % PIXEL_W;
          const sy = (s * 11 + 5) % 24;
          const twinkle = Math.sin(tick * 0.05 + s) > -0.2;
          ctx.fillStyle = twinkle ? '#dcfce7' : '#4fa173';
          ctx.fillRect(sx, sy, 1, 1);
        }

        // Pixel Full Moon
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(274, 8, 12, 12);
        ctx.fillRect(276, 6, 8, 16);
        ctx.fillRect(272, 10, 16, 8);
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(277, 10, 3, 3);
        ctx.fillRect(282, 14, 2, 2);
      } else {
        ctx.fillStyle = '#dcece1';
        ctx.fillRect(0, 0, PIXEL_W, 24);
        ctx.fillStyle = '#c8e0cf';
        ctx.fillRect(0, 20, PIXEL_W, PIXEL_H - 20);
        // Sunbeams angling down
        ctx.fillStyle = 'rgba(255, 250, 224, 0.28)';
        for (let b = 0; b < 3; b++) {
          const bx = 46 + b * 90;
          ctx.beginPath();
          ctx.moveTo(bx, 0);
          ctx.lineTo(bx + 26, 0);
          ctx.lineTo(bx + 68, PIXEL_H);
          ctx.lineTo(bx + 24, PIXEL_H);
          ctx.closePath();
          ctx.fill();
        }
      }

      // 2. Stepped Forest Grass Meadow
      ctx.fillStyle = isNight ? '#152b21' : palette.grassDeep;
      ctx.globalAlpha = isNight ? 0.95 : 0.26;
      ctx.fillRect(0, 24, PIXEL_W, PIXEL_H - 24);
      ctx.globalAlpha = 1;

      // Pixel grass speckles
      for (let g = 0; g < 42; g++) {
        const gx = (g * 31 + 7) % PIXEL_W;
        const gy = 28 + ((g * 23) % (PIXEL_H - 34));
        ctx.fillStyle = isNight ? '#1f4232' : palette.grassMid;
        ctx.fillRect(gx, gy, 3, 1);
      }

      // 3. Circular 3/4 Top-Down Dirt Clearing Ring + Mossy Stone Rim
      const cx = PIXEL_W / 2;
      const cy = PIXEL_H / 2 + 2;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, 126, 72, 0, 0, Math.PI * 2);
      ctx.fillStyle = isNight ? '#1e2820' : '#d6cdb8';
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(cx, cy, 118, 66, 0, 0, Math.PI * 2);
      ctx.fillStyle = isNight ? '#263127' : '#e4dcc7';
      ctx.fill();
      ctx.restore();

      // Pixel ring boundary stones
      for (let k = 0; k < 28; k++) {
        const ang = (k / 28) * Math.PI * 2;
        const sx = Math.round(cx + Math.cos(ang) * 124);
        const sy = Math.round(cy + Math.sin(ang) * 70);
        ctx.fillStyle = isNight ? '#35483d' : '#9aa89b';
        ctx.fillRect(sx - 2, sy - 1, 4, 3);
      }

      // 4. Warm Campfire Radial Light Pool on Clearing Floor
      const flicker = reducedMotion ? 0 : Math.sin(tick * 0.22) * 3;
      const glowRadius = (isNight ? 88 : 56) + flicker;
      const grad = ctx.createRadialGradient(cx, cy, 6, cx, cy, glowRadius);
      if (isNight) {
        grad.addColorStop(0, 'rgba(251, 146, 60, 0.34)');
        grad.addColorStop(0.55, 'rgba(245, 158, 11, 0.14)');
        grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      } else {
        grad.addColorStop(0, 'rgba(251, 146, 60, 0.2)');
        grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, glowRadius, glowRadius * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();

      // 5. Surrounding Pine Trees with Gentle Wind Sway
      for (let i = 0; i < pineRing.length; i++) {
        const tree = pineRing[i];
        const sway = reducedMotion ? 0 : Math.sin(tick * 0.04 + i) * 1.1;
        drawPixelPineTree(ctx, tree.x, tree.y, tree.s, sway, palette, isNight);
      }

      // 6. Central Stone Firepit + Crossed Logs + 4-Frame Pixel Flame
      const fireY = cy + 2;
      // Stone ring
      const stones = [
        [-9, 3], [-5, 5], [0, 6], [5, 5], [9, 3], [-7, 0], [7, 0],
      ];
      for (const [ox, oy] of stones) {
        ctx.fillStyle = isNight ? '#52525b' : '#71717a';
        ctx.fillRect(cx + ox - 2, fireY + oy - 1, 4, 3);
      }
      // Crossed logs
      ctx.fillStyle = '#5c3b20';
      ctx.fillRect(cx - 7, fireY + 1, 14, 3);
      ctx.fillStyle = '#7c4e28';
      ctx.fillRect(cx - 5, fireY, 10, 2);

      // 4-frame pixel flame
      const flameFrame = reducedMotion ? 0 : Math.floor(tick / 7) % 4;
      const flameJitterX = flameFrame === 1 ? -1 : flameFrame === 3 ? 1 : 0;
      const flameTall = flameFrame % 2 === 0 ? 11 : 13;
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(cx - 5, fireY - 6, 10, 7);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(cx - 4 + flameJitterX, fireY - flameTall + 3, 8, flameTall - 2);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(cx - 2 + flameJitterX, fireY - flameTall + 5, 4, flameTall - 5);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(cx - 1, fireY - 4, 2, 4);

      // 7. Rising Campfire Embers
      for (const e of embers) {
        if (!reducedMotion) {
          e.y -= e.vy;
          e.x += e.vx + Math.sin(tick * 0.1 + e.life) * 0.08;
          e.life += 1;
          if (e.life >= e.maxLife) {
            e.life = 0;
            e.x = cx + (Math.random() - 0.5) * 8;
            e.y = fireY - 4;
          }
        }
        const alpha = Math.max(0, 1 - e.life / e.maxLife);
        ctx.fillStyle = e.warm
          ? `rgba(251, 146, 60, ${alpha.toFixed(2)})`
          : `rgba(250, 204, 21, ${alpha.toFixed(2)})`;
        ctx.fillRect(Math.round(e.x), Math.round(e.y), e.size, e.size);
      }

      // 8. Drifting Fireflies / Winner Sparkles
      for (const f of fireflies) {
        if (!reducedMotion) {
          f.x += f.speedX;
          f.y += f.speedY;
          if (f.x < 6) f.x = PIXEL_W - 8;
          if (f.x > PIXEL_W - 6) f.x = 8;
          if (f.y < 8) f.y = PIXEL_H - 12;
          if (f.y > PIXEL_H - 10) f.y = 10;
        }
        const glowAlpha = isNight || isFinished
          ? 0.45 + 0.5 * Math.abs(Math.sin(tick * 0.06 + f.phase))
          : 0.28 + 0.25 * Math.abs(Math.sin(tick * 0.05 + f.phase));
        ctx.fillStyle = isFinished && winner === 'werewolf'
          ? `rgba(248, 113, 113, ${glowAlpha.toFixed(2)})`
          : `rgba(190, 242, 100, ${glowAlpha.toFixed(2)})`;
        ctx.fillRect(Math.round(f.x), Math.round(f.y), f.size, f.size);
      }

      tick += 1;
    };

    renderFrame();
    if (!reducedMotion) {
      const loop = () => {
        renderFrame();
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [phase, winner, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      width={PIXEL_W}
      height={PIXEL_H}
      aria-hidden="true"
      data-testid="forest-clearing-canvas"
      className="pointer-events-none absolute inset-0 h-full w-full [image-rendering:pixelated] select-none"
    />
  );
}

