import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  GitCompareArrows,
  Lock,
  ScanLine,
  ShieldCheck,
} from 'lucide-react';
import { SiteFooter } from '../../shared/components/site/SiteFooter';
import { SiteHeader } from '../../shared/components/site/SiteHeader';
import { Badge, buttonVariants } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

const CAPABILITIES = [
  {
    icon: ScanLine,
    title: 'Trích xuất lai XML NĐ123 & OCR',
    body: 'Phân tích cấu trúc XML hóa đơn điện tử theo Nghị định 123/Thông tư 78, đọc PDF vector và chạy OCR tiếng Việt–Anh kèm tọa độ Bounding-Box và điểm tin cậy từng trường.',
  },
  {
    icon: GitCompareArrows,
    title: 'Đối chiếu 3 chiều PO ↔ GRN ↔ Hóa đơn',
    body: 'Tự động ghép nối dòng hàng Việt–Anh bằng AI ngữ nghĩa, kiểm tra dung sai đơn giá, số lượng, thuế GTGT và phát hiện ngay sai lệch vượt ngưỡng chính sách.',
  },
  {
    icon: ShieldCheck,
    title: 'Lá chắn BEC, MST & Chống giả mạo',
    body: 'Phát hiện chỉnh sửa PDF khác XML ký số gốc, xác thực chữ số kiểm tra MST Việt Nam, đối chiếu Watchlist rủi ro và cảnh báo tức thời khi tài khoản ngân hàng NCC thay đổi.',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Nhà cung cấp nộp lô chứng từ',
    body: 'Tải lên XML, PDF, ảnh chụp hoặc tệp .zip. Hệ thống tự phân loại, giải nén an toàn, gom nhóm theo PO và phát tiến trình xử lý qua SSE theo thời gian thực.',
  },
  {
    step: '02',
    title: 'Kế toán Maker rà soát & hiệu chỉnh OCR',
    body: 'Màn hình Split-Pane 50/50 khoanh vàng trường tin cậy dưới 85%. Kế toán nhấp để phóng to đúng vùng trên chứng từ, sửa trực tiếp và tính lại 3-Way Match ngay lập tức.',
  },
  {
    step: '03',
    title: 'Quản trị Checker duyệt & lưu vết SHA-256',
    body: 'Tách biệt quyền phê duyệt 4 mắt: Phê duyệt, Từ chối hoặc Ghi đè ngoại lệ có lý do bắt buộc. Mọi thao tác được khóa vào chuỗi băm SHA-256 bất biến.',
  },
] as const;

const FAQS = [
  {
    q: 'Pyneath khác gì so với phần mềm kế toán truyền thống?',
    a: 'Pyneath tập trung chuyên sâu vào khâu kiểm soát trước thanh toán: trích xuất đa định dạng (XML/PDF/Ảnh/ZIP), đối chiếu chéo XML ký số với bản PDF hiển thị, kiểm tra BEC/MST và quy trình Maker-Checker có bằng chứng kiểm toán bất biến.',
  },
  {
    q: 'Hệ thống bảo vệ dữ liệu giữa các doanh nghiệp và nhà cung cấp như thế nào?',
    a: 'Mỗi doanh nghiệp là một tenant độc lập. Tài khoản Vendor chỉ truy cập được hồ sơ gắn đúng vendorId của mình và nhận HTTP 403 nếu truy vấn chéo NCC hoặc gọi API nội bộ Kế toán/Quản trị.',
  },
  {
    q: 'Chuỗi kiểm toán SHA-256 có phát hiện sửa đổi trực tiếp trong cơ sở dữ liệu không?',
    a: 'Có. Mỗi sự kiện lưu prevHash của bản ghi liền trước và tính entryHash bằng SHA-256. Nút Verify Chain Integrity quét toàn bộ chuỗi để xác nhận tính toàn vẹn hoặc chỉ rõ vị trí seq bị can thiệp.',
  },
  {
    q: 'Tôi có thể trải nghiệm thử với bộ chứng từ mẫu trước khi đăng ký doanh nghiệp?',
    a: 'Có. Bạn có thể mở trang Tài liệu & Bộ chứng từ mẫu ở chân trang để tải 6 kịch bản hóa đơn thật (.xml, .pdf, .png, .zip) và khởi tạo một tổ chức đánh giá cô lập.',
  },
] as const;

