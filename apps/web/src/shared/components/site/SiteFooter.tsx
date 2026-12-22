import { ArrowUp, ShieldCheck } from 'lucide-react';
import { PyneathLogo } from '../brand/BrandMark';

export function SiteFooter({ signedIn = false }: { signedIn?: boolean }) {
  const scrollToTop = () => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
  };

  return (
    <footer className="w-full border-t border-border bg-card text-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid content-start gap-1.5">
          <a
            className="inline-flex w-fit items-center gap-2 rounded-md text-base font-bold tracking-tight text-foreground"
            href="#home"
            aria-label="Pyneath, về đầu trang"
          >
            <PyneathLogo className="h-5 w-5 text-primary" />
            <span>Pyneath</span>
          </a>
          <p className="m-0 text-sm text-muted-foreground">
            Nền tảng đối chiếu hóa đơn &amp; kiểm soát gian lận thanh toán B2B.
          </p>
        </div>

        <div className="flex w-full max-w-lg items-stretch gap-3 lg:w-auto">
          <div
            data-testid="footer-trust-card"
            className="flex min-w-0 flex-1 items-start gap-3 rounded-lg border border-border bg-background px-4 py-3 sm:max-w-md"
          >
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="grid min-w-0 gap-0.5">
              <p className="m-0 text-xs font-semibold text-foreground">
                Chuẩn hóa NĐ123/TT78 &amp; Kiểm soát Maker-Checker
              </p>
              <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">
                Trích xuất lai XML/OCR vie+eng, đối chiếu 3 chiều PO ↔ GRN ↔ Hóa đơn và nhật ký kiểm toán chuỗi băm SHA-256.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="footer-scroll-top-btn"
            aria-label="Về đầu trang"
            title="Về đầu trang"
            onClick={scrollToTop}
            className="inline-flex min-h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="border-t border-border/80">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-muted-foreground sm:px-6">
          <p className="m-0">© {new Date().getFullYear()} Pyneath. Nền tảng đối chiếu hóa đơn &amp; chứng từ B2B.</p>
          <div className="flex flex-wrap items-center gap-4">
            <a href="#features" className="hover:text-foreground transition-colors">Năng lực lõi</a>
            <a href="#workflow" className="hover:text-foreground transition-colors">Quy trình</a>
            <a href="#security-faq" className="hover:text-foreground transition-colors">Bảo mật</a>
            {!signedIn && (
              <a
                href="#demo"
                data-testid="footer-demo-link"
                className="font-medium text-foreground hover:text-primary transition-colors"
              >
                Tài liệu &amp; Bộ chứng từ mẫu
              </a>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
