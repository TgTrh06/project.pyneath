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

const DECREE_123_FIELDS = [
  {
    code: '01',
    name: 'Số hóa đơn (SHDon)',
    spec: 'Tối đa 8 chữ số liên tục, không chứa ký tự đặc biệt; kiểm tra trùng lặp theo MST người bán.',
  },
  {
    code: '02',
    name: 'Ký hiệu mẫu số & Ký hiệu hóa đơn (KHMSSHD / KHHDon)',
    spec: 'Định dạng chuẩn NĐ123/2020 (ví dụ: 1C26TAA) phản ánh loại hóa đơn và năm lập.',
  },
  {
    code: '03',
    name: 'Ngày lập hóa đơn (NLap)',
    spec: 'Chuẩn YYYY-MM-DD; Fraud Shield tự động chặn hóa đơn ghi ngày tương lai hoặc lệch kỳ kê khai.',
  },
  {
    code: '04',
    name: 'Mã số thuế người bán (NBan/MST)',
    spec: '10 hoặc 13 chữ số; đối chiếu tự động với danh mục Nhà cung cấp và danh sách rủi ro Watchlist.',
  },
  {
    code: '05',
    name: 'Mã số thuế người mua (NMua/MST)',
    spec: 'Phải khớp tuyệt đối với MST doanh nghiệp đã cấu hình trong mục Cài đặt → Doanh nghiệp.',
  },
  {
    code: '06',
    name: 'Tổng tiền trước thuế (TgTCThue)',
    spec: 'Đối chiếu với số tiền dự kiến trên khoản chi và kiểm tra tổng cộng dòng hàng hóa.',
  },
  {
    code: '07',
    name: 'Tiền thuế GTGT (TgTThue)',
    spec: 'Kiểm tra khớp thuế suất (0%, 5%, 8%, 10%) và phục vụ xuất Bảng kê GTGT đầu vào CSV.',
  },
  {
    code: '08',
    name: 'Tổng tiền thanh toán (TgTTTBSo)',
    spec: 'Kiểm tra đẳng thức TgTCThue + TgTThue = TgTTTBSo với sai số cho phép theo ngưỡng OCR.',
  },
] as const;

const FRAUD_SHIELD_RULES = [
  {
    code: 'FS-01',
    title: 'Nhà cung cấp thuộc danh sách rủi ro (Watchlist)',
    severity: 'destructive' as const,
    severityLabel: 'Cao',
    detail: 'Cảnh báo đỏ ngay lập tức khi MST người bán nằm trong danh sách theo dõi rủi ro thuế hoặc bỏ địa chỉ kinh doanh.',
  },
  {
    code: 'FS-02',
    title: 'Trùng hóa đơn hoặc trùng băm tệp SHA-256',
    severity: 'destructive' as const,
    severityLabel: 'Cao',
    detail: 'Chặn thanh toán trùng khi phát hiện cùng số hóa đơn + MST hoặc tệp XML/PDF đã từng được nộp trước đó.',
  },
  {
    code: 'FS-03',
    title: 'Sai lệch đẳng thức Tiền trước thuế + GTGT ≠ Tổng tiền',
    severity: 'destructive' as const,
    severityLabel: 'Cao',
    detail: 'Tự động đánh dấu lệch dữ liệu khi tổng cộng trên hóa đơn không khớp phép tính toán học.',
  },
  {
    code: 'FS-04',
    title: 'Chênh lệch vượt ngưỡng so với khoản chi dự kiến',
    severity: 'chestnut' as const,
    severityLabel: 'Trung bình',
    detail: 'Phát hiện tổng thanh toán trên hóa đơn vượt quá số tiền dự kiến đã phê duyệt giao cho nhà cung cấp.',
  },
  {
    code: 'FS-05',
    title: 'MST người mua không khớp MST doanh nghiệp',
    severity: 'destructive' as const,
    severityLabel: 'Cao',
    detail: 'Ngăn sai sót kê khai thuế khi hóa đơn xuất nhầm sang pháp nhân hoặc MST khác.',
  },
  {
    code: 'FS-06',
    title: 'Ngày lập hóa đơn bất thường (tương lai / quá kỳ)',
    severity: 'chestnut' as const,
    severityLabel: 'Cảnh báo',
    detail: 'Đánh dấu hóa đơn ghi ngày tương lai hoặc cũ hơn 180 ngày so với ngày hạch toán hiện tại.',
  },
  {
    code: 'FS-07',
    title: 'Độ tin cậy trích xuất OCR thấp / thiếu chữ ký số XML',
    severity: 'pending' as const,
    severityLabel: 'Kiểm tra',
    detail: 'Khuyến nghị Kế toán rà soát thủ công khi ảnh quét mờ hoặc tệp PDF cần xác nhận bổ sung.',
  },
] as const;

