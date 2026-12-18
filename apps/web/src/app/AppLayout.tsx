import { useEffect, useRef, type ReactNode } from 'react';
import { m } from 'motion/react';
import type { AuthSession } from '../shared/auth/auth';
import type { View } from '../shared/types/domain';
import { navigationItems } from './router';
import { PixelCornerTicks, PixelPineLogo } from '../shared/components/botanical/PineGrassAccents';
import { StaticIcon, type StaticIconName } from '../shared/components/icons/StaticIcons';
import { ToastViewport } from '../shared/components/toast/ToastViewport';
import { cn } from '../shared/lib/cn';
import { VIEW_TRANSITION } from '../shared/lib/motion';
import { ThemeSelect } from '../shared/theme/ThemeSelect';
import { UserMenuPopover } from './UserMenuPopover';

function toIconName(view: View): StaticIconName {
  if (view === 'studio') return 'dag';
  if (view === 'instructor') return 'shield';
  if (view === 'benchmarks') return 'dashboard';
  if (view === 'settings') return 'settings';
  return 'menu';
}

export function AppLayout({
  view,
  session,
  onNavigate,
  onLogout,
  children,
}: {
  view: View;
  onNavigate: (view: View | string) => void;
  session: AuthSession | null;
  onLogout: () => void;
  children: ReactNode;
}) {
  const contentRef = useRef<HTMLElement>(null);

  useEffect(() => {
    contentRef.current?.focus();
    const titlePrefix =
      view === 'studio'
        ? 'Studio Học Tập'
        : view === 'instructor'
          ? 'Giảng Viên & Phân Tích'
          : view === 'benchmarks'
            ? 'Benchmark Lab'
            : navigationItems.find(item => item.view === view)?.label ?? 'Pyneath Socratic Studio';
    document.title = `${titlePrefix} — Pyneath`;
  }, [view]);

  return (
    <div className="relative flex min-h-dvh w-full flex-col bg-background text-foreground">
      <a
        href="#main-content"
        className="fixed -top-28 left-4 z-50 rounded-[2px] border border-border bg-background px-3 py-1.5 text-[13px] font-medium text-foreground shadow-lg focus:top-3"
        onClick={event => {
          event.preventDefault();
          contentRef.current?.focus();
        }}
      >
        Đến nội dung chính
      </a>

      {/* Clean Botanical Academic Top Bar */}
      <header className="sticky top-0 z-30 w-full pt-2.5 pb-1">
        <div className="mx-auto w-full max-w-7xl px-3 sm:px-6">
          <div
            data-testid="portal-topbar"
            className="ethereal-glass-pixel relative flex h-13 items-center justify-between gap-2 sm:gap-3 rounded-[2px] px-3 sm:px-4"
          >
            <PixelCornerTicks />

            <div className="relative z-10 flex min-w-0 items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-[2px] py-0.5 text-[15px] font-bold tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                onClick={() => onNavigate('studio')}
                aria-label="Pyneath, về Studio Học Tập"
              >
                <PixelPineLogo className="h-5 w-5 text-primary" />
                <span>
                  Pyneath<span className="text-primary">.</span>
                </span>
              </button>
              <a
                href="#home"
                className="hidden rounded-[2px] border border-border/70 px-2 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
              >
                Trang chủ
              </a>
            </div>

            <nav className="relative z-10 hidden items-center gap-1 md:flex" aria-label="Điều hướng Socratic Studio">
              {navigationItems.map(item => {
                const active = view === item.view;
                const isInstructorTab = item.view === 'instructor';
                const canInstructor = session?.role === 'instructor' || session?.role === 'admin';
                return (
                  <button
                    key={item.view}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => onNavigate(item.view)}
                    className={cn(
                      'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[2px] px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                      active
                        ? 'border border-primary/45 bg-primary/14 text-foreground'
                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                    )}
                  >
                    <StaticIcon name={toIconName(item.view)} size={14} className={active ? 'text-primary' : ''} />
                    <span>{item.label}</span>
                    {isInstructorTab && canInstructor && (
                      <span className="rounded-[2px] bg-primary px-1.5 py-0.5 font-mono text-[9px] font-bold text-primary-foreground">
                        RBAC
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="relative z-10 flex shrink-0 items-center gap-1.5 sm:gap-2">
              <ThemeSelect variant="window" side="bottom" align="end" />
              <UserMenuPopover
                session={session}
                activeView={view}
                onNavigate={v => onNavigate(v)}
                onLogout={onLogout}
              />
            </div>
          </div>

          {/* Mobile Compact Portal Tabs */}
          <nav
            className="mt-1.5 grid grid-cols-4 gap-1 rounded-[2px] border border-border bg-card/95 p-1 md:hidden"
            aria-label="Điều hướng nhanh"
          >
            {navigationItems.map(item => {
              const active = view === item.view;
              return (
                <button
                  key={item.view}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onNavigate(item.view)}
                  className={cn(
                    'flex h-8 min-w-0 cursor-pointer items-center justify-center gap-1 rounded-[2px] px-1 text-[11px] font-semibold transition-colors',
                    active ? 'bg-primary/14 text-primary' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <StaticIcon name={toIconName(item.view)} size={12} className="shrink-0" />
                  <span className="truncate">{item.mobileLabel}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col" id="main-content" ref={contentRef} tabIndex={-1}>
        <m.div
          key={view}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={VIEW_TRANSITION}
        >
          {children}
        </m.div>
      </main>

      <ToastViewport />
    </div>
  );
}
