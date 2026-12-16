import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PALETTES } from '../../theme/theme';
import { SiteFooter } from './SiteFooter';

describe('SiteFooter botanical forest rest-stop', () => {
  it('renders theme-adaptive 3-column layout, watermark, resting Marten, links, and direct palette switcher', () => {
    const html = renderToStaticMarkup(<SiteFooter signedIn={false} showTheme={true} />);

    expect(html).toContain('footer-botanical-surface');
    expect(html).toContain('PYNEATH');
    expect(html).toContain('Lịch ngày linh hoạt. Thói quen bất biến.');
    expect(html).toContain('marten-mascot--rest');
    expect(html).toContain('Riêng tư &amp; kiểm soát hoàn toàn');
    expect(html).toContain('href="#how-it-works"');
    expect(html).toContain('href="#experience"');
    expect(html).toContain('href="#before-you-start"');
    expect(html).toContain('href="#register"');
    expect(html).toContain('href="#login"');
    expect(html).toContain('Hệ thống');
    expect(html).toContain('Sáng');
    expect(html).toContain('Tối');
    for (const item of PALETTES) {
      expect(html).toContain(`Chọn bảng màu ${item.name}`);
    }
    expect(html).toContain('Về đầu trang');
  });

  it('switches quick-access account links when signed in', () => {
    const html = renderToStaticMarkup(<SiteFooter signedIn={true} showTheme={false} />);

    expect(html).toContain('href="#return"');
    expect(html).toContain('Mở không gian làm việc');
    expect(html).not.toContain('href="#register"');
    expect(html).not.toContain('Bảng màu chân trang');
  });
});