const SHORTCUTS = [
  { keys: 'Ctrl + K', desc: 'Mở bảng tìm kiếm nhanh mã chi phí, NCC, trang chức năng và tác vụ' },
  { keys: '↑ / ↓ · Enter', desc: 'Di chuyển và mở mục ngay lập tức trong bảng tìm kiếm nhanh' },
  { keys: 'Esc', desc: 'Đóng hộp thoại, bộ lọc hoặc cửa sổ tìm kiếm nhanh' },
  { keys: 'Ctrl + V (OTP)', desc: 'Dán thẳng mã xác thực 6 chữ số khi khôi phục mật khẩu' },
] as const;

const WORKFLOW_STEPS = [
  { step: '01', role: 'Kế toán / QTV', label: 'Tạo khoản chi phí & gán nhà cung cấp kèm số tiền dự kiến.' },
  { step: '02', role: 'Nhà cung cấp', label: 'Tải lên hóa đơn điện tử XML (ưu tiên) hoặc PDF/PNG trên cổng đối tác.' },
  { step: '03', role: 'AI OCR & Shield', label: 'Trích xuất tự động 8 trường NĐ123 và quét 7 luật gian lận Fraud Shield.' },
  { step: '04', role: 'Kế toán', label: 'Rà soát chênh lệch tại Hàng đợi rà soát và gửi đề xuất phê duyệt.' },
  { step: '05', role: 'Quản trị viên', label: 'Phê duyệt thanh toán và niêm phong dấu vết vào Audit Chain SHA-256.' },
] as const;

