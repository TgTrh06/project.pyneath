import { useRef } from 'react';
import { domMax, LazyMotion } from 'motion/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  CpsatScheduleMiniVisual,
  DigitalPineScrollRail,
  FloatingLightMotes,
  LandingAmbientCanvas,
  LandingParallaxForest,
  MartenSanctuaryStage,
  OrbitalHandoverMiniVisual,
  PixelGrassCtaAccent,
  RagDagMiniVisual,
  SectionSkyParallax,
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

describe('LandingVisuals ethereal botanical components', () => {
  it('renders ambient canvas, towering parallax forests, sky clouds/birds, scroll rail, and live Bento mini-visuals', () => {
    const html = renderToStaticMarkup(
      <LazyMotion features={domMax}>
        <div>
          <LandingAmbientCanvas />
          <DigitalPineScrollRail visible={true} activeId="experience" progress={0.5} />
          <FloatingLightMotes />
          <RagDagMiniVisual />
          <CpsatScheduleMiniVisual />
          <OrbitalHandoverMiniVisual />
          <MartenSanctuaryStage />
          <PixelGrassCtaAccent />
          <ParallaxHarness />
        </div>
      </LazyMotion>,
    );

    expect(html).toContain('Tài liệu');
    expect(html).toContain('Chia nhỏ');
    expect(html).toContain('Giờ tỉnh táo');
    expect(html).toContain('25:00');
    expect(html).toContain('Không trùng thói quen');
    expect(html).toContain('Mascot Marten của Pyneath');
    expect(html).toContain('data-testid="hero-forest"');
    expect(html).toContain('data-testid="forest-scroll-rail"');
    expect(html).toContain('V 54 H 12 V 64 H 28 V 72 H 22');
    expect(html).toContain('ecg-pulse-travel');
    expect(html).toContain('ecg-node-pulse');
    expect(html).toContain('pixel-grass-tuft');
    expect(html).toContain('>02<');
    expect(html).toContain('>03<');
    expect(html).toContain('>04<');
    expect(html).toContain('Tiến độ trang giới thiệu');
    expect(html).toContain('Cách hoạt động');
    expect(html).toContain('Trợ lý Marten');
    expect(html).toContain('ethereal-mist-a');
    expect(html).toContain('ethereal-firefly');
    expect(html).toContain('pixel-bird-glide');
    expect(html).toContain('rag-flow-line');
    expect(html).toContain('schedule-sweep');
    expect(html).toContain('orbital-breathe');
    expect(html).toContain('<svg');
  });
});
