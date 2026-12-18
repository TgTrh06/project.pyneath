import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SiteFooter } from './SiteFooter';

describe('SiteFooter botanical VIN-02 Socratic rest-stop', () => {
  it('renders Marten Guardrail & BKT card, grass back-to-top button, and zero legacy copy', () => {
    const html = renderToStaticMarkup(<SiteFooter />);

    expect(html).toContain('footer-botanical-surface');
    expect(html).toContain('Gợi mở tư duy. Không rò rỉ đáp án.');
    expect(html).toContain('marten-mascot--guardrail');
    expect(html).toContain('data-testid="footer-marten-card"');
    expect(html).toContain('Socratic Guardrail &amp; BKT tất định');
    expect(html).toContain('data-testid="footer-grass-top-button"');
    expect(html).toContain('aria-label="Về đầu trang"');
    expect(html).toContain('pixel-grass-tuft');

    expect(html).not.toContain('Ma Sói');
    expect(html).not.toContain('Hang Sói');
    expect(html).not.toContain('Pomodoro');
  });
});
