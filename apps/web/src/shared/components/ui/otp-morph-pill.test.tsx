import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OtpMorphPill } from './otp-morph-pill';

describe('OtpMorphPill morphing 6-digit verification component', () => {
  it('renders collapsed trigger pill state with accessible label', () => {
    const html = renderToStaticMarkup(
      <OtpMorphPill status="collapsed" surface="forest" onComplete={vi.fn()} />,
    );

    expect(html).toContain('data-status="collapsed"');
    expect(html).toContain('data-testid="otp-trigger-btn"');
    expect(html).toContain('Nhập mã 6 số');
  });

  it('renders 6 numeric accessible OTP cells with one-time-code autocomplete on first slot', () => {
    const html = renderToStaticMarkup(
      <OtpMorphPill status="input" surface="forest" onComplete={vi.fn()} />,
    );

    expect(html).toContain('data-status="input"');
    expect(html).toContain('autoComplete="one-time-code"');
    for (let i = 0; i < 6; i += 1) {
      expect(html).toContain(`data-testid="otp-cell-${i}"`);
      expect(html).toContain(`Chữ số thứ ${i + 1} trên 6`);
    }
  });

  it('renders verifying, error, and verified states cleanly on both forest and auto surfaces', () => {
    const verifyingHtml = renderToStaticMarkup(
      <OtpMorphPill status="verifying" surface="forest" onComplete={vi.fn()} />,
    );
    expect(verifyingHtml).toContain('data-testid="otp-verifying-pill"');
    expect(verifyingHtml).toContain('Đang xác thực…');

    const errorHtml = renderToStaticMarkup(
      <OtpMorphPill status="error" surface="auto" onComplete={vi.fn()} />,
    );
    expect(errorHtml).toContain('data-status="error"');
    expect(errorHtml).toContain('bg-rose-soft');

    const verifiedHtml = renderToStaticMarkup(
      <OtpMorphPill status="verified" surface="forest" onComplete={vi.fn()} />,
    );
    expect(verifiedHtml).toContain('data-testid="otp-verified-pill"');
    expect(verifiedHtml).toContain('Đã xác thực');
  });
});
