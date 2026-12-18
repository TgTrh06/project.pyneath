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

describe('LandingVisuals botanical VIN-02 Socratic Studio components', () => {
  it('renders clean ambient canvas without pixel grid overlay, parallax forests, scroll rail, Bento visuals, and 4-tier KG Marten stage', () => {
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

    expect(html).not.toContain('ethereal-pixel-grid');
    expect(html).toContain('Eedi Detector');
    expect(html).toContain('ZPD Planner');
    expect(html).toContain('18-Node KG DAG');
    expect(html).toContain('Corbett-Anderson BKT');
    expect(html).toContain('SymPy + Injection Guard');
    expect(html).toContain('0% Rò rỉ Đáp án');
    expect(html).toContain('Gia sư Chồn Thông Socratic của Pyneath');
    expect(html).toContain('data-testid="hero-forest"');
    expect(html).toContain('data-testid="forest-scroll-rail"');
    expect(html).toContain('pixel-grass-tuft');
    expect(html).toContain('>02<');
    expect(html).toContain('>03<');
    expect(html).toContain('>04<');
    expect(html).toContain('Kiến trúc');
    expect(html).toContain('KG &amp; BKT');
    expect(html).toContain('Hỏi đáp');
    expect(html).toContain('<svg');

    expect(html).not.toContain('Ma Sói');
    expect(html).not.toContain('Hang Sói');
    expect(html).not.toContain('Pomodoro');
  });
});
