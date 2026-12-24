import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ShowcaseView } from './ShowcaseView';

describe('ShowcaseView (#demo sandbox)', () => {
  it('renders standalone OCR & Fraud Shield sandbox heading and sample grid', () => {
    const html = renderToStaticMarkup(<ShowcaseView signedIn={false} />);
    expect(html).toContain('Trải nghiệm trực tiếp OCR 8 trường &amp; Fraud Shield');
    expect(html).toContain('data-testid="demo-samples-grid"');
    expect(html).toContain('Đăng nhập doanh nghiệp');
    expect(html).not.toMatch(/PixelGrass|VIN-02|cờ vua/i);
  });
});
