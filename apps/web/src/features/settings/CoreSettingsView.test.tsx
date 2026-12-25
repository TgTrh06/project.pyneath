import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../../shared/auth/auth';
import { LanguageControl, setLocale } from '../../shared/i18n';
import { CoreSettingsView } from './CoreSettingsView';

const adminSession: AuthSession = {
  subject: '12345678-1234-4234-8234-123456789abc',
  email: 'admin.6695cc@demo.verune.vn',
  fullName: 'Quản trị viên doanh nghiệp',
  role: 'admin',
  organizationId: '22345678-1234-4234-8234-123456789abc',
  organizationName: 'Verune Demo Corp #6695CC',
  vendorId: null,
};

const accountantSession: AuthSession = {
  ...adminSession,
  subject: '12345678-1234-4234-8234-123456789abd',
  email: 'ketoan@demo.verune.vn',
  fullName: 'Nguyễn Minh Anh',
  role: 'accountant',
};

const vendorSession: AuthSession = {
  ...adminSession,
  subject: '12345678-1234-4234-8234-123456789abe',
  email: 'ncc@demo.verune.vn',
  fullName: 'Nhà cung cấp A',
  role: 'vendor',
  vendorId: '32345678-1234-4234-8234-123456789abc',
};

describe('CoreSettingsView vertical folder tabs', () => {
  afterEach(() => {
    setLocale('vi');
  });

  it('renders 5 vertical folder tabs with groups for Admin', () => {
    const html = renderToStaticMarkup(
      <CoreSettingsView session={adminSession} onNotice={vi.fn()} />,
    );
    expect(html).toContain('data-vertical-folder-tabs-card="true"');
    expect(html).toContain('aria-orientation="vertical"');
    expect(html).toContain('Cá nhân');
    expect(html).toContain('Doanh nghiệp');
    expect(html).toContain('data-testid="settings-tab-account"');
    expect(html).toContain('data-testid="settings-tab-appearance"');
    expect(html).toContain('data-testid="settings-tab-enterprise"');
    expect(html).toContain('data-testid="settings-tab-ocr"');
    expect(html).toContain('data-testid="settings-tab-api"');
  });

  it('renders 4 vertical folder tabs for Accountant (hiding API Integration)', () => {
    const html = renderToStaticMarkup(
      <CoreSettingsView session={accountantSession} onNotice={vi.fn()} />,
    );
    expect(html).toContain('data-testid="settings-tab-account"');
    expect(html).toContain('data-testid="settings-tab-appearance"');
    expect(html).toContain('data-testid="settings-tab-enterprise"');
    expect(html).toContain('data-testid="settings-tab-ocr"');
    expect(html).not.toContain('data-testid="settings-tab-api"');
  });

  it('renders 2 vertical folder tabs for Vendor (personal tabs only)', () => {
    const html = renderToStaticMarkup(
      <CoreSettingsView session={vendorSession} onNotice={vi.fn()} />,
    );
    expect(html).toContain('data-testid="settings-tab-account"');
    expect(html).toContain('data-testid="settings-tab-appearance"');
    expect(html).not.toContain('data-testid="settings-tab-enterprise"');
    expect(html).not.toContain('data-testid="settings-tab-ocr"');
    expect(html).not.toContain('data-testid="settings-tab-api"');
  });

  it('renders sliding LanguageControl variants cleanly', () => {
    const html = renderToStaticMarkup(
      <div>
        <LanguageControl variant="compact" />
        <LanguageControl variant="segmented" />
        <LanguageControl variant="glass" />
      </div>,
    );
    expect(html).toContain('Tiếng Việt');
    expect(html).toContain('English');
  });
});