export function GuidePage({
  session,
  onNavigate,
}: {
  session: AuthSession;
  onNavigate: (hash: string) => void;
}) {
  const isVendor = session.role === 'vendor';

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="guide"
        title="Hướng dẫn & Chuẩn NĐ123"
        subtitle="Quy chuẩn đối chiếu 8 trường hóa đơn điện tử, 7 luật Fraud Shield và phím tắt vận hành nhanh"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate(isVendor ? 'vendor-submit' : 'expenses?new=1')}
            >
              <span>{isVendor ? 'Nộp hóa đơn ngay' : 'Tạo khoản chi mới'}</span>
              <ArrowRight className="size-3.5" />
            </Button>
            <Button size="sm" onClick={() => onNavigate('demo')}>
              <FlaskConical className="size-3.5" />
              <span>Mở Sandbox OCR</span>
            </Button>
          </>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6">
        <div className="grid gap-4 lg:grid-cols-12">
          {/* 8 mandatory NĐ123 fields */}
          <Card className="p-5 lg:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCode2 className="size-4 text-emerald" aria-hidden="true" />
                <h2 className="m-0 text-[15px] font-semibold text-foreground">
                  8 trường bắt buộc theo Nghị định 123/2020/NĐ-CP
                </h2>
              </div>
              <Badge variant="success">Ưu tiên tệp XML</Badge>
            </div>
            <p className="mt-0 mb-4 text-[13px] leading-relaxed text-muted-foreground">
              Tệp hóa đơn điện tử định dạng <strong className="font-medium text-foreground">.xml</strong> đạt độ chính xác trích xuất 100% trong dưới 1 giây; định dạng <strong className="font-medium text-foreground">.pdf / .png / .jpg</strong> được phân tích bằng AI Vision OCR.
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
                    <p className="m-0 text-[13px] font-semibold text-foreground">{field.name}</p>
                  </div>
                  <p className="m-0 mt-1.5 text-[12px] leading-relaxed text-muted-foreground">{field.spec}</p>
                </div>
              ))}
            </div>
          </Card>

          {/* 7 Fraud Shield rules */}
          <Card className="p-5 lg:col-span-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="size-4 text-[#c82d3e] dark:text-[#ff8590]" aria-hidden="true" />
                <h2 className="m-0 text-[15px] font-semibold text-foreground">
                  7 luật bảo vệ Fraud Shield
                </h2>
              </div>
              <Badge variant="destructive">Luôn kích hoạt</Badge>
            </div>
            <div className="space-y-2.5">
              {FRAUD_SHIELD_RULES.map(rule => (
                <div
                  key={rule.code}
                  className="rounded-xl border border-border/80 bg-background/70 px-3.5 py-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="m-0 text-[13px] font-semibold text-foreground">
                      <span className="mr-1.5 font-mono text-[11.5px] text-muted-foreground">{rule.code}</span>
                      {rule.title}
                    </p>
                    <Badge variant={rule.severity} className="shrink-0">
                      {rule.severityLabel}
                    </Badge>
                  </div>
                  <p className="m-0 mt-1 text-[12px] leading-relaxed text-muted-foreground">{rule.detail}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Bottom row: Workflow + Shortcuts */}
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="p-5 lg:col-span-7">
            <div className="mb-4 flex items-center gap-2">
              <Workflow className="size-4 text-[#4361ee] dark:text-[#8fa8ff]" aria-hidden="true" />
              <h2 className="m-0 text-[15px] font-semibold text-foreground">
                Quy trình kiểm soát chi phí 5 bước khép kín
              </h2>
            </div>
            <ol className="m-0 grid list-none gap-2.5 p-0">
              {WORKFLOW_STEPS.map(item => (
                <li
                  key={item.step}
                  className="flex items-start gap-3 rounded-xl border border-border/75 bg-muted/20 px-3.5 py-2.5"
                >
                  <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-[#102f28] font-mono text-[11px] font-semibold text-[#89ddb4]">
                    {item.step}
                  </span>
                  <div className="min-w-0">
                    <p className="m-0 text-[12px] font-semibold text-emerald">{item.role}</p>
                    <p className="m-0 mt-0.5 text-[13px] text-foreground">{item.label}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <Card className="flex flex-col justify-between p-5 lg:col-span-5">
            <div>
              <div className="mb-4 flex items-center gap-2">
                <Keyboard className="size-4 text-[#b46d0a] dark:text-[#f2be6b]" aria-hidden="true" />
                <h2 className="m-0 text-[15px] font-semibold text-foreground">Phím tắt &amp; Mẹo thao tác</h2>
              </div>
              <div className="space-y-2.5">
                {SHORTCUTS.map(item => (
                  <div
                    key={item.keys}
                    className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5 last:border-b-0 last:pb-0"
                  >
                    <span className="text-[13px] text-muted-foreground">{item.desc}</span>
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
                Mọi thao tác phê duyệt đều được nối chuỗi băm <strong className="font-mono">SHA-256</strong> chống sửa xóa tại Nhật ký kiểm toán.
              </span>
            </div>
          </Card>
        </div>

        <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
          <CheckCircle2 className="size-4 text-emerald" aria-hidden="true" />
          <span>Áp dụng đồng nhất cho Quản trị viên, Kế toán và Nhà cung cấp trong hệ sinh thái Verune.</span>
        </div>
      </div>
    </section>
  );
}
