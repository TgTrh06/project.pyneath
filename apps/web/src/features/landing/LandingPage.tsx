import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import {
  ForestHorizonBackdrop,
  PixelCornerTicks,
  PixelGrassCtaAccent,
} from '../../shared/components/botanical/PineGrassAccents';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { SiteFooter } from '../../shared/components/site/SiteFooter';
import { SiteHeader } from '../../shared/components/site/SiteHeader';
import { Badge, buttonVariants } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { SOFT_EASE } from '../../shared/lib/motion';

const FAQ_ITEMS = [
  {
    id: 'nd123-xml',
    question: 'Pyneath xử lý hóa đơn điện tử XML theo NĐ123/TT78 và bản scan PDF như thế nào?',
    answer:
      'Hệ thống tách lớp XML chuẩn NĐ123/2020/NĐ-CP và TT78/2021/TT-BTC để xác thực chữ ký số <DSCKS> và công thức thuế GTGT, đồng thời chạy OCR song ngữ Việt-Anh (vie+eng) kèm khung tọa độ bounding box cho bản scan PDF hoặc ảnh chụp chứng từ.',
  },
  {
    id: 'three-way-match',
    question: 'Cơ chế đối chiếu 3 chiều PO ↔ GRN ↔ Hóa đơn hoạt động ra sao?',
    answer:
      'Mỗi bộ chứng từ được ghép đối chiếu giữa Đơn đặt hàng (PO), Phiếu nhập kho (GRN) và Hóa đơn theo từng dòng hàng. Hệ thống hỗ trợ khớp ngữ nghĩa AI cho các mô tả khác câu chữ và kiểm tra dung sai đơn giá, số lượng, tổng tiền theo chính sách của doanh nghiệp.',
  },
  {
    id: 'fraud-shield',
    question: 'Lá chắn gian lận BEC & MST phát hiện những rủi ro nào?',
    answer:
      'Pyneath đối chiếu chéo XML gốc với bản PDF để phát hiện sửa số liệu (XML-PDF Tamper), kiểm tra checksum Mã số thuế 10/13 chữ số, tra cứu danh sách MST rủi ro, cảnh báo đổi tài khoản ngân hàng chưa xác minh (BEC) và chặn hóa đơn trùng lặp theo SHA-256.',
  },
  {
    id: 'maker-checker',
    question: 'Quy trình phê duyệt Maker-Checker và nhật ký kiểm toán có gì đặc biệt?',
    answer:
      'Kế toán viên (Maker) rà soát các trường OCR có độ tin cậy thấp, trao đổi làm rõ trực tiếp với Nhà cung cấp và đề xuất phê duyệt. Quản trị viên (Checker) thực hiện quyết định cuối cùng. Mọi thao tác được ghi vào chuỗi băm SHA-256 liên hoàn không thể sửa xóa ngầm.',
  },
] as const;

const PILLARS = [
  {
    num: '01',
    icon: 'scan' as const,
    title: 'Trích xuất lai XML NĐ123 & OCR vie+eng',
    body: 'Đọc trực tiếp XML hóa đơn điện tử kèm kiểm tra <DSCKS> và nhận diện vùng chữ trên PDF/ảnh scan với định vị bounding box, đánh dấu vùng cần rà soát khi độ tin cậy dưới ngưỡng.',
  },
  {
    num: '02',
    icon: 'gitCompare' as const,
    title: 'Đối chiếu 3 chiều PO ↔ GRN ↔ Hóa đơn',
    body: 'Đối chiếu từng dòng hàng theo đơn giá, số lượng thực nhập kho và dung sai doanh nghiệp; kết hợp AI khớp ngữ nghĩa cho mô tả hàng hóa khác câu chữ.',
  },
  {
    num: '03',
    icon: 'shield' as const,
    title: 'Lá chắn BEC, MST & Chuỗi băm SHA-256',
    body: 'Phát hiện chỉnh sửa PDF so với XML, chặn tài khoản ngân hàng lạ, kiểm tra checksum MST Việt Nam và lưu vết kiểm toán toàn vẹn bằng chuỗi băm SHA-256.',
  },
] as const;

