import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, m } from 'motion/react';
import type { AuthSession } from '../shared/auth/auth';
import type { View } from '../shared/types/domain';
import { computeActiveRemainingSeconds, getActiveFocusSession } from '../shared/focus/activeSessionStore';
import { navigationItems, primaryNavigationItems } from './router';
import { ThemeSelect } from '../shared/theme/ThemeSelect';
import { MartenMascot } from '../shared/components/marten/MartenMascot';
import { StaticIcon, type StaticIconName } from '../shared/components/icons/StaticIcons';
import { ToastViewport } from '../shared/components/toast/ToastViewport';
import { Tooltip, TooltipContent, TooltipTrigger } from '../shared/components/ui';
import { cn } from '../shared/lib/cn';
import { ActiveFocusPill } from './ActiveFocusPill';
import { CommandPalette } from './CommandPalette';
import { ShortcutsDialog } from './ShortcutsDialog';

const SIDEBAR_COLLAPSE_KEY = 'pyneath:sidebar-collapsed';

function toIconName(view: string): StaticIconName {
  if (
    view === 'home' ||
    view === 'return' ||
    view === 'projects' ||
    view === 'planner' ||
    view === 'habits' ||
    view === 'assistant' ||
    view === 'dashboard' ||
    view === 'settings' ||
    view === 'account'
  ) {
    return view;
  }
  return 'menu';
}

const mobileLabels: Partial<Record<View, string>> = {
  return: 'Hôm nay',
  projects: 'Sổ dự án',
  planner: 'Lịch ngày',
  habits: 'Thói quen',
  assistant: 'Marten',
  dashboard: 'Nhìn lại',
};

const unlistedTitles: Partial<Record<View, string>> = {
  survey: 'Khảo sát trải nghiệm',
  'workspace-init': 'Khởi tạo không gian',
};

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

