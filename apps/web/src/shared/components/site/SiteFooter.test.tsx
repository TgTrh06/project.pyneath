import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SiteFooter } from './SiteFooter';

describe('SiteFooter botanical 3-column rest-stop', () => {
  it('renders balanced 3-column layout with centered Marten commitment, pixel-grass back-to-top button, and zero duplicated navbar links', () => {
    const html = renderToStaticMarkup(<SiteFooter />);

    expect(html).toContain('footer-botanical-surface');
    expect(html).toContain('Lịch ngày linh hoạt. Thói quen bất biến.');
    expect(html).toContain('marten-mascot--rest');
    expect(html).toContain('data-testid="footer-marten-card"');
    expect(html).toContain('Riêng tư &amp; kiểm soát hoàn toàn');
    expect(html).toContain('data-testid="footer-grass-top-button"');
    expect(html).toContain('aria-label="Về đầu trang"');
    expect(html).toContain('pixel-grass-tuft');

    expect(html).not.toContain('href="#how-it-works"');
    expect(html).not.toContain('href="#experience"');
    expect(html).not.toContain('href="#before-you-start"');
    expect(html).not.toContain('href="#login"');
    expect(html).not.toContain('href="#return"');
    expect(html).not.toContain('Vào ứng dụng');
    expect(html).not.toContain('Mở không gian làm việc');
    expect(html).not.toContain('PYNEATH');
    expect(html).not.toContain('href="#register"');
    expect(html).not.toContain('Bảng màu chân trang');
  });
});
