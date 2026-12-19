import { PixelCornerTicks, PixelPineLogo } from '../botanical/PineGrassAccents';
import { StaticIcon } from '../icons/StaticIcons';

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

      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 pt-10 pb-8 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
        <div className="grid content-start gap-1.5">
          <a
            className="inline-flex w-fit items-center gap-2 rounded-[2px] text-base font-bold tracking-tight text-foreground"
            href="#home"
            aria-label="Pyneath, về đầu trang"
          >
            <PixelPineLogo className="h-5 w-5 text-primary" />
            <span>
              Pyneath<span className="text-primary">.</span>
            </span>
          </a>
          <p className="m-0 text-sm font-medium text-foreground/80">
            Đối chiếu hóa đơn thông minh. Kiểm soát gian lận đa lớp.
          </p>
        </div>

        <div className="flex w-full max-w-lg items-stretch gap-2.5 lg:w-auto">
          <div
            data-testid="footer-trust-card"
            className="relative flex min-w-0 flex-1 items-start gap-3 rounded-[2px] border border-border/80 bg-background/75 px-3.5 py-2.5 backdrop-blur-sm sm:max-w-md"
          >
            <PixelCornerTicks />
            <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border border-primary/30 bg-primary/10 text-primary">
              <StaticIcon name="shield" size={15} />
            </span>
            <div className="grid min-w-0 gap-0.5">
              <p className="m-0 text-xs font-semibold text-foreground">
                Pyneath · Nền tảng Đối chiếu B2B Chuẩn NĐ123/TT78
              </p>
              <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">
                Trích xuất lai XML/OCR vie+eng, đối chiếu 3 chiều PO ↔ GRN ↔ Hóa đơn và nhật ký kiểm toán chuỗi băm SHA-256.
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
            <span aria-hidden="true" className="pointer-events-none absolute top-1 left-1 h-[2px] w-[2px] bg-primary/45" />
            <span aria-hidden="true" className="pointer-events-none absolute top-1 right-1 h-[2px] w-[2px] bg-primary/45" />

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

      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-border/75 px-5 py-4 text-xs text-foreground/80 sm:px-8">
        <span>© Pyneath · Nền tảng Đối chiếu Hóa đơn &amp; Chứng từ B2B</span>
        <div className="flex flex-wrap items-center gap-4">
          <span>Maker-Checker · XML NĐ123/TT78 · SHA-256 Audit</span>
          {!signedIn && (
            <a
              href="#demo"
              data-testid="footer-demo-link"
              className="text-[11px] font-medium text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
            >
              Trải nghiệm bộ chứng từ mẫu
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
