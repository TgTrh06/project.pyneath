import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../../shared/components/ui';
import { AuthView } from './AuthView';

describe('AuthView stylized mini-landing & single-enterprise login', () => {
  it('renders mini-landing Forest showcase with Vero logo lockup, login form, demo CTA, and zero registration tabs', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AuthView connectionError="" onRetry={vi.fn()} onSuccess={vi.fn()} onNavigate={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Đối chiếu hóa đơn tự động');
    expect(html).toContain('Đăng nhập Verune');
    expect(html).toContain('data-brand="vero-icon"');
    expect(html).toContain('data-brand="wordmark"');
    expect(html).toContain('name="email"');
    expect(html).toContain('name="password"');
    expect(html).toContain('data-testid="landing-demo-cta"');
    expect(html).not.toContain('Đăng ký doanh nghiệp');
    expect(html).not.toContain('name="organizationName"');
  });

  it('displays connection error and retry button when provided', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AuthView
          connectionError="Chưa thể kết nối dịch vụ tài khoản."
          onRetry={vi.fn()}
          onSuccess={vi.fn()}
        />
      </TooltipProvider>,
    );

    expect(html).toContain('Chưa thể kết nối dịch vụ tài khoản.');
    expect(html).toContain('Thử kết nối lại');
  });
});
