import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../../shared/components/ui';
import { AuthView } from './AuthView';

describe('AuthView role restrictions and demo actions', () => {
  it('renders Register tab as student-only while preserving both 1-click Demo buttons', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AuthView mode="register" connectionError="" onRetry={vi.fn()} onSuccess={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Vào Demo Sinh Viên');
    expect(html).toContain('Vào Demo Giảng Viên');
    expect(html).not.toContain('name="role"');
    expect(html).not.toContain('value="instructor"');
  });
});
