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
  it('renders Batch Upload, Auto-Bundle toggle, and Vendor portal header', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <VendorPortalView session={vendorSession} onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Cổng Nhà cung cấp');
    expect(html).toContain('Nộp bộ chứng từ mới (Batch Upload)');
    expect(html).toContain('Auto-Bundle');
    expect(html).toContain('data-testid="vendor-upload-submit"');
    expect(html).toContain('aria-label="Làm mới danh sách hồ sơ"');
  });
});
