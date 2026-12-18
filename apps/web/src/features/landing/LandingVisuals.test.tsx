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

describe('LandingVisuals ethereal botanical Werewolf components', () => {
  it('renders ambient canvas, parallax forests, scroll rail, Bento visuals, and 6-role Marten stage', () => {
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

    expect(html).toContain('Đêm Tối');
    expect(html).toContain('Bỏ Phiếu');
    expect(html).toContain('Kênh Hang Sói');
    expect(html).toContain('Voting Graph');
    expect(html).toContain('0% Sai luật FSM');
    expect(html).toContain('0% Rò rỉ Hang Sói');
    expect(html).toContain('Quản Trò Chồn Thông của Pyneath');
    expect(html).toContain('data-testid="hero-forest"');
    expect(html).toContain('data-testid="forest-scroll-rail"');
    expect(html).toContain('pixel-grass-tuft');
    expect(html).toContain('>02<');
    expect(html).toContain('>03<');
    expect(html).toContain('>04<');
    expect(html).toContain('Luật &amp; AI');
    expect(html).toContain('6 Vai trò');
    expect(html).toContain('Hỏi đáp');
    expect(html).toContain('ethereal-mist-a');
    expect(html).toContain('ethereal-firefly');
    expect(html).toContain('<svg');

    // Old productivity strings must stay completely removed
    expect(html).not.toContain('Pomodoro');
    expect(html).not.toContain('Tài liệu');
    expect(html).not.toContain('Giờ tỉnh táo');
  });
});
