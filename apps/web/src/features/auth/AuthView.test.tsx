import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../../shared/components/ui';
import { AuthView } from './AuthView';

describe('AuthView B2B organization registration and pure login', () => {
  it('renders Register tab with organizationName, taxCode, fullName, email, password', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AuthView mode="register" connectionError="" onRetry={vi.fn()} onSuccess={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Đăng ký Doanh nghiệp &amp; Quản trị viên');
    expect(html).toContain('name="organizationName"');
    expect(html).toContain('name="taxCode"');
    expect(html).toContain('name="fullName"');
    expect(html).toContain('name="email"');
    expect(html).toContain('name="password"');
  });

  it('renders Login tab with pure Email/Password and zero demo or guest shortcuts', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AuthView mode="login" connectionError="" onRetry={vi.fn()} onSuccess={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Đăng nhập Pyneath');
    expect(html).toContain('name="email"');
    expect(html).toContain('name="password"');
    expect(html).not.toContain('quick-demo-details');
    expect(html).not.toContain('demo-student-btn');
    expect(html).not.toContain('open-guest-mode-btn');
  });
});