export function LandingPage({
  signedIn = false,
  defaultSignedInHash = '#accountant/queue',
}: {
  signedIn?: boolean;
  defaultSignedInHash?: string;
}) {
  const [openFaq, setOpenFaq] = useState<number>(0);

  return (
    <div className="flex min-h-dvh w-full flex-col bg-background text-foreground">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-3.5 focus:py-1.5 focus:text-xs focus:font-medium focus:text-primary-foreground"
      >
        Đến nội dung chính
      </a>

      <SiteHeader signedIn={signedIn} signedInHref={defaultSignedInHash} />

      <main id="landing-main" tabIndex={-1} className="flex flex-1 flex-col focus:outline-none">
        {/* Hero Section */}
        <section id="home" className="fintech-grid-bg relative border-b border-border">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
            <div className="grid content-start gap-5">
              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>Chuẩn hóa Hóa đơn điện tử NĐ123 / TT78</span>
              </div>

              <h1
                id="lp-title"
                className="m-0 text-3xl font-bold tracking-tight text-foreground sm:text-5xl sm:leading-[1.12]"
              >
                Đối chiếu hóa đơn 3 chiều.{' '}
                <span className="text-primary">Kiểm soát gian lận chuẩn xác.</span>
              </h1>

              <p className="m-0 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Tự động trích xuất XML NĐ123/TT78 và OCR song ngữ Việt–Anh, khớp PO ↔ GRN ↔ Hóa đơn bằng AI ngữ nghĩa,
                chặn đứng rủi ro sửa PDF, đổi tài khoản BEC và sai lệch MST trên quy trình Maker-Checker minh bạch.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {!signedIn ? (
                  <>
                    <a
                      href="#register"
                      data-testid="hero-register-cta"
                      className={cn(buttonVariants({ size: 'lg' }), 'h-11 px-5 text-sm font-semibold')}
                    >
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                      <span>Đăng ký doanh nghiệp</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                    <a
                      href="#login"
                      data-testid="hero-login-cta"
                      className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'h-11 px-5 text-sm font-medium bg-card')}
                    >
                      Đăng nhập
                    </a>
                  </>
                ) : (
                  <a
                    href={defaultSignedInHash}
                    className={cn(buttonVariants({ size: 'lg' }), 'h-11 px-5 text-sm font-semibold')}
                  >
                    <span>Vào không gian làm việc</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  RBAC 3 vai trò (4-Eyes)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Kiểm toán chuỗi băm SHA-256
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Lưu trữ S3 mã hóa SHA-256
                </span>
              </div>
            </div>

            {/* Realistic Enterprise Product Preview Card */}
            <div
              aria-label="Mô phỏng bảng đối chiếu 3 chiều Pyneath"
              className="rounded-xl border border-border bg-card p-5 shadow-lg shadow-slate-900/5 dark:shadow-black/40"
            >
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="m-0 font-mono text-xs font-semibold text-foreground">BN-2026-0041 · v1</p>
                    <p className="m-0 text-[11px] text-muted-foreground">PO-2026-001 ↔ GRN-2026-001 ↔ INV-0001</p>
                  </div>
                </div>
                <Badge variant="success" dot>Sẵn sàng duyệt</Badge>
              </div>

              <div className="mt-4 grid gap-2.5">
                <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs">
                  <span className="text-muted-foreground">Tổng tiền XML gốc (&lt;DSCKS&gt;)</span>
                  <strong className="font-mono tabular-nums text-foreground">24.200.000 ₫</strong>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs">
                  <span className="text-muted-foreground">Đối chiếu bản PDF hiển thị</span>
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Khớp 100%
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs">
                  <span className="text-muted-foreground">Xác thực MST &amp; STK ngân hàng</span>
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    0100109106 · Hợp lệ
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/8 px-3.5 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-amber-900 dark:text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Mô phỏng S4 · Vùng OCR &lt; 85%
                  </span>
                  <strong className="font-mono tabular-nums text-amber-800 dark:text-amber-300">78.4%</strong>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3 font-mono text-[10.5px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Lock className="h-3 w-3 text-primary shrink-0" aria-hidden="true" />
                  <span className="truncate">SHA-256: 287f71ec57…0d328763</span>
                </span>
                <span className="shrink-0 text-emerald-700 dark:text-emerald-400 font-semibold">CHAIN VALID</span>
              </div>
            </div>
          </div>
        </section>

        {/* Core Capabilities */}
        <section id="features" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <p className="m-0 text-xs font-semibold uppercase tracking-wider text-primary">Năng lực lõi</p>
            <h2 className="mt-2 mb-0 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Một nền tảng kiểm soát toàn diện trước khi giải ngân
            </h2>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {CAPABILITIES.map(item => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="grid content-start gap-3 rounded-xl border border-border bg-card p-6 transition-shadow hover:shadow-sm"
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="m-0 text-base font-semibold text-foreground">{item.title}</h3>
                  <p className="m-0 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* 3-Step Workflow */}
        <section id="workflow" className="border-y border-border bg-card/50">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
            <div className="max-w-2xl">
              <p className="m-0 text-xs font-semibold uppercase tracking-wider text-primary">Quy trình 3 chiều</p>
              <h2 className="mt-2 mb-0 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Tách biệt rạch ròi vai trò Vendor · Maker · Checker
              </h2>
            </div>

            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {WORKFLOW_STEPS.map(item => (
                <div key={item.step} className="grid content-start gap-3 rounded-xl border border-border bg-card p-6">
                  <span className="font-mono text-xs font-bold text-primary">BƯỚC {item.step}</span>
                  <h3 className="m-0 text-base font-semibold text-foreground">{item.title}</h3>
                  <p className="m-0 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Security FAQ */}
        <section id="security-faq" className="mx-auto w-full max-w-4xl px-4 py-16 sm:px-6">
          <div className="text-center">
            <p className="m-0 text-xs font-semibold uppercase tracking-wider text-primary">Bảo mật &amp; Hỏi đáp</p>
            <h2 className="mt-2 mb-0 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Câu hỏi thường gặp
            </h2>
          </div>

          <div className="mt-8 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {FAQS.map((faq, idx) => {
              const open = openFaq === idx;
              return (
                <div key={faq.q}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenFaq(open ? -1 : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-foreground transition-colors hover:bg-muted/40"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')}
                      aria-hidden="true"
                    />
                  </button>
                  {open && (
                    <div className="px-5 pb-4 text-sm leading-relaxed text-muted-foreground">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <SiteFooter signedIn={signedIn} />
    </div>
  );
}
