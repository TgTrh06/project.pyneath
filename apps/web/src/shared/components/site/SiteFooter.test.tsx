import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SiteFooter } from './SiteFooter';

describe('SiteFooter botanical chess rest-stop', () => {
  it('renders Marten coach card, grass back-to-top button, and zero algorithm/math jargon', () => {
    const html = renderToStaticMarkup(<SiteFooter />);

    expect(html).toContain('footer-botanical-surface');
    expect(html).toContain('Đọc vị bàn cờ. Tự tìm nước đi hay.');
    expect(html).toContain('data-testid="footer-marten-card"');
    expect(html).toContain('data-testid="footer-grass-top-button"');
    expect(html).toContain('aria-label="Về đầu trang"');
    expect(html).toContain('pixel-grass-tuft');

    for (const forbidden of ['VIN-02', 'SymPy', 'BKT', 'Guardrail', 'LangGraph', '18-Node']) {
      expect(html).not.toContain(forbidden);
    }
  });
});
