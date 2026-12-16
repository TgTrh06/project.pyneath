import { ArrowUp } from 'lucide-react';
import { cn } from '../../lib/cn';
import { MartenMascot } from '../marten/MartenMascot';
import { Button, buttonVariants } from '../ui';

export function SiteFooter({ signedIn = false }: { signedIn?: boolean }) {
  const scrollToTop = () => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
  };

  return (
    <footer className="footer-botanical-surface relative w-full overflow-hidden border-t border-border/80 text-foreground">
      {/* Top Stepped Pixel Meadow Transition Strip bridging Closing Horizon & Footer */}
      <svg
        viewBox="0 0 1440 12"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        className="pointer-events-none block h-2.5 w-full select-none"
        aria-hidden="true"
      >
        <rect x="0" y="0" width="1440" height="4" fill="var(--pine-deep)" opacity="0.22" />
        <rect x="90" y="4" width="320" height="4" fill="var(--grass-mid)" opacity="0.24" />
        <rect x="520" y="4" width="240" height="4" fill="var(--pine-deep)" opacity="0.18" />
        <rect x="880" y="4" width="360" height="4" fill="var(--grass-mid)" opacity="0.24" />
        <rect x="0" y="8" width="1440" height="4" fill="var(--pine-deep)" opacity="0.12" />
      </svg>

      {/* Streamlined 2-Part Footer Content */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col gap-8 px-5 pt-10 pb-8 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
        {/* Left Part: Brand, Tagline & Resting Marten AI Privacy Note */}
        <div className="grid max-w-md content-start gap-4">
          <div className="grid gap-1.5">
            <a
              className="inline-flex w-fit items-center gap-2 rounded-[2px] text-base font-bold tracking-tight text-foreground"
              href="#home"
              aria-label="Pyneath, về đầu trang"
            >
              <svg
                className="h-5 w-5 text-primary"
                viewBox="0 0 24 24"
                aria-hidden="true"
                fill="none"
                shapeRendering="crispEdges"
              >
                <rect x="11" y="18" width="2" height="4" fill="currentColor" />
                <rect x="4" y="14" width="16" height="4" fill="currentColor" />
                <rect x="6" y="10" width="12" height="4" fill="currentColor" />
                <rect x="8" y="6" width="8" height="4" fill="currentColor" />
                <rect x="10" y="3" width="4" height="3" fill="currentColor" />
              </svg>
              <span>
                Pyneath<span className="text-primary">.</span>
              </span>
            </a>
            <p className="m-0 text-sm font-medium text-muted-foreground">
              Lịch ngày linh hoạt. Thói quen bất biến.
            </p>
          </div>

          <div className="flex items-start gap-3 rounded-[2px] border border-border/80 bg-background/65 px-3.5 py-2.5 backdrop-blur-sm">
            <MartenMascot size="sm" pose="rest" className="shrink-0" />
            <div className="grid min-w-0 gap-0.5">
              <p className="m-0 text-xs font-semibold text-foreground">
                Riêng tư &amp; kiểm soát hoàn toàn
              </p>
              <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">
                Dữ liệu cô lập riêng từng tài khoản · Không huấn luyện mô hình chung · Hoàn tác 1 chạm.
              </p>
            </div>
          </div>
        </div>

        {/* Right Part: Explore Links + Single Account CTA + 36x36 Back-to-Top Icon */}
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:gap-8">
          <nav
            aria-label="Điều hướng chân trang"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] font-medium text-muted-foreground"
          >
            <a className="transition-colors hover:text-foreground" href="#how-it-works">
              Cách hoạt động
            </a>
            <a className="transition-colors hover:text-foreground" href="#experience">
              Trợ lý Marten
            </a>
            <a className="transition-colors hover:text-foreground" href="#before-you-start">
              Câu hỏi thường gặp
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <a
              className={cn(
                buttonVariants({ variant: signedIn ? 'default' : 'outline', size: 'sm' }),
                'rounded-[2px] bg-background/75',
              )}
              href={signedIn ? '#return' : '#login'}
            >
              {signedIn ? 'Mở không gian làm việc' : 'Vào ứng dụng'}
            </a>
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-[2px] bg-background/75"
              type="button"
              aria-label="Về đầu trang"
              title="Về đầu trang"
              onClick={scrollToTop}
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>

      {/* Bottom Utility Bar */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-border/75 px-5 py-4 text-xs text-muted-foreground sm:px-8">
        <span>© Pyneath · Trợ lý phân tích &amp; điều phối cá nhân</span>
        <span>Hoạt động minh bạch · Con người luôn giữ quyền duyệt</span>
      </div>
    </footer>
  );
}
