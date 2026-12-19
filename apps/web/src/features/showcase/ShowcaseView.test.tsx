import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../../shared/components/ui';
import { ShowcaseView } from './ShowcaseView';

describe('ShowcaseView (/demo)', () => {
  it('renders evaluation org initializer button, login link, and scenario section cleanly', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <ShowcaseView signedIn={false} onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Trải nghiệm Bộ Chứng từ Mẫu');
    expect(html).toContain('data-testid="init-eval-org-btn"');
    expect(html).toContain('Khởi tạo Tổ chức Đánh giá');
    expect(html).toContain('href="#login"');
    expect(html).toContain('6 Kịch bản Chứng từ Thực tế');
  });
});