export function LandingPage({
  signedIn = false,
  defaultSignedInHash = '#accountant',
}: {
  signedIn?: boolean;
  defaultSignedInHash?: string;
}) {
  const prefersReduced = useReducedMotion();
  const faqGroupId = useId();
  const [openFaqId, setOpenFaqId] = useState<string>('nd123-xml');

  const revealMotion = prefersReduced
    ? {}
    : {
        initial: { opacity: 0, y: 16 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.18 },
      };

  return (
    <div className="public-page relative min-h-dvh overflow-x-clip bg-background text-foreground" id="home">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-[2px] focus:border focus:border-border focus:bg-primary focus:px-3.5 focus:py-1.5 focus:text-xs focus:font-medium focus:text-primary-foreground focus:shadow-lg"
        href="#landing-main"
      >
        Đến nội dung chính
      </a>

      <SiteHeader signedIn={signedIn} signedInHref={defaultSignedInHash} showTheme={true} />

      <main id="landing-main" tabIndex={-1} className="relative z-10 focus:outline-none">
        {/* Hero */}
        <section
          className="ethereal-sky relative flex min-h-[92dvh] w-full flex-col justify-center overflow-hidden border-b border-border/70 pt-24 pb-24"
          aria-labelledby="lp-title"
        >
          <div
            aria-hidden="true"
            className="ethereal-aurora pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[min(780px,95vw)] -translate-x-1/2 rounded-full bg-[var(--canopy-glow)] blur-3xl"
          />

          <div data-testid="hero-content" className="relative z-10 mx-auto w-full max-w-6xl px-5 py-2 sm:px-8">
            <div data-testid="hero-grid" className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
              <m.div
                initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: SOFT_EASE }}
                className="grid min-w-0 justify-items-center gap-4 text-center lg:justify-items-start lg:text-left"
              >
                <span className="ethereal-glass-pixel relative inline-flex items-center gap-2 rounded-[2px] px-3.5 py-1 text-[11px] font-semibold tracking-wide text-primary">
                  <StaticIcon name="shield" size={12} />
                  <span>Pyneath · Nền tảng Đối chiếu Hóa đơn B2B</span>
                </span>

                <h1
                  id="lp-title"
                  className="m-0 text-balance text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-[46px] lg:leading-[1.1]"
                >
                  Đối chiếu hóa đơn 3 chiều.{' '}
                  <span className="block text-primary">Kiểm soát gian lận chuẩn xác.</span>
                </h1>

                <p className="m-0 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-[17px]">
                  Tự động trích xuất XML NĐ123/TT78 và OCR song ngữ Việt-Anh, khớp PO ↔ GRN ↔ Hóa đơn bằng AI ngữ nghĩa, bảo vệ thanh toán khỏi gian lận BEC/MST với quy trình Maker-Checker minh bạch.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1 lg:justify-start">
                  <a
                    href={signedIn ? defaultSignedInHash : '#register'}
                    data-testid="hero-cta-register"
                    className={cn(
                      buttonVariants({ size: 'lg' }),
                      'group relative h-11 overflow-visible rounded-[2px] px-5 shadow-sm',
                    )}
                  >
                    <PixelGrassCtaAccent />
                    <span className="relative z-10 inline-flex items-center gap-2">
                      <StaticIcon name="building" size={15} />
                      <span>{signedIn ? 'Mở không gian làm việc' : 'Đăng ký doanh nghiệp'}</span>
                    </span>
                  </a>

                  <a
                    href={signedIn ? defaultSignedInHash : '#login'}
                    data-testid="hero-cta-login"
                    className={cn(
                      buttonVariants({ variant: 'outline', size: 'lg' }),
                      'ethereal-glass-pixel h-11 rounded-[2px] px-5',
                    )}
                  >
                    <span>{signedIn ? 'Vào trang quản trị' : 'Đăng nhập'}</span>
                  </a>
                </div>
              </m.div>

              {/* Architecture Overview Card (real capability blueprint, zero fake metrics) */}
              <m.div
                initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.54, delay: prefersReduced ? 0 : 0.08, ease: SOFT_EASE }}
                className="ethereal-glass-pixel relative grid gap-4 rounded-[2px] p-5 sm:p-6"
              >
                <PixelCornerTicks />
                <div className="flex items-center justify-between border-b border-border/80 pb-3">
                  <div className="flex items-center gap-2">
                    <StaticIcon name="receipt" size={16} className="text-primary" />
                    <span className="text-xs font-semibold text-foreground">Kiến trúc Kiểm soát Chứng từ B2B</span>
                  </div>
                  <Badge variant="success" dot>NĐ123 / TT78</Badge>
                </div>

                <div className="grid gap-2.5 text-xs">
                  <div className="flex items-start gap-3 rounded-[2px] border border-border/75 bg-background/70 p-3">
                    <StaticIcon name="scan" size={16} className="mt-0.5 shrink-0 text-primary" />
                    <div className="grid gap-0.5">
                      <strong className="text-foreground">1. Tiếp nhận &amp; Trích xuất Lai</strong>
                      <span className="text-muted-foreground">
                        XML hóa đơn điện tử + PDF vector/scan + nén ZIP tự động gom bộ chứng từ.
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-[2px] border border-border/75 bg-background/70 p-3">
                    <StaticIcon name="gitCompare" size={16} className="mt-0.5 shrink-0 text-primary" />
                    <div className="grid gap-0.5">
                      <strong className="text-foreground">2. Đối chiếu 3 chiều &amp; Lá chắn BEC</strong>
                      <span className="text-muted-foreground">
                        So khớp PO ↔ GRN ↔ Hóa đơn, kiểm tra &lt;DSCKS&gt;, MST và tài khoản ngân hàng.
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-[2px] border border-border/75 bg-background/70 p-3">
                    <StaticIcon name="lock" size={16} className="mt-0.5 shrink-0 text-primary" />
                    <div className="grid gap-0.5">
                      <strong className="text-foreground">3. Maker-Checker &amp; Chuỗi băm SHA-256</strong>
                      <span className="text-muted-foreground">
                        Phân quyền Vendor / Accountant / Admin tách biệt và nhật ký kiểm toán bất biến.
                      </span>
                    </div>
                  </div>
                </div>
              </m.div>
            </div>
          </div>

          <ForestHorizonBackdrop variant="landing" className="pointer-events-none absolute inset-x-0 bottom-0 z-0 opacity-75" />
        </section>

        {/* Core Capabilities */}
        <section
          id="features"
          tabIndex={-1}
          aria-labelledby="lp-features-title"
          className="relative scroll-mt-24 border-b border-border/70 py-20 lg:py-24"
        >
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 sm:px-8">
            <m.div {...revealMotion} transition={{ duration: 0.36, ease: SOFT_EASE }} className="mx-auto max-w-2xl text-center">
              <p className="m-0 mb-2 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                NĂNG LỰC LÕI
              </p>
              <h2 id="lp-features-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Từ chứng từ thô đến quyết định thanh toán an toàn.
              </h2>
            </m.div>

            <ol className="m-0 grid list-none gap-5 p-0 md:grid-cols-3">
              {PILLARS.map((item, idx) => (
                <m.li
                  key={item.num}
                  {...revealMotion}
                  transition={{ duration: 0.38, delay: prefersReduced ? 0 : idx * 0.08, ease: SOFT_EASE }}
                  className="ethereal-glass-pixel relative grid content-start gap-4 rounded-[2px] p-5"
                >
                  <PixelCornerTicks />
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-[2px] border border-primary/30 bg-primary/10 text-primary">
                      <StaticIcon name={item.icon} size={18} />
                    </span>
                    <span className="font-mono text-xs font-medium text-primary" aria-hidden="true">
                      {item.num}
                    </span>
                  </div>
                  <div className="grid gap-1.5">
                    <h3 className="m-0 text-base font-semibold text-foreground">{item.title}</h3>
                    <p className="m-0 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                  </div>
                </m.li>
              ))}
            </ol>
          </div>
        </section>

        {/* Workflow */}
        <section
          id="workflow"
          tabIndex={-1}
          aria-labelledby="lp-workflow-title"
          className="relative scroll-mt-24 border-b border-border/70 bg-muted/20 py-20 lg:py-24"
        >
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:items-center">
            <div className="grid gap-4">
              <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                QUY TRÌNH MAKER-CHECKER ĐA VAI TRÒ
              </p>
              <h2 id="lp-workflow-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Phân tách trách nhiệm rành mạch giữa Nhà cung cấp, Kế toán và Kiểm duyệt.
              </h2>
              <ul className="m-0 grid list-none gap-2.5 p-0 pt-1 text-sm text-foreground">
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={15} className="mt-0.5 shrink-0 text-primary" />
                  <span><strong>Nhà cung cấp (Vendor):</strong> Nộp lô XML/PDF/ZIP, theo dõi tiến trình xử lý SSE trực tiếp, trao đổi làm rõ theo từng dòng hàng và nộp lại phiên bản v2.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={15} className="mt-0.5 shrink-0 text-primary" />
                  <span><strong>Kế toán viên (Maker):</strong> Rà soát OCR tương tác với khung định vị tô vàng trường dưới ngưỡng tin cậy, sửa nội tuyến để tính lại đối chiếu 3 chiều và đề xuất duyệt.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <StaticIcon name="check" size={15} className="mt-0.5 shrink-0 text-primary" />
                  <span><strong>Quản trị viên (Checker):</strong> Phê duyệt, từ chối hoặc duyệt ngoại lệ kèm lý do bắt buộc; quản lý dữ liệu chuẩn PO/GRN/Ngân hàng và kiểm chứng chuỗi băm SHA-256.</span>
                </li>
              </ul>
            </div>

            <div className="ethereal-glass-pixel relative grid gap-3 rounded-[2px] p-5">
              <PixelCornerTicks />
              <div className="text-xs font-semibold text-foreground">Chuẩn dữ liệu &amp; Kiểm soát tích hợp</div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-[2px] border border-border bg-background/80 p-3">
                  <div className="font-mono text-[11px] text-primary">XML NĐ123/TT78</div>
                  <p className="mt-1 mb-0 text-muted-foreground">Kiểm tra thẻ &lt;DSCKS&gt; và sai số làm tròn VAT theo quy định.</p>
                </div>
                <div className="rounded-[2px] border border-border bg-background/80 p-3">
                  <div className="font-mono text-[11px] text-primary">Tesseract vie+eng</div>
                  <p className="mt-1 mb-0 text-muted-foreground">Trích xuất tọa độ chuẩn hóa [x, y, w, h] hỗ trợ phóng to vùng mờ.</p>
                </div>
                <div className="rounded-[2px] border border-border bg-background/80 p-3">
                  <div className="font-mono text-[11px] text-primary">Lá chắn BEC &amp; MST</div>
                  <p className="mt-1 mb-0 text-muted-foreground">Kiểm tra checksum MST 10/13 số, danh sách đen và STK xác thực.</p>
                </div>
                <div className="rounded-[2px] border border-border bg-background/80 p-3">
                  <div className="font-mono text-[11px] text-primary">SHA-256 Hash Chain</div>
                  <p className="mt-1 mb-0 text-muted-foreground">Kiểm chứng toàn vẹn chuỗi sự kiện và xuất báo cáo CSV/JSON.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Security & FAQ */}
        <section
          id="security-faq"
          tabIndex={-1}
          aria-labelledby="lp-faq-title"
          className="relative scroll-mt-24 border-b border-border/70 py-20 lg:py-24"
        >
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr]">
            <div className="grid content-start gap-2.5">
              <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                BẢO MẬT &amp; HỎI ĐÁP
              </p>
              <h2 id="lp-faq-title" className="m-0 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Câu hỏi thường gặp về vận hành.
              </h2>
              <p className="m-0 text-sm leading-relaxed text-muted-foreground">
                Chi tiết cách Pyneath cô lập dữ liệu đa doanh nghiệp, xử lý OCR và bảo vệ quy trình duyệt chi.
              </p>
            </div>

            <div className="ethereal-glass-pixel relative grid divide-y divide-border/80 overflow-hidden rounded-[2px]">
              <PixelCornerTicks />
              {FAQ_ITEMS.map(item => {
                const isOpen = openFaqId === item.id;
                const panelId = `${faqGroupId}-${item.id}`;
                return (
                  <div
                    key={item.id}
                    className={cn('transition-colors', isOpen && 'border-l-2 border-l-primary bg-primary/[0.04]')}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaqId(current => (current === item.id ? '' : item.id))}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left text-sm font-semibold text-foreground transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/25"
                    >
                      <span>{item.question}</span>
                      <ChevronDown
                        className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200', isOpen && 'rotate-180 text-primary')}
                        aria-hidden="true"
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <m.div
                          id={panelId}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: prefersReduced ? 0 : 0.2, ease: SOFT_EASE }}
                          className="overflow-hidden"
                        >
                          <p className="m-0 px-5 pb-4 text-[13px] leading-relaxed text-muted-foreground sm:text-sm">
                            {item.answer}
                          </p>
                        </m.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Closing CTA + Footer */}
        <section
          className="ethereal-sky relative flex flex-col justify-center overflow-hidden pt-20 pb-24"
          aria-labelledby="lp-closing-title"
        >
          <div className="relative z-10 mx-auto grid max-w-6xl justify-items-center gap-3.5 px-5 text-center sm:px-8">
            <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
              SẴN SÀNG TRIỂN KHAI CHO DOANH NGHIỆP
            </p>
            <h2 id="lp-closing-title" className="m-0 text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Chuẩn hóa kiểm soát hóa đơn ngay hôm nay.
            </h2>
            <p className="m-0 max-w-lg text-sm text-muted-foreground sm:text-base">
              Khởi tạo không gian doanh nghiệp riêng biệt cho đội ngũ kế toán, kiểm duyệt và nhà cung cấp của bạn.
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
              <a
                href={signedIn ? defaultSignedInHash : '#register'}
                className={cn(
                  buttonVariants({ size: 'lg' }),
                  'group relative h-11 overflow-visible rounded-[2px] px-6 shadow-sm',
                )}
              >
                <PixelGrassCtaAccent />
                <span className="relative z-10">{signedIn ? 'Mở không gian làm việc' : 'Đăng ký doanh nghiệp'}</span>
              </a>
              <a
                className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'ethereal-glass-pixel h-11 rounded-[2px] px-5')}
                href={signedIn ? defaultSignedInHash : '#login'}
              >
                {signedIn ? 'Vào trang quản trị' : 'Đăng nhập'}
              </a>
            </div>
          </div>
        </section>

        <SiteFooter signedIn={signedIn} />
      </main>
    </div>
  );
}
