import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ForestHorizonBackdrop,
  HeaderPineSprig,
  MartenMeadowCluster,
  PixelCornerTicks,
  PixelGrassCtaAccent,
  PixelPineLogo,
  SidebarPineHorizon,
} from './PineGrassAccents';

describe('2D Pine & Grass botanical accents', () => {
  it('renders decorative horizon, sprig, backdrop, logo, and cluster with aria-hidden safety', () => {
    const html = renderToStaticMarkup(
      <div>
        <PixelPineLogo />
        <PixelCornerTicks />
        <PixelGrassCtaAccent />
        <SidebarPineHorizon />
        <HeaderPineSprig />
        <ForestHorizonBackdrop variant="landing" />
        <ForestHorizonBackdrop variant="auth" />
        <MartenMeadowCluster />
      </div>,
    );

    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('<svg');
    expect(html).not.toContain('perspective');
  });
});