export function AppLayout({
  view,
  onNavigate,
  onLogout,
  onNotice,
  children,
}: {
  view: View;
  onNavigate: (view: View | string) => void;
  session: AuthSession | null;
  onLogout: () => void;
  onNotice?: (message: string) => void;
  children: ReactNode;
}) {
  const contentRef = useRef<HTMLElement>(null);
  const bottomNavRef = useRef<HTMLElement>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const gChordTimerRef = useRef<number | null>(null);
  const gChordActiveRef = useRef(false);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSE_KEY, next ? '1' : '0');
      } catch {
        // Storage optional
      }
      return next;
    });
  }, []);

  const handleQuickFocus = useCallback(() => {
    const active = getActiveFocusSession();
    if (active && computeActiveRemainingSeconds(active, Date.now()) > 0) {
      onNavigate(`session/${active.id}`);
      return;
    }
    onNavigate('return');
    requestAnimationFrame(() => {
      const box = document.querySelector<HTMLTextAreaElement>('textarea[name="intention"], form textarea');
      box?.focus();
    });
  }, [onNavigate]);

  useEffect(() => {
    contentRef.current?.focus();
    setSidebarOpen(false);
    const titlePrefix = navigationItems.find(item => item.view === view)?.label ?? unlistedTitles[view] ?? 'Pyneath';
    document.title = `${titlePrefix} — Pyneath`;
  }, [view]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false);
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [sidebarOpen]);

  useEffect(() => {
    const clearChord = () => {
      gChordActiveRef.current = false;
      if (gChordTimerRef.current !== null) {
        window.clearTimeout(gChordTimerRef.current);
        gChordTimerRef.current = null;
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setShortcutsOpen(false);
        setPaletteOpen(open => !open);
        clearChord();
        return;
      }

      if (paletteOpen || shortcutsOpen || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableTarget(event.target) || document.querySelector('[role="dialog"]')) return;

      const key = event.key;
      if (gChordActiveRef.current) {
        const idx = Number.parseInt(key, 10) - 1;
        clearChord();
        if (idx >= 0 && idx < primaryNavigationItems.length) {
          event.preventDefault();
          onNavigate(primaryNavigationItems[idx].view);
          return;
        }
      }

      if (key.toLowerCase() === 'g') {
        gChordActiveRef.current = true;
        gChordTimerRef.current = window.setTimeout(clearChord, 800);
        return;
      }

      if (key === '[') {
        event.preventDefault();
        toggleSidebarCollapsed();
        return;
      }

      if (key === '?') {
        event.preventDefault();
        setPaletteOpen(false);
        setShortcutsOpen(open => !open);
        return;
      }

      if (key.toLowerCase() === 'f') {
        event.preventDefault();
        handleQuickFocus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearChord();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [handleQuickFocus, onNavigate, paletteOpen, shortcutsOpen, toggleSidebarCollapsed]);

  const isNavActive = (itemView: View) => view === itemView;

  const renderNavButton = (item: { view: View; label: string }, rail: boolean) => {
    const active = isNavActive(item.view);
    const btn = (
      <button
        key={item.view}
        type="button"
        className={cn(
          'relative flex items-center overflow-hidden rounded-xl text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60',
          rail ? 'h-10 w-10 justify-center p-0' : 'min-h-10 w-full gap-2.5 px-3 py-2 text-left',
          active
            ? 'text-[var(--sidebar-active-fg)] font-semibold'
            : 'text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-fg)]',
        )}
        aria-current={active ? 'page' : undefined}
        aria-label={rail ? item.label : undefined}
        onClick={() => onNavigate(item.view)}
      >
        {active && (
          <m.span
            layoutId={rail ? 'sidebar-active-pill' : 'sidebar-active-pill'}
            className="absolute inset-0 z-0 rounded-xl bg-[var(--sidebar-active-bg)] shadow-md"
            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
            aria-hidden="true"
          />
        )}
        <span className={cn('relative z-10 flex items-center', rail ? 'justify-center' : 'w-full min-w-0 gap-2.5')}>
          <StaticIcon name={toIconName(item.view)} size={18} />
          {!rail && <span className="truncate">{item.label}</span>}
        </span>
      </button>
    );

    if (!rail) return btn;

    return (
      <Tooltip key={item.view}>
        <TooltipTrigger asChild>{btn}</TooltipTrigger>
        <TooltipContent side="right">{item.label}</TooltipContent>
      </Tooltip>
    );
  };

  return (
    <div
      className={cn(
        'forest-shell flex min-h-dvh w-full flex-col bg-[image:var(--outer-shell-bg)] text-foreground',
        sidebarCollapsed && 'is-sidebar-collapsed',
      )}
    >
      <a
        href="#main-content"
        className="fixed -top-28 left-4 z-50 rounded-lg bg-background px-3 py-2 text-sm font-semibold text-foreground shadow-lg focus:top-3"
        onClick={event => {
          event.preventDefault();
          contentRef.current?.focus();
        }}
      >
        Đến nội dung chính
      </a>

      {/* Mobile Topbar */}
      <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 bg-[var(--sidebar-bg)] px-3.5 py-2 text-[var(--sidebar-fg)] lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--sidebar-border)] bg-white/8 text-[var(--sidebar-fg)] cursor-pointer"
            aria-label={sidebarOpen ? 'Đóng thanh chức năng' : 'Mở thanh chức năng'}
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(open => !open)}
          >
            <StaticIcon name="menu" size={19} />
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-[var(--sidebar-fg)] cursor-pointer"
            onClick={() => onNavigate('return')}
            aria-label="Pyneath, về hôm nay"
          >
            <svg width="20" height="24" viewBox="0 0 32 36" fill="none" aria-hidden="true" className="text-[#e4ba82]">
              <path d="M16 31V5M16 5 8 15h5L5 25h22l-8-10h5L16 5Z" stroke="currentColor" strokeWidth="2.1" />
            </svg>
            <span>Pyneath.</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--sidebar-border)] bg-white/8 text-[var(--sidebar-fg)] cursor-pointer"
            aria-label="Mở bảng lệnh nhanh"
            onClick={() => setPaletteOpen(true)}
          >
            <StaticIcon name="search" size={18} />
          </button>
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--sidebar-border)] bg-white/8 text-[var(--sidebar-fg)] cursor-pointer"
            aria-label="Cài đặt"
            aria-current={view === 'settings' ? 'page' : undefined}
            onClick={() => onNavigate('settings')}
          >
            <StaticIcon name="settings" size={18} />
          </button>
        </div>
      </header>

      <div className="flex min-h-[calc(100dvh-56px)] w-full flex-1 lg:min-h-dvh">
        {sidebarOpen && (
          <div
            className="fixed inset-x-0 top-14 bottom-0 z-34 bg-black/45 lg:hidden"
            aria-hidden="true"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Desktop Sticky Rail / Mobile Slide-over Sidebar */}
        <aside
          aria-label="Điều hướng không gian làm việc"
          className={cn(
            'fixed top-14 bottom-0 left-0 z-35 flex w-[236px] flex-col justify-between gap-4 bg-[var(--sidebar-bg)] px-3.5 py-4 text-[var(--sidebar-fg)] shadow-2xl transition-all duration-200 lg:sticky lg:top-0 lg:h-dvh lg:shrink-0 lg:translate-x-0 lg:bg-transparent lg:shadow-none',
            sidebarOpen ? 'translate-x-0' : '-translate-x-full',
            sidebarCollapsed ? 'lg:w-[72px] lg:items-center lg:px-2' : 'lg:w-[236px]',
          )}
        >
          {/* Top Zone */}
          <div className={cn('grid gap-2.5', sidebarCollapsed && 'lg:w-full lg:justify-items-center')}>
            <div
              className={cn(
                'flex items-center justify-between gap-2',
                sidebarCollapsed && 'lg:flex-col lg:gap-2.5',
              )}
            >
              {sidebarCollapsed ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--sidebar-fg)] transition-colors hover:bg-[var(--sidebar-hover)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                      onClick={() => onNavigate('return')}
                      aria-label="Pyneath, về hôm nay"
                    >
                      <svg width="20" height="24" viewBox="0 0 32 36" fill="none" aria-hidden="true" className="text-[#e4ba82]">
                        <path d="M16 31V5M16 5 8 15h5L5 25h22l-8-10h5L16 5Z" stroke="currentColor" strokeWidth="2.1" />
                      </svg>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">Pyneath — Về Hôm nay</TooltipContent>
                </Tooltip>
              ) : (
                <button
                  type="button"
                  className="inline-flex h-10 items-center gap-2 rounded-xl px-1.5 text-lg font-bold tracking-tight text-[var(--sidebar-fg)] transition-colors hover:bg-[var(--sidebar-hover)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                  onClick={() => onNavigate('return')}
                  aria-label="Pyneath, về hôm nay"
                >
                  <svg width="21" height="25" viewBox="0 0 32 36" fill="none" aria-hidden="true" className="text-[#e4ba82]">
                    <path d="M16 31V5M16 5 8 15h5L5 25h22l-8-10h5L16 5Z" stroke="currentColor" strokeWidth="2.1" />
                  </svg>
                  <span>Pyneath.</span>
                </button>
              )}

              {sidebarCollapsed ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="hidden h-10 w-10 items-center justify-center rounded-xl border border-[var(--sidebar-border)] bg-white/8 text-[var(--sidebar-muted)] transition-colors hover:bg-white/15 hover:text-[var(--sidebar-fg)] lg:inline-flex cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                      aria-label="Mở rộng thanh bên"
                      aria-pressed={sidebarCollapsed}
                      onClick={toggleSidebarCollapsed}
                    >
                      <StaticIcon name="panelLeftOpen" size={17} />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">Mở rộng thanh bên ([)</TooltipContent>
                </Tooltip>
              ) : (
                <button
                  type="button"
                  className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--sidebar-border)] bg-white/8 text-[var(--sidebar-muted)] transition-colors hover:bg-white/15 hover:text-[var(--sidebar-fg)] lg:inline-flex cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                  aria-label="Thu gọn thanh bên"
                  aria-pressed={sidebarCollapsed}
                  title="Thu gọn thanh bên ([)"
                  onClick={toggleSidebarCollapsed}
                >
                  <StaticIcon name="panelLeftClose" size={17} />
                </button>
              )}
            </div>

            {sidebarCollapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--sidebar-border)] bg-white/8 text-[var(--sidebar-muted)] transition-colors hover:bg-white/15 hover:text-[var(--sidebar-fg)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                    aria-label="Tìm nhanh (Ctrl+K)"
                    onClick={() => setPaletteOpen(true)}
                  >
                    <StaticIcon name="search" size={16} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">Tìm nhanh (Ctrl+K)</TooltipContent>
              </Tooltip>
            ) : (
              <button
                type="button"
                className="flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-[var(--sidebar-border)] bg-white/8 px-2.5 text-xs font-medium text-[var(--sidebar-muted)] transition-colors hover:border-white/25 hover:bg-white/14 hover:text-[var(--sidebar-fg)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                onClick={() => setPaletteOpen(true)}
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <StaticIcon name="search" size={15} />
                  <span className="truncate">Tìm nhanh…</span>
                </span>
                <kbd
                  aria-hidden="true"
                  className="rounded-md bg-white/12 px-1.5 py-0.5 text-[11px] font-semibold text-[var(--sidebar-fg)]"
                >
                  Ctrl+K
                </kbd>
              </button>
            )}

            {!sidebarCollapsed && (
              <div className="flex items-center gap-2.5 rounded-xl border border-[var(--sidebar-border)] bg-white/8 px-2.5 py-2">
                <MartenMascot size="sm" pose="idle" />
                <div className="min-w-0">
                  <strong className="block text-sm font-semibold text-[var(--sidebar-fg)]">Marten</strong>
                  <span className="block text-xs text-[var(--sidebar-muted)]">Bàn làm việc</span>
                </div>
              </div>
            )}
          </div>

          {/* Primary Navigation */}
          <nav
            className={cn(
              'flex flex-1 flex-col gap-1 overflow-y-auto py-1',
              sidebarCollapsed && 'lg:w-full lg:items-center',
            )}
            aria-label="Chức năng chính"
          >
            {primaryNavigationItems.map(item => renderNavButton(item, sidebarCollapsed))}
          </nav>

          {/* Footer Controls */}
          <div
            className={cn(
              'grid gap-2 border-t border-[var(--sidebar-border)] pt-3',
              sidebarCollapsed && 'lg:w-full lg:justify-items-center',
            )}
          >
            <ThemeSelect compact={sidebarCollapsed} className={!sidebarCollapsed ? 'w-full justify-start' : undefined} />

            <div
              className={cn(
                sidebarCollapsed ? 'grid w-full justify-items-center gap-1.5' : 'grid grid-cols-2 gap-1.5',
              )}
            >
              {sidebarCollapsed ? (
                <>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label="Cài đặt"
                        aria-current={view === 'settings' ? 'page' : undefined}
                        onClick={() => onNavigate('settings')}
                        className={cn(
                          'inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60',
                          view === 'settings'
                            ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-fg)]'
                            : 'border border-transparent bg-white/8 text-[var(--sidebar-fg)] hover:border-[var(--sidebar-border)] hover:bg-[var(--sidebar-hover)]',
                        )}
                      >
                        <StaticIcon name="settings" size={17} />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="right">Cài đặt</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label="Đăng xuất"
                        onClick={onLogout}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-transparent bg-white/8 text-[#f3d2b3] transition-colors hover:border-[var(--sidebar-border)] hover:bg-[var(--sidebar-hover)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                      >
                        <StaticIcon name="logout" size={17} />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="right">Đăng xuất</TooltipContent>
                  </Tooltip>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    aria-current={view === 'settings' ? 'page' : undefined}
                    onClick={() => onNavigate('settings')}
                    className={cn(
                      'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60',
                      view === 'settings'
                        ? 'bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-fg)]'
                        : 'border border-transparent bg-white/8 text-[var(--sidebar-fg)] hover:border-[var(--sidebar-border)] hover:bg-[var(--sidebar-hover)]',
                    )}
                  >
                    <StaticIcon name="settings" size={16} />
                    <span>Cài đặt</span>
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-transparent bg-white/8 px-2 text-xs font-semibold text-[#f3d2b3] transition-colors hover:border-[var(--sidebar-border)] hover:bg-[var(--sidebar-hover)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                  >
                    <StaticIcon name="logout" size={16} />
                    <span>Đăng xuất</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </aside>

        {/* Main Warm Paper Desk Sheet */}
        <div className="flex min-w-0 flex-1 flex-col p-2 pb-20 md:pb-2.5 lg:p-2.5 lg:pl-0">
          <main className="flex flex-1 flex-col min-w-0" id="main-content" ref={contentRef} tabIndex={-1}>
            <div className="relative flex-1 min-w-0 overflow-x-clip rounded-[20px] border border-border/80 bg-background px-4 py-5 text-foreground shadow-2xl sm:px-7 sm:py-7 lg:px-9 lg:py-8">
              <div
                aria-hidden="true"
                className="bg-paper-grain pointer-events-none absolute inset-0 rounded-[inherit] opacity-[0.025] dark:opacity-[0.032]"
              />
              <m.div
                key={view}
                className="relative z-10 min-w-0"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              >
                {children}
              </m.div>
            </div>
          </main>
        </div>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        ref={bottomNavRef}
        className="fixed inset-x-0 bottom-0 z-25 grid grid-cols-5 border-t border-border bg-background px-2 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] text-muted-foreground md:hidden"
        aria-label="Điều hướng nhanh"
      >
        {primaryNavigationItems
          .filter(item => ['return', 'projects', 'planner', 'assistant', 'dashboard'].includes(item.view))
          .map(item => {
            const active = isNavActive(item.view);
            return (
              <button
                type="button"
                key={item.view}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(item.view)}
                className={cn(
                  'flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                  active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <StaticIcon name={toIconName(item.view)} size={19} />
                <span className="truncate">{mobileLabels[item.view] ?? item.label}</span>
              </button>
            );
          })}
      </nav>

      <AnimatePresence>
        <ActiveFocusPill onOpenSession={id => onNavigate(`session/${id}`)} />
      </AnimatePresence>

      <CommandPalette
        open={paletteOpen}
        currentView={view}
        sidebarCollapsed={sidebarCollapsed}
        onClose={() => setPaletteOpen(false)}
        onNavigate={onNavigate}
        onToggleSidebar={toggleSidebarCollapsed}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onQuickFocus={handleQuickFocus}
        onNotice={onNotice}
      />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <ToastViewport />
    </div>
  );
}
