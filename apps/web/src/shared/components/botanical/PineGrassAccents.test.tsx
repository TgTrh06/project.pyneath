import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  BotanicalGreetingStrip,
  ForestHorizonBackdrop,
  HabitMeadowStrip,
  HeaderPineSprig,
  MartenMeadowCluster,
  SanctuaryPineMeadow,
  SidebarPineHorizon,
} from './PineGrassAccents';

describe('2D Pine & Grass botanical accents', () => {
  it('renders decorative horizon, sprig, backdrop, and cluster with aria-hidden safety', () => {
    const html = renderToStaticMarkup(
      <div>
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

  it('tracks living growth stages cleanly across BotanicalGreetingStrip, HabitMeadowStrip, and SanctuaryPineMeadow', () => {
    const startHtml = renderToStaticMarkup(
      <div>
        <BotanicalGreetingStrip progress={0.1} />
        <SanctuaryPineMeadow progress={0.15} onBreak={false} />
      </div>,
    );
    expect(startHtml).toContain('data-stage="sprout"');

    const lushHtml = renderToStaticMarkup(
      <div>
        <BotanicalGreetingStrip progress={0.9} />
        <SanctuaryPineMeadow progress={1} onBreak={true} />
        <HabitMeadowStrip
          days={[
            { dateStr: '2026-12-14', label: 'T2', ratio: 0 },
            { dateStr: '2026-12-15', label: 'T3', ratio: 1, isToday: true },
          ]}
        />
      </div>,
    );

    expect(lushHtml).toContain('data-stage="flourish"');
    expect(lushHtml).toContain('data-lush="sprout"');
    expect(lushHtml).toContain('data-lush="flourish"');
    expect(lushHtml).toContain('T3');
  });
});
