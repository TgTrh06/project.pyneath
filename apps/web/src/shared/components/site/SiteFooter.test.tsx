import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SiteFooter } from './SiteFooter';

describe('SiteFooter botanical Werewolf rest-stop', () => {
  it('renders Marten fair-play & ACL card, grass back-to-top button, and zero old productivity copy', () => {
    const html = renderToStaticMarkup(<SiteFooter />);

    expect(html).toContain('footer-botanical-surface');
    expect(html).toContain('Đêm xuống ẩn danh. Ngày lên suy luận.');
    expect(html).toContain('marten-mascot--rest');
    expect(html).toContain('data-testid="footer-marten-card"');
    expect(html).toContain('Luật chơi tất định &amp; bảo mật tuyệt đối');
    expect(html).toContain('data-testid="footer-grass-top-button"');
    expect(html).toContain('aria-label="Về đầu trang"');
    expect(html).toContain('pixel-grass-tuft');

    expect(html).not.toContain('Hoàn tác 1 chạm');
    expect(html).not.toContain('Vào ứng dụng');
    expect(html).not.toContain('Pomodoro');
  });
});
