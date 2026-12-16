import { Check } from 'lucide-react';
import { cn } from '../../lib/cn';
import {
  PALETTES,
  resolveTheme,
  runThemeTransition,
  setPalette,
  setTheme,
  usePalette,
  useTheme,
  type Theme,
} from '../../theme/theme';
import { StaticIcon } from '../icons/StaticIcons';
import { MartenMascot } from '../marten/MartenMascot';
import { Button } from '../ui';

const FOOTER_MODES: Array<{ value: Theme; label: string }> = [
  { value: 'system', label: 'Hệ thống' },
  { value: 'light', label: 'Sáng' },
  { value: 'dark', label: 'Tối' },
];

export function SiteFooter({
  showTheme = true,
  signedIn = false,
}: {
  showTheme?: boolean;
  signedIn?: boolean;
}) {
  const theme = useTheme();
  const palette = usePalette();
  const darkSystem =
    typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = resolveTheme(theme, darkSystem);
  const currentPalette = PALETTES.find(item => item.id === palette) ?? PALETTES[0];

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

      {/* Subtle Giant Bottom Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -bottom-4 flex justify-center overflow-hidden select-none"
      >
        <span className="font-mono text-[clamp(4.5rem,14vw,10.5rem)] leading-none font-bold tracking-[0.22em] text-primary/[0.06] uppercase">
          PYNEATH
        </span>
      </div>

      {/* Main 3-Column Content Grid */}
      <div className="relative z-10 mx-auto grid w-full max-w-6xl gap-8 px-5 pt-10 pb-8 sm:px-8 lg:grid-cols-[1.25fr_0.9fr_1.05fr] lg:gap-10">
        {/* Column 1: Brand, Tagline & Resting Marten AI Privacy Note */}
        <div className="grid content-start gap-4">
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

        {/* Column 2: Quick Navigation & Workspace Access */}
        <div className="grid grid-cols-2 gap-6">
          <div className="grid content-start gap-2.5">
            <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
              Khám phá
            </p>
            <nav aria-label="Điều hướng chân trang" className="grid gap-2 text-[13px] font-medium text-muted-foreground">
              <a className="w-fit transition-colors hover:text-foreground" href="#how-it-works">
                Cách hoạt động
              </a>
              <a className="w-fit transition-colors hover:text-foreground" href="#experience">
                Trợ lý Marten
              </a>
              <a className="w-fit transition-colors hover:text-foreground" href="#before-you-start">
                Câu hỏi thường gặp
              </a>
            </nav>
          </div>

          <div className="grid content-start gap-2.5">
            <p className="m-0 font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
              Không gian cá nhân
            </p>
            <nav aria-label="Tài khoản chân trang" className="grid gap-2 text-[13px] font-medium text-muted-foreground">
              {signedIn ? (
                <>
                  <a className="w-fit transition-colors hover:text-foreground" href="#return">
                    Mở không gian làm việc
                  </a>
                  <a className="w-fit transition-colors hover:text-foreground" href="#home">
                    Về trang giới thiệu
                  </a>
                </>
              ) : (
                <>
                  <a className="w-fit transition-colors hover:text-foreground" href="#register">
                    Bắt đầu ngay
                  </a>
                  <a className="w-fit transition-colors hover:text-foreground" href="#login">
                    Vào ứng dụng
                  </a>
                </>
              )}
            </nav>
          </div>
        </div>

        {/* Column 3: Direct 1-Tap Theme & Palette Switcher + Back-to-Top */}
        <div className="grid content-start gap-3.5">
          {showTheme && (
            <div className="grid gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-medium tracking-wider text-primary uppercase">
                  Giao diện &amp; bảng màu
                </span>
                <span className="rounded-[2px] border border-border/80 bg-background/70 px-2 py-0.5 text-[11px] font-medium text-foreground">
                  {currentPalette.name}
                </span>
              </div>

              <div
                className="grid grid-cols-3 gap-1 rounded-[2px] border border-border/80 bg-background/65 p-1"
                role="group"
                aria-label="Chế độ hiển thị chân trang"
              >
                {FOOTER_MODES.map(opt => {
                  const active = theme === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={event => {
                        const el = event.currentTarget;
                        runThemeTransition(el, () => setTheme(opt.value));
                      }}
                      className={cn(
                        'h-7 cursor-pointer rounded-[2px] px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/35',
                        active
                          ? 'border border-border bg-card text-foreground shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Bảng màu chân trang">
                {PALETTES.map(item => {
                  const active = palette === item.id;
                  const accentSwatch = resolved === 'dark' ? item.accentDark : item.accentLight;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={`Chọn bảng màu ${item.name}`}
                      aria-pressed={active}
                      title={item.name}
                      onClick={event => {
                        const el = event.currentTarget;
                        runThemeTransition(el, () => setPalette(item.id));
                      }}
                      className={cn(
                        'relative inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[2px] border transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                        active
                          ? 'border-primary bg-card ring-1 ring-primary/45'
                          : 'border-border/85 bg-background/75 hover:border-primary/55',
                      )}
                    >
                      <span
                        className="flex h-4 w-4 items-center justify-center rounded-[1px] ring-1 ring-black/10 dark:ring-white/15"
                        style={{ backgroundColor: accentSwatch }}
                        aria-hidden="true"
                      >
                        {active && <Check className="h-3 w-3 text-primary-foreground drop-shadow-2xs" strokeWidth={2.75} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            className="w-fit rounded-[2px] bg-background/75"
            type="button"
            onClick={scrollToTop}
          >
            <StaticIcon name="return" size={13} />
            <span>Về đầu trang ↑</span>
          </Button>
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
