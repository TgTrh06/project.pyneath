import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SiteHeader } from '../components/site/SiteHeader';
import { TooltipProvider } from '../components/ui';
import { runThemeTransition } from './theme';
import { ThemeSelect } from './ThemeSelect';

describe('Pixel Sky-Window ThemeSelect & clean B2B Landing CTA', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders 36x36 Pixel Sky-Window trigger with crisp pixel sky, sun/moon, and pine horizon', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <ThemeSelect variant="window" side="bottom" align="end" />
      </TooltipProvider>,
    );

    expect(html).toContain('aria-label="Giao diện và bảng màu:');
    expect(html).toContain('h-9 w-9');
    expect(html).toContain('rounded-[2px]');
    expect(html).toContain('viewBox="0 0 18 18"');
    expect(html).toContain('shape-rendering="crispEdges"');
    expect(html).toContain('#f59e0b');
    expect(html).toContain('#fef3c7');
    expect(html).toContain('pixel-star-twinkle');
    expect(html).toContain('var(--pine-deep)');
  });

  it('renders Đăng nhập CTA in SiteHeader and clean B2B navigation', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <SiteHeader signedIn={false} />
      </TooltipProvider>,
    );

    expect(html).toContain('Đăng nhập');
    expect(html).toContain('href="#login"');
    expect(html).toContain('Đăng ký doanh nghiệp');
    expect(html).toContain('href="#register"');
    expect(html).toContain('Năng lực lõi');
    expect(html).toContain('Quy trình 3 chiều');
    expect(html).toContain('Bảo mật &amp; Hỏi đáp');
    expect(html).not.toContain('href="#demo"');
    expect(html).toContain('max-w-6xl px-2 sm:px-3');
    expect(html).toContain('lg:grid-cols-[1fr_auto_1fr]');
  });

  it('executes runThemeTransition synchronously when View Transitions are unavailable or reduced-motion is active', () => {
    const mutate = vi.fn();
    runThemeTransition(null, mutate);
    expect(mutate).toHaveBeenCalledTimes(1);

    const mutateReduced = vi.fn();
    const startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return { ready: Promise.resolve() };
    });
    vi.stubGlobal('window', {
      innerWidth: 1280,
      innerHeight: 800,
      matchMedia: vi.fn(() => ({ matches: true })),
    });
    vi.stubGlobal('document', {
      startViewTransition,
      documentElement: { animate: vi.fn() },
    });

    runThemeTransition(null, mutateReduced);
    expect(mutateReduced).toHaveBeenCalledTimes(1);
    expect(startViewTransition).not.toHaveBeenCalled();

    const mutateAnimated = vi.fn();
    vi.stubGlobal('window', {
      innerWidth: 1280,
      innerHeight: 800,
      matchMedia: vi.fn(() => ({ matches: false })),
    });
    runThemeTransition(
      { getBoundingClientRect: () => ({ left: 1000, top: 20, width: 36, height: 36 }) } as HTMLElement,
      mutateAnimated,
    );
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(mutateAnimated).toHaveBeenCalledTimes(1);
  });
});
