import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../../shared/auth/auth';
import { TooltipProvider } from '../../shared/components/ui';
import { VendorPortalView } from './VendorPortalView';

const vendorSession: AuthSession = {
  subject: '12345678-1234-1234-1234-123456789abc',
  email: 'vendor@supplier.vn',
  fullName: 'Đại diện NCC',
  role: 'vendor',
  organizationId: '22345678-1234-1234-1234-123456789abc',
  organizationName: 'Công ty Pyneath',
  vendorId: '32345678-1234-1234-1234-123456789abc',
};

describe('VendorPortalView', () => {
  it('renders bundles list by default with refresh control', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <VendorPortalView session={vendorSession} section="bundles" onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Hồ sơ đã nộp');
    expect(html).toContain('aria-label="Làm mới danh sách hồ sơ"');
  });

  it('renders Batch Upload and Auto-Bundle toggle on upload section', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <VendorPortalView session={vendorSession} section="upload" onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Nộp chứng từ mới');
    expect(html).toContain('Auto-Bundle');
    expect(html).toContain('data-testid="vendor-upload-submit"');
  });
});
