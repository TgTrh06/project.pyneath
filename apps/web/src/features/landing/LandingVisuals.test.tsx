import { useRef } from 'react';
import { domMax, LazyMotion } from 'motion/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  CpsatScheduleMiniVisual,
  FloatingLightMotes,
  LandingParallaxForest,
  MartenSanctuaryStage,
  OrbitalHandoverMiniVisual,
  RagDagMiniVisual,
} from './LandingVisuals';

function ParallaxHarness() {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref}>
      <LandingParallaxForest targetRef={ref} variant="hero" />
      <LandingParallaxForest targetRef={ref} variant="closing" />
    </div>
  );
}

describe('LandingVisuals ethereal botanical components', () => {
  it('renders FloatingLightMotes, Bento mini-visuals, Marten stage, and Parallax forest cleanly', () => {
    const html = renderToStaticMarkup(
      <LazyMotion features={domMax}>
        <div>
          <FloatingLightMotes />
          <RagDagMiniVisual />
          <CpsatScheduleMiniVisual />
          <OrbitalHandoverMiniVisual />
          <MartenSanctuaryStage />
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
    expect(html).toContain('ethereal-mist-a');
    expect(html).toContain('ethereal-firefly');
    expect(html).toContain('<svg');
  });
});
