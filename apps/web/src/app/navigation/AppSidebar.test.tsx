import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../../shared/auth/auth';
import { TooltipProvider } from '../../shared/components/ui';
import { PublicStageShell } from '../PublicStageShell';
import { getNavigationItemsForRole } from '../router';
import { AppSidebar } from './AppSidebar';

const adminSession: AuthSession = {
  subject: '12345678-1234-4234-8234-123456789abc',
  email: 'admin@verune.vn',
  fullName: 'Quản trị viên',
  role: 'admin',
  organizationId: '22345678-1234-4234-8234-123456789abc',
  organizationName: 'Verune Corp',
  vendorId: null,
};

describe('AppSidebar & PublicStageShell Ocean Teal craft', () => {
  it('renders left Aqua Teal accent bar on active sidebar tab and gradient hairline group titles', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AppSidebar
          session={adminSession}
          items={getNavigationItemsForRole('admin')}
          route={{ view: 'users' }}
          compact={false}
          toggle={vi.fn()}
          navigate={vi.fn()}
        />
      </TooltipProvider>,
    );

    expect(html).toContain('data-sidebar-active-pill="true"');
    expect(html).toContain('data-sidebar-accent-bar="true"');
    expect(html).toContain('data-sidebar-group-heading="true"');
    expect(html).toContain('Vận hành');
    expect(html).toContain('Kiểm soát &amp; Báo cáo');
    expect(html).toContain('Quản trị');
  });

  it('renders PublicStageShell with persistent Ocean Teal backdrop across login and demo views', () => {
    const loginHtml = renderToStaticMarkup(
      <PublicStageShell view="login" direction={1}>
        <div>Login content</div>
      </PublicStageShell>,
    );
    expect(loginHtml).toContain('data-testid="public-stage-shell"');
    expect(loginHtml).toContain('data-stage-view="login"');
    expect(loginHtml).toContain('/login-stage-vero.webp');
    expect(loginHtml).toContain('Login content');

    const demoHtml = renderToStaticMarkup(
      <PublicStageShell view="demo" direction={-1}>
        <div>Demo content</div>
      </PublicStageShell>,
    );
    expect(demoHtml).toContain('data-stage-view="demo"');
    expect(demoHtml).toContain('Demo content');
  });
});
