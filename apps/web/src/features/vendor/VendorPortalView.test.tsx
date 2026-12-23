import type { ReconciliationBundleDetail } from '@pyneath/contracts';
import { VendorBundleDetailPage } from './VendorBundleDetailPage';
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

  it('offers upload and camera capture, with confirmation only after checking groups', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <VendorPortalView session={vendorSession} section="upload" onNotice={vi.fn()} />
      </TooltipProvider>,
    );

    expect(html).toContain('Nộp chứng từ mới');
    expect(html).toContain('data-testid="vendor-upload-files"');
    expect(html).toContain('Chụp ảnh chứng từ');
    expect(html).not.toContain('Thiết lập thủ công');
    expect(html).not.toContain('data-testid="vendor-upload-submit"');
  });
});

it('vendor redaction of internal findings must not produce a clean-success message', () => {
  const detail = {id:'fixture',bundleCode:'HS-001',version:1,status:'fraud_flagged',riskLevel:'high',documents:[],lineItems:[],clarifications:[],
    matchResult:{overallStatus:'fraud_blocked',fraudFindings:[],discrepancies:[],threeWaySummary:{}}} as unknown as ReconciliationBundleDetail;
  const html=renderToStaticMarkup(<TooltipProvider><VendorBundleDetailPage detail={detail} loading={false} error="" onBack={vi.fn()} onResubmit={vi.fn()} onRefresh={vi.fn()} onNotice={vi.fn()}/></TooltipProvider>);
  expect(html).toContain('Đang xác minh thông tin');
  expect(html).not.toContain('Không phát hiện sai lệch hoặc dấu hiệu bất thường nào.');
});
