import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ShowcaseView } from './ShowcaseView';

describe('ShowcaseView (#demo sandbox & demo account provisioner)', () => {
  it('renders sandbox creation CTA, Vero logo lockup, loading skeletons, and sample grid', () => {
    const html = renderToStaticMarkup(<ShowcaseView signedIn={false} />);
    expect(html).toContain('Tạo tài khoản Demo &amp; Thử nghiệm OCR 8 trường');
    expect(html).toContain('data-testid="create-demo-sandbox-btn"');
    expect(html).toContain('data-testid="demo-samples-grid"');
    expect(html).toContain('data-brand="vero-icon"');
    expect(html).toContain('skeleton-shimmer');
    expect(html).toContain('Đăng nhập doanh nghiệp');
    expect(html).not.toMatch(/PixelGrass|VIN-02|cờ vua/i);
  });
});
