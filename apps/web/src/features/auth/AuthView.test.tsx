import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AuthView } from './AuthView';

describe('AuthView Dark Forest split glass showcase & Hybrid OTP login', () => {
  it('renders Dark Forest Vero stage, Vero logo lockup, accessible login form, forgot-password CTA, demo CTA, and zero registration tabs', () => {
    const html = renderToStaticMarkup(
      <AuthView connectionError="" onRetry={vi.fn()} onSuccess={vi.fn()} onNavigate={vi.fn()} />,
    );

    expect(html).toContain('/login-stage-vero.webp');
    expect(html).toContain('Đăng nhập Verune');
    expect(html).toContain('Đối chiếu hóa đơn tự động');
    expect(html).toContain('data-brand="vero-icon"');
    expect(html).toContain('data-brand="wordmark"');
    expect(html).toContain('name="email"');
    expect(html).toContain('name="password"');
    expect(html).toContain('data-testid="forgot-password-btn"');
    expect(html).toContain('Quên mật khẩu?');
    expect(html).toContain('data-testid="landing-demo-cta"');
    expect(html).toContain('data-auth-tv-window="true"');
    expect(html).toContain('max-w-[1260px]');
    expect(html).toContain('Đối chiếu 8 trường NĐ123');
    expect(html).toContain('Fraud Shield 5 luật');
    expect(html).toContain('Audit Chain SHA-256');
    expect(html).not.toContain('Cổng doanh nghiệp');
    expect(html).not.toContain('Đăng ký doanh nghiệp');
    expect(html).not.toContain('name="organizationName"');
  });

  it('displays connection error and retry button when provided', () => {
    const html = renderToStaticMarkup(
      <AuthView
        connectionError="Chưa thể kết nối dịch vụ tài khoản."
        onRetry={vi.fn()}
        onSuccess={vi.fn()}
      />,
    );

    expect(html).toContain('Chưa thể kết nối dịch vụ tài khoản.');
    expect(html).toContain('Thử kết nối lại');
  });
});
