import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SiteFooter } from './SiteFooter';

describe('SiteFooter botanical forest rest-stop', () => {
  it('renders clean 2-part theme-adaptive layout without giant watermark or duplicate theme switcher', () => {
    const html = renderToStaticMarkup(<SiteFooter signedIn={false} />);

    expect(html).toContain('footer-botanical-surface');
    expect(html).toContain('Lịch ngày linh hoạt. Thói quen bất biến.');
    expect(html).toContain('marten-mascot--rest');
    expect(html).toContain('Riêng tư &amp; kiểm soát hoàn toàn');
    expect(html).toContain('href="#how-it-works"');
    expect(html).toContain('href="#experience"');
    expect(html).toContain('href="#before-you-start"');
    expect(html).toContain('href="#login"');
    expect(html).toContain('Vào ứng dụng');
    expect(html).toContain('aria-label="Về đầu trang"');

    expect(html).not.toContain('PYNEATH');
    expect(html).not.toContain('href="#register"');
    expect(html).not.toContain('Bảng màu chân trang');
  });

  it('switches single account CTA when signed in', () => {
    const html = renderToStaticMarkup(<SiteFooter signedIn={true} />);

    expect(html).toContain('href="#return"');
    expect(html).toContain('Mở không gian làm việc');
    expect(html).not.toContain('href="#login"');
    expect(html).not.toContain('href="#register"');
  });
});
