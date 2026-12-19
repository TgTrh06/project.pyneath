import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SiteFooter } from './SiteFooter';

describe('SiteFooter B2B botanical rest-stop', () => {
  it('renders single discreet #demo link when unauthenticated', () => {
    const html = renderToStaticMarkup(<SiteFooter signedIn={false} />);

    expect(html).toContain('footer-botanical-surface');
    expect(html).toContain('data-testid="footer-trust-card"');
    expect(html).toContain('data-testid="footer-grass-top-button"');
    expect(html).toContain('href="#demo"');
    expect(html).toContain('Trải nghiệm bộ chứng từ mẫu');
  });

  it('hides the #demo link completely once signed in', () => {
    const html = renderToStaticMarkup(<SiteFooter signedIn={true} />);

    expect(html).not.toContain('href="#demo"');
    expect(html).not.toContain('Trải nghiệm bộ chứng từ mẫu');
  });
});
