import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../../shared/components/ui';
import { AuthView } from './AuthView';

describe('AuthView single-enterprise login', () => {
  it('renders pure enterprise login form with demo sandbox link and zero registration tabs', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AuthView connectionError="" onRetry={vi.fn()} onSuccess={vi.fn()} onNavigate={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Đăng nhập Verune');
    expect(html).toContain('name="email"');
    expect(html).toContain('name="password"');
    expect(html).toContain('Trải nghiệm OCR &amp; Fraud Shield (Demo)');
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
