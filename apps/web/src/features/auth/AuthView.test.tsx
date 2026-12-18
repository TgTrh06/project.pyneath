import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../../shared/components/ui';
import { AuthView } from './AuthView';

describe('AuthView role restrictions and collapsible quick demo access', () => {
  it('renders Register tab locked to student with zero role input or demo overload', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AuthView mode="register" connectionError="" onRetry={vi.fn()} onSuccess={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Tạo tài khoản học viên');
    expect(html).not.toContain('name="role"');
    expect(html).not.toContain('value="instructor"');
    expect(html).not.toContain('VIN-02');
  });

  it('renders subtle collapsible quick-demo-details at bottom of Login tab', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AuthView mode="login" connectionError="" onRetry={vi.fn()} onSuccess={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('data-testid="quick-demo-details"');
    expect(html).toContain('Trải nghiệm nhanh không cần tài khoản');
    expect(html).toContain('data-testid="demo-student-btn"');
    expect(html).toContain('data-testid="demo-instructor-btn"');
    expect(html).toContain('data-testid="open-guest-mode-btn"');
  });
});
