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

function toIconName(view: string): StaticIconName {
  if (view === 'lobby') return 'home';
  if (view === 'tournament') return 'dashboard';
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
  const isFullscreenGameStage = view === 'room' || view === 'inspector';

  useEffect(() => {
    contentRef.current?.focus();
    const titlePrefix =
      view === 'room'
        ? 'Bàn Ma Sói'
        : view === 'inspector'
          ? 'God-View & Voting Graph'
          : navigationItems.find(item => item.view === view)?.label ?? 'Ma Sói AI';
    document.title = `${titlePrefix} — Pyneath`;
  }, [view]);

  if (isFullscreenGameStage) {
    return (
      <div className="flex min-h-dvh w-full flex-col bg-background text-foreground">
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
        <main className="flex min-h-0 min-w-0 flex-1 flex-col" id="main-content" ref={contentRef} tabIndex={-1}>
          <m.div
            key={view}
            className="flex min-h-0 min-w-0 flex-1 flex-col"
            initial={{ opacity: 0, y: 4 }}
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

  return (
    <div className="ethereal-sky relative flex min-h-dvh w-full flex-col bg-background text-foreground">
      <div aria-hidden="true" className="ethereal-pixel-grid pointer-events-none fixed inset-0 z-0 opacity-45" />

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

      {/* Botanical Game Portal Top Bar */}
      <header className="sticky top-0 z-30 w-full pt-2.5 pb-1">
        <div className="mx-auto w-full max-w-6xl px-3 sm:px-6">
          <div
            data-testid="portal-topbar"
            className="ethereal-glass-pixel relative flex h-13 items-center justify-between gap-3 rounded-[2px] px-3 sm:px-4"
          >
            <PixelCornerTicks />

            <div className="relative z-10 flex items-center gap-3">
              <button
                type="button"
                className="inline-flex cursor-pointer items-center gap-2 rounded-[2px] py-0.5 text-[15px] font-bold tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                onClick={() => onNavigate('lobby')}
                aria-label="Pyneath, về Sảnh Làng"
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

            <nav className="relative z-10 hidden items-center gap-1 md:flex" aria-label="Điều hướng cổng game">
              {navigationItems.map(item => {
                const active = view === item.view;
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
                  </button>
                );
              })}
            </nav>

            <div className="relative z-10 flex items-center gap-2">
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
            className="mt-1.5 grid grid-cols-3 gap-1 rounded-[2px] border border-border bg-card/90 p-1 md:hidden"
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
                    'flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-[2px] text-[11px] font-semibold transition-colors',
                    active ? 'bg-primary/14 text-primary' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <StaticIcon name={toIconName(item.view)} size={13} />
                  <span className="truncate">{item.label}</span>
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
