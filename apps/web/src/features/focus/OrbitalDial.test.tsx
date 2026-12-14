import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OrbitalDial } from './OrbitalDial';

describe('OrbitalDial', () => {
  it('renders 60 minute ticks, progress percentage, and accessible timer', () => {
    const html = renderToStaticMarkup(
      <OrbitalDial remaining={750} totalSeconds={1500} onBreak={false} reconciling={false} />,
    );
    expect(html).toContain('role="timer"');
    expect(html).toContain('12:30');
    expect(html).toContain('50% · Chặng 25 phút');
    expect((html.match(/orbital-tick/g) ?? []).length).toBeGreaterThanOrEqual(60);
  });

  it('renders break status when onBreak is true', () => {
    const html = renderToStaticMarkup(
      <OrbitalDial remaining={300} totalSeconds={1500} onBreak={true} reconciling={false} />,
    );
    expect(html).toContain('Đang nghỉ ngắn 2 phút');
    expect(html).toContain('05:00');
  });
});
