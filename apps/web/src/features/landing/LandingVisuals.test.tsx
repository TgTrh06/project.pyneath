import { useRef } from 'react';
import { domMax, LazyMotion } from 'motion/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TooltipProvider } from '../../shared/components/ui';
import { ChessHeroPreview } from './ChessHeroPreview';
import { LandingPage } from './LandingPage';
import {
  ChessPathMiniVisual,
  DigitalPineScrollRail,
  FloatingLightMotes,
  LandingAmbientCanvas,
  LandingParallaxForest,
  MartenSanctuaryStage,
  PixelGrassCtaAccent,
  RefutationPreviewMiniVisual,
  SectionSkyParallax,
  TacticalGuideMiniVisual,
} from './LandingVisuals';

function ParallaxHarness() {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref}>
      <SectionSkyParallax targetRef={ref} variant="bento" />
      <LandingParallaxForest targetRef={ref} variant="hero" />
      <LandingParallaxForest targetRef={ref} variant="closing" />
    </div>
  );
}

describe('LandingVisuals & LandingPage pure chess copy without algorithm jargon', () => {
  it('renders botanical chess components, interactive 16-bit board preview, and zero algorithm/math jargon', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <LazyMotion features={domMax}>
          <div>
            <LandingAmbientCanvas />
            <DigitalPineScrollRail visible={true} activeId="experience" progress={0.5} />
            <FloatingLightMotes />
            <TacticalGuideMiniVisual />
            <ChessPathMiniVisual />
            <RefutationPreviewMiniVisual />
            <MartenSanctuaryStage />
            <PixelGrassCtaAccent />
            <ChessHeroPreview />
            <ParallaxHarness />
            <LandingPage />
          </div>
        </LazyMotion>
      </TooltipProvider>,
    );

    expect(html).toContain('data-testid="chess-hero-preview"');
    expect(html).toContain('data-testid="pixel-chess-board"');
    expect(html).toContain('Bỏ lỡ đòn đôi');
    expect(html).toContain('Cảnh báo nước đi sai');
    expect(html).toContain('Tự tìm nước chiếu hết');
    expect(html).toContain('Bắt đầu học miễn phí');
    expect(html).toContain('Đăng nhập');
    expect(html).toContain('data-testid="hero-forest"');
    expect(html).toContain('data-testid="forest-scroll-rail"');

    // Strictly zero jargon or exposed demo buttons on #home
    for (const forbidden of [
      'VIN-02',
      'BKT',
      'ZPD',
      'Guardrail',
      'SymPy',
      'Eedi',
      'LangGraph',
      'CHESS-01',
      'hero-demo-student',
      'hero-demo-instructor',
      'Demo Sinh viên',
      'Demo Giảng viên',
    ]) {
      expect(html).not.toContain(forbidden);
    }
  });
});
