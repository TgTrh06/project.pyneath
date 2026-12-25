import {
  ArrowRight,
  CheckCircle2,
  FileCode2,
  FlaskConical,
  Keyboard,
  ShieldAlert,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { Badge, Button, Card } from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { useI18n } from '../../shared/i18n';

const DECREE_123_FIELDS = [
  {
    code: '01',
    nameVi: 'Số hóa đơn (SHDon)',
    nameEn: 'Invoice Number (SHDon)',
    specVi: 'Tối đa 8 chữ số liên tục, không chứa ký tự đặc biệt; kiểm tra trùng lặp theo MST người bán.',
    specEn: 'Up to 8 consecutive digits without symbols; checked for duplicates per seller Tax ID.',
  },
  {
    code: '02',
    nameVi: 'Ký hiệu mẫu số & Ký hiệu hóa đơn (KHMSSHD / KHHDon)',
    nameEn: 'Template & Series Code (KHMSSHD / KHHDon)',
    specVi: 'Định dạng chuẩn NĐ123/2020 (ví dụ: 1C26TAA) phản ánh loại hóa đơn và năm lập.',
    specEn: 'Standard Decree 123 format (e.g., 1C26TAA) encoding invoice type and issue year.',
  },
  {
    code: '03',
    nameVi: 'Ngày lập hóa đơn (NLap)',
    nameEn: 'Invoice Issue Date (NLap)',
    specVi: 'Chuẩn YYYY-MM-DD; Fraud Shield tự động chặn hóa đơn ghi ngày tương lai hoặc lệch kỳ kê khai.',
    specEn: 'ISO YYYY-MM-DD format; Fraud Shield flags future-dated or stale invoices automatically.',
  },
  {
    code: '04',
    nameVi: 'Mã số thuế người bán (NBan/MST)',
    nameEn: 'Seller Tax ID (NBan/MST)',
    specVi: '10 hoặc 13 chữ số; đối chiếu tự động với danh mục Nhà cung cấp và danh sách rủi ro Watchlist.',
    specEn: '10 or 13 digits; validated via mod-11 checksum and matched against the Vendor Watchlist.',
  },
  {
    code: '05',
    nameVi: 'Mã số thuế người mua (NMua/MST)',
    nameEn: 'Buyer Tax ID (NMua/MST)',
    specVi: 'Phải khớp tuyệt đối với MST doanh nghiệp đã cấu hình trong mục Cài đặt → Doanh nghiệp.',
    specEn: 'Must strictly match your company Tax ID configured under Settings → Enterprise & System.',
  },
  {
    code: '06',
    nameVi: 'Tổng tiền trước thuế (TgTCThue)',
    nameEn: 'Subtotal Before VAT (TgTCThue)',
    specVi: 'Đối chiếu với số tiền dự kiến trên khoản chi và kiểm tra tổng cộng dòng hàng hóa.',
    specEn: 'Reconciled against expected expense subtotal and line-item totals.',
  },
  {
    code: '07',
    nameVi: 'Tiền thuế GTGT (TgTThue)',
    nameEn: 'Input VAT Amount (TgTThue)',
    specVi: 'Kiểm tra khớp thuế suất (0%, 5%, 8%, 10%) và phục vụ xuất Bảng kê GTGT đầu vào CSV.',
    specEn: 'Verifies tax rate compliance (0%, 5%, 8%, 10%) and feeds the Input VAT Ledger CSV export.',
  },
  {
    code: '08',
    nameVi: 'Tổng tiền thanh toán (TgTTTBSo)',
    nameEn: 'Grand Total Payable (TgTTTBSo)',
    specVi: 'Kiểm tra đẳng thức TgTCThue + TgTThue = TgTTTBSo với sai số cho phép theo ngưỡng OCR.',
    specEn: 'Validates Subtotal + VAT = Grand Total within your configured tolerance threshold.',
  },
] as const;

const FRAUD_SHIELD_RULES = [
  {
    code: 'FS-01',
    titleVi: 'MST người bán thuộc danh sách rủi ro (Watchlist)',
    titleEn: 'Seller Tax ID flagged on Risk Watchlist',
    severity: 'destructive' as const,
    severityVi: 'Nghiêm trọng',
    severityEn: 'Critical',
    detailVi: 'Cảnh báo đỏ ngay lập tức khi MST người bán nằm trong danh sách theo dõi rủi ro thuế hoặc bỏ địa chỉ kinh doanh.',
    detailEn: 'Immediate critical alert whenever a seller Tax ID matches your internal high-risk watchlist.',
  },
  {
    code: 'FS-02',
    titleVi: 'Trùng hóa đơn hoặc trùng băm tệp SHA-256',
    titleEn: 'Duplicate Invoice Key or File SHA-256 Hash',
    severity: 'destructive' as const,
    severityVi: 'Nghiêm trọng',
    severityEn: 'Critical',
    detailVi: 'Chặn thanh toán trùng khi phát hiện cùng số hóa đơn + ký hiệu + MST hoặc tệp đã từng nộp ở khoản chi khác.',
    detailEn: 'Prevents double payment when an identical invoice key or binary file hash already exists on another expense.',
  },
  {
    code: 'FS-03',
    titleVi: 'MST người bán sai chữ số kiểm tra mod-11',
    titleEn: 'Invalid Vietnam Tax ID (Mod-11 Checksum)',
    severity: 'destructive' as const,
    severityVi: 'Mức cao',
    severityEn: 'High',
    detailVi: 'Kiểm định toán học cấu trúc 10 chữ số và mã chi nhánh (-001..) theo chuẩn Tổng cục Thuế.',
    detailEn: 'Validates 10-digit checksum and branch suffix (-001..) against the General Department of Taxation formula.',
  },
  {
    code: 'FS-04',
    titleVi: 'Sai lệch đẳng thức Tiền trước thuế + GTGT ≠ Tổng tiền',
    titleEn: 'Arithmetic Mismatch (Subtotal + VAT ≠ Total)',
    severity: 'destructive' as const,
    severityVi: 'Mức cao',
    severityEn: 'High',
    detailVi: 'Tự động phát hiện chỉnh sửa số liệu hoặc lỗi cộng thuế vượt quá dung sai làm tròn ±2 VND.',
    detailEn: 'Flags tampering or calculation errors whenever Subtotal + VAT diverges from Total beyond ±2 VND.',
  },
  {
    code: 'FS-05',
    titleVi: 'Hóa đơn XML thiếu chữ ký số hợp lệ (<DSCKS>)',
    titleEn: 'Missing XML Digital Signature (<DSCKS>)',
    severity: 'chestnut' as const,
    severityVi: 'Mức cao',
    severityEn: 'High',
    detailVi: 'Cảnh báo khi tệp hóa đơn điện tử XML thiếu chữ ký số bên bán hoặc chữ ký không hợp lệ theo NĐ123/TT78.',
    detailEn: 'Alerts when an e-invoice XML lacks a seller/tax-authority digital signature required under Decree 123.',
  },
] as const;

const SHORTCUTS = [
  {
    keys: 'Ctrl + K',
    descVi: 'Mở bảng tìm kiếm nhanh mã chi phí, NCC, trang chức năng và tác vụ',
    descEn: 'Open Quick Jump palette for expenses, vendors, pages & actions',
  },
  {
    keys: '↑ / ↓ · Enter',
    descVi: 'Di chuyển và mở mục ngay lập tức trong bảng tìm kiếm nhanh',
    descEn: 'Move selection and jump immediately inside Quick Jump',
  },
  {
    keys: 'Esc',
    descVi: 'Đóng hộp thoại, bộ lọc hoặc cửa sổ tìm kiếm nhanh',
    descEn: 'Close active dialogs, popovers or Command Palette',
  },
  {
    keys: 'Ctrl + V (OTP)',
    descVi: 'Dán thẳng mã xác thực 6 chữ số khi khôi phục mật khẩu',
    descEn: 'Paste a full 6-digit verification code during password recovery',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    roleVi: 'Kế toán / QTV',
    roleEn: 'Accountant / Admin',
    labelVi: 'Tạo khoản chi phí & gán nhà cung cấp kèm số tiền dự kiến.',
    labelEn: 'Create an expense record and assign a vendor with expected totals.',
  },
  {
    step: '02',
    roleVi: 'Nhà cung cấp',
    roleEn: 'Vendor',
    labelVi: 'Tải lên hóa đơn điện tử XML (ưu tiên) hoặc PDF/PNG trên cổng đối tác.',
    labelEn: 'Upload Decree 123 e-invoice XML (preferred) or PDF/PNG via Partner Portal.',
  },
  {
    step: '03',
    roleVi: 'AI OCR & Shield',
    roleEn: 'AI OCR & Shield',
    labelVi: 'Trích xuất tự động 8 trường NĐ123 và quét 5 luật gian lận Fraud Shield.',
    labelEn: 'Automatically extract 8 Decree 123 fields and run all 5 Fraud Shield checks.',
  },
  {
    step: '04',
    roleVi: 'Kế toán',
    roleEn: 'Accountant',
    labelVi: 'Rà soát chênh lệch tại Hàng đợi rà soát và gửi đề xuất phê duyệt.',
    labelEn: 'Resolve any variances in Review Queue and submit payout proposals.',
  },
  {
    step: '05',
    roleVi: 'Quản trị viên',
    roleEn: 'Admin',
    labelVi: 'Phê duyệt thanh toán và niêm phong dấu vết vào Audit Chain SHA-256.',
    labelEn: 'Approve disbursement and seal immutable evidence in the SHA-256 Audit Chain.',
  },
] as const;

export function GuidePage({
  session,
  onNavigate,
}: {
  session: AuthSession;
  onNavigate: (hash: string) => void;
}) {
  const { bi } = useI18n();
  const isVendor = session.role === 'vendor';

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="guide"
        title={bi('Hướng dẫn & Chuẩn NĐ123', 'Guide & Decree 123 Standard')}
        subtitle={bi(
          'Quy chuẩn đối chiếu 8 trường hóa đơn điện tử, 5 luật Fraud Shield và phím tắt vận hành nhanh',
          'Reference for 8 mandatory e-invoice fields, 5 Fraud Shield rules, workflow steps & shortcuts',
        )}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate(isVendor ? 'vendor-submit' : 'expenses?new=1')}
            >
              <span>{isVendor ? bi('Nộp hóa đơn ngay', 'Submit Invoice Now') : bi('Tạo khoản chi mới', 'New Expense')}</span>
              <ArrowRight className="size-3.5" />
            </Button>
            <Button size="sm" onClick={() => onNavigate('demo')}>
              <FlaskConical className="size-3.5" />
              <span>{bi('Mở Sandbox OCR', 'Open OCR Sandbox')}</span>
            </Button>
          </>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="p-5 lg:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCode2 className="size-4 text-emerald" aria-hidden="true" />
                <h2 className="m-0 text-[15px] font-semibold text-foreground">
                  {bi('8 trường bắt buộc theo Nghị định 123/2020/NĐ-CP', '8 Mandatory Fields (Decree 123/2020/ND-CP)')}
                </h2>
              </div>
              <Badge variant="success">{bi('Ưu tiên tệp XML', 'XML Preferred')}</Badge>
            </div>
            <p className="mt-0 mb-4 text-[13px] leading-relaxed text-muted-foreground">
              {bi(
                'Tệp hóa đơn điện tử định dạng .xml đạt độ chính xác trích xuất 100% trong dưới 1 giây; định dạng .pdf / .png / .jpg được phân tích bằng AI Vision OCR.',
                'Native .xml e-invoices parse with 100% accuracy in under 1 second; .pdf / .png / .jpg documents are processed through AI Vision OCR.',
              )}
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {DECREE_123_FIELDS.map(field => (
                <div
                  key={field.code}
                  className="rounded-xl border border-border/80 bg-muted/25 p-3 transition-colors hover:border-emerald/35 hover:bg-muted/45"
                >
                  <div className="flex items-center gap-2">
                    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-emerald/12 font-mono text-[11px] font-semibold text-emerald">
                      {field.code}
                    </span>
                    <p className="m-0 text-[13px] font-semibold text-foreground">{bi(field.nameVi, field.nameEn)}</p>
                  </div>
                  <p className="m-0 mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
                    {bi(field.specVi, field.specEn)}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 lg:col-span-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="size-4 text-[#c82d3e] dark:text-[#ff8590]" aria-hidden="true" />
                <h2 className="m-0 text-[15px] font-semibold text-foreground">
                  {bi('5 luật bảo vệ Fraud Shield', '5 Always-On Fraud Shield Rules')}
                </h2>
              </div>
              <Badge variant="destructive">{bi('Luôn kích hoạt', 'Always Active')}</Badge>
            </div>
            <div className="space-y-2.5">
              {FRAUD_SHIELD_RULES.map(rule => (
                <div key={rule.code} className="rounded-xl border border-border/80 bg-background/70 px-3.5 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="m-0 text-[13px] font-semibold text-foreground">
                      <span className="mr-1.5 font-mono text-[11.5px] text-muted-foreground">{rule.code}</span>
                      {bi(rule.titleVi, rule.titleEn)}
                    </p>
                    <Badge variant={rule.severity} className="shrink-0">
                      {bi(rule.severityVi, rule.severityEn)}
                    </Badge>
                  </div>
                  <p className="m-0 mt-1 text-[12px] leading-relaxed text-muted-foreground">
                    {bi(rule.detailVi, rule.detailEn)}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="p-5 lg:col-span-7">
            <div className="mb-4 flex items-center gap-2">
              <Workflow className="size-4 text-[#4361ee] dark:text-[#8fa8ff]" aria-hidden="true" />
              <h2 className="m-0 text-[15px] font-semibold text-foreground">
                {bi('Quy trình kiểm soát chi phí 5 bước khép kín', 'Closed-Loop 5-Step Spend Control Workflow')}
              </h2>
            </div>
            <ol className="m-0 grid list-none gap-2.5 p-0">
              {WORKFLOW_STEPS.map(item => (
                <li
                  key={item.step}
                  className="flex items-start gap-3 rounded-xl border border-border/75 bg-muted/20 px-3.5 py-2.5"
                >
                  <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0c2b30] font-mono text-[11px] font-semibold text-[#7ce4ee]">
                    {item.step}
                  </span>
                  <div className="min-w-0">
                    <p className="m-0 text-[12px] font-semibold text-emerald">{bi(item.roleVi, item.roleEn)}</p>
                    <p className="m-0 mt-0.5 text-[13px] text-foreground">{bi(item.labelVi, item.labelEn)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <Card className="flex flex-col justify-between p-5 lg:col-span-5">
            <div>
              <div className="mb-4 flex items-center gap-2">
                <Keyboard className="size-4 text-[#b46d0a] dark:text-[#f2be6b]" aria-hidden="true" />
                <h2 className="m-0 text-[15px] font-semibold text-foreground">
                  {bi('Phím tắt & Mẹo thao tác', 'Keyboard Shortcuts & Tips')}
                </h2>
              </div>
              <div className="space-y-2.5">
                {SHORTCUTS.map(item => (
                  <div
                    key={item.keys}
                    className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5 last:border-b-0 last:pb-0"
                  >
                    <span className="text-[13px] text-muted-foreground">{bi(item.descVi, item.descEn)}</span>
                    <kbd className="shrink-0 rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[11.5px] font-medium text-foreground">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-emerald/25 bg-emerald/8 px-3.5 py-3 text-[12.5px] text-foreground">
              <ShieldCheck className="size-4 shrink-0 text-emerald" aria-hidden="true" />
              <span>
                {bi(
                  'Mọi thao tác phê duyệt đều được nối chuỗi băm SHA-256 chống sửa xóa tại Nhật ký kiểm toán.',
                  'Every approval action is sealed in a tamper-evident SHA-256 hash chain inside Audit Log.',
                )}
              </span>
            </div>
          </Card>
        </div>

        <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
          <CheckCircle2 className="size-4 text-emerald" aria-hidden="true" />
          <span>
            {bi(
              'Áp dụng đồng nhất cho Quản trị viên, Kế toán và Nhà cung cấp trong hệ sinh thái Verune.',
              'Applied consistently across Admin, Accountant, and Vendor roles within Verune.',
            )}
          </span>
        </div>
      </div>
    </section>
  );
}
