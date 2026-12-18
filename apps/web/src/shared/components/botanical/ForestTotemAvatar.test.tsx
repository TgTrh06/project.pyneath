import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ForestTotemAvatar, getTotemLabel } from './ForestTotemAvatar';

describe('ForestTotemAvatar pixel forest animals', () => {
  it('renders deterministic pixel totems and dead state', () => {
    expect(getTotemLabel(0)).toBe('Cú Đêm');
    expect(getTotemLabel(8)).toBe('Cú Đêm');
    expect(getTotemLabel(1)).toBe('Sói Xám');

    const html = renderToStaticMarkup(<ForestTotemAvatar seatIndex={3} dead />);
    expect(html).toContain('data-totem-id="fox"');
    expect(html).toContain('grayscale');
    expect(html).toContain('<svg');
  });
});
