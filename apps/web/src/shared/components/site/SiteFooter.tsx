import { MartenMascot } from '../marten/MartenMascot';

export function SiteFooter() {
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

      {/* Clean 2-Part Botanical Footer: Brand on Left, Marten Commitment + Equal-Height Grass Button on Right */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 pt-10 pb-8 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
        {/* Left Part: Brand Identity & Calm Tagline */}
        <div className="grid content-start gap-1.5">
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

        {/* Right Part: Marten Privacy Commitment Card + Equal-Height "Bụi cỏ bật lên trời" Button */}
        <div className="flex w-full max-w-lg items-stretch gap-2.5 lg:w-auto">
          <div
            data-testid="footer-marten-card"
            className="relative flex min-w-0 flex-1 items-start gap-3 rounded-[2px] border border-border/80 bg-background/70 px-3.5 py-2.5 backdrop-blur-sm sm:max-w-md"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1 left-1 h-[2px] w-[2px] bg-primary/50"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1 right-1 h-[2px] w-[2px] bg-primary/50"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1 left-1 h-[2px] w-[2px] bg-primary/50"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-1 bottom-1 h-[2px] w-[2px] bg-primary/50"
            />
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

          <button
            type="button"
            data-testid="footer-grass-top-button"
            aria-label="Về đầu trang"
            title="Về đầu trang"
            onClick={scrollToTop}
            className="group relative inline-flex min-h-11 w-12 shrink-0 self-stretch cursor-pointer items-center justify-center overflow-hidden rounded-[2px] border border-border/85 bg-background/75 text-foreground backdrop-blur-sm transition-colors hover:border-primary/70 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1 left-1 h-[2px] w-[2px] bg-primary/45"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1 right-1 h-[2px] w-[2px] bg-primary/45"
            />

            {/* Crisp Pixel Upward Arrow */}
            <svg
              viewBox="0 0 16 16"
              fill="none"
              shapeRendering="crispEdges"
              aria-hidden="true"
              className="relative z-10 mb-2.5 h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none"
            >
              <rect x="7" y="2" width="2" height="10" fill="currentColor" />
              <rect x="5" y="4" width="2" height="2" fill="currentColor" />
              <rect x="9" y="4" width="2" height="2" fill="currentColor" />
              <rect x="3" y="6" width="2" height="2" fill="currentColor" />
              <rect x="11" y="6" width="2" height="2" fill="currentColor" />
            </svg>

            {/* Palette-Adaptive Pixel Grass Tuft Hugging the Bottom */}
            <svg
              viewBox="0 0 44 14"
              fill="none"
              shapeRendering="crispEdges"
              aria-hidden="true"
              className="pixel-grass-tuft pointer-events-none absolute inset-x-0 bottom-0 h-3.5 w-full select-none"
            >
              <rect x="0" y="11" width="44" height="3" fill="var(--pine-deep)" opacity="0.88" />
              <rect x="3" y="9" width="38" height="2" fill="var(--grass-deep)" />
              <rect x="5" y="6" width="2" height="3" fill="var(--pine-mid)" />
              <rect x="6" y="4" width="2" height="2" fill="var(--grass-tip)" />
              <rect x="11" y="7" width="3" height="2" fill="var(--grass-mid)" />
              <rect x="12" y="5" width="2" height="2" fill="var(--grass-tip)" />
              <rect x="19" y="6" width="2" height="3" fill="var(--grass-mid)" />
              <rect x="21" y="4" width="2" height="5" fill="var(--pine-mid)" />
              <rect x="21" y="2" width="2" height="2" fill="var(--grass-tip)" />
              <rect x="28" y="6" width="2" height="3" fill="var(--grass-mid)" />
              <rect x="29" y="4" width="2" height="2" fill="var(--grass-tip)" />
              <rect x="35" y="7" width="2" height="2" fill="var(--pine-mid)" />
              <rect x="36" y="5" width="2" height="2" fill="var(--grass-tip)" />
            </svg>
          </button>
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
