import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ShowcaseView } from './ShowcaseView';

describe('ShowcaseView', () => {
  it('renders standalone #demo heading and evaluation org initializer without legacy jargon', () => {
    const html = renderToStaticMarkup(<ShowcaseView />);
    expect(html).toContain('Bộ Chứng từ Mẫu');
    expect(html).toContain('data-testid="init-eval-org-btn"');
    expect(html).not.toMatch(/PixelGrass|VIN-02|cờ vua/i);
  });
});
