import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../../shared/components/ui';
import { AuthView } from './AuthView';

describe('AuthView B2B organization registration and pure login', () => {
  it('renders the enterprise step without requesting administrator credentials yet', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AuthView mode="register" connectionError="" onRetry={vi.fn()} onSuccess={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Đăng ký doanh nghiệp');
    expect(html).toContain('name="organizationName"');
    expect(html).toContain('name="taxCode"');
    expect(html).not.toContain('name="fullName"');
    expect(html).not.toContain('name="email"');
    expect(html).not.toContain('name="password"');
  });

  it('renders Login tab with pure Email/Password and zero demo or guest shortcuts', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AuthView mode="login" connectionError="" onRetry={vi.fn()} onSuccess={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Đăng nhập Verune');
    expect(html).toContain('name="email"');
    expect(html).toContain('name="password"');
    expect(html).not.toContain('quick-demo-details');
    expect(html).not.toContain('demo-student-btn');
    expect(html).not.toContain('open-guest-mode-btn');
  });
});
