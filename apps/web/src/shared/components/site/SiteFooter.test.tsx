import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SiteFooter } from './SiteFooter';

describe('SiteFooter showcase link visibility', () => {
  it('renders subtle #demo link when signed out', () => {
    const html = renderToStaticMarkup(<SiteFooter signedIn={false} />);
    expect(html).toContain('data-testid="footer-demo-link"');
    expect(html).toContain('href="#demo"');
  });

  it('hides #demo link completely when signed in', () => {
    const html = renderToStaticMarkup(<SiteFooter signedIn={true} />);
    expect(html).not.toContain('data-testid="footer-demo-link"');
    expect(html).not.toContain('href="#demo"');
  });
});
