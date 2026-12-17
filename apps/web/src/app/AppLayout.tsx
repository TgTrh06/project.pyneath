import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, LayoutGroup, m } from 'motion/react';
import { MartenCopilotDrawer } from '../features/assistance/public-api';
import type { AuthSession } from '../shared/auth/auth';
import type { View } from '../shared/types/domain';
import {
  computeActiveRemainingSeconds,
  getActiveFocusSession,
  useActiveFocusSession,
} from '../shared/focus/activeSessionStore';
import { navigationItems, primaryNavigationItems } from './router';
import {
  PixelCornerTicks,
  PixelGrassCtaAccent,
  PixelPineLogo,
  SidebarPineHorizon,
} from '../shared/components/botanical/PineGrassAccents';
import { StaticIcon, type StaticIconName } from '../shared/components/icons/StaticIcons';
import { ToastViewport } from '../shared/components/toast/ToastViewport';
import { Tooltip, TooltipContent, TooltipTrigger } from '../shared/components/ui';
import { cn } from '../shared/lib/cn';
import { UI_SPRING, VIEW_TRANSITION } from '../shared/lib/motion';
import { ActiveFocusPill } from './ActiveFocusPill';
import { CommandPalette } from './CommandPalette';
import { ShortcutsDialog } from './ShortcutsDialog';
import { UserMenuPopover } from './UserMenuPopover';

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

const WORKSPACE_VIEWS = new Set<View>(['return', 'planner', 'projects', 'habits']);
const INSIGHT_VIEWS = new Set<View>(['assistant', 'dashboard']);

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

export function AppLayout({
  view,
  session,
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
  const [copilotOpen, setCopilotOpen] = useState(false);
  const activeSession = useActiveFocusSession();
  const hasLiveFocusPill = Boolean(activeSession && computeActiveRemainingSeconds(activeSession, Date.now()) > 0);
  const lockDesktopViewport = view === 'planner' || view === 'assistant';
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
      const box = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        '[data-quick-focus-input], input[name="intention"], textarea[name="intention"], form input, form textarea',
      );
      box?.focus();
    });
  }, [onNavigate]);

  useEffect(() => {
    contentRef.current?.focus();
    setSidebarOpen(false);
    if (view === 'assistant') setCopilotOpen(false);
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
        return;
      }

      if (key.toLowerCase() === 'm' && view !== 'assistant') {
        event.preventDefault();
        setCopilotOpen(open => !open);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearChord();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [handleQuickFocus, onNavigate, paletteOpen, shortcutsOpen, toggleSidebarCollapsed, view]);

  const workspaceItems = primaryNavigationItems.filter(item => WORKSPACE_VIEWS.has(item.view));
  const insightItems = primaryNavigationItems.filter(item => INSIGHT_VIEWS.has(item.view));
  const otherItems = primaryNavigationItems.filter(
    item => !WORKSPACE_VIEWS.has(item.view) && !INSIGHT_VIEWS.has(item.view),
  );

  const renderNavButton = (item: { view: View; label: string }, rail: boolean) => {
    const active = view === item.view;
    const btn = (
      <button
        key={item.view}
        type="button"
        className={cn(
          'relative flex items-center rounded-[2px] text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
          rail ? 'h-9 w-9 justify-center p-0' : 'h-9 w-full gap-2.5 px-2.5 text-left',
          active
            ? 'text-[var(--sidebar-active-fg)]'
            : 'text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-fg)]',
        )}
        aria-current={active ? 'page' : undefined}
        aria-label={rail ? item.label : undefined}
        onClick={() => onNavigate(item.view)}
      >
        {active && (
          <m.span
            layoutId="sidebar-active-pill"
            transition={UI_SPRING}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[2px] bg-[var(--sidebar-active-bg)]"
          />
        )}
        {active && !rail && (
          <m.span
            layoutId="sidebar-active-rail"
            transition={UI_SPRING}
            aria-hidden="true"
            className="pointer-events-none absolute left-0.5 top-1.5 bottom-1.5 w-0.5 rounded-full bg-primary"
          />
        )}
        <StaticIcon
          name={toIconName(item.view)}
          size={16}
          className={cn('relative z-10 shrink-0 transition-colors', active ? 'text-primary' : 'text-current')}
        />
        {!rail && <span className="relative z-10 truncate">{item.label}</span>}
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
        'forest-shell flex min-h-dvh w-full flex-col bg-[var(--sidebar-bg)] text-foreground',
        sidebarCollapsed && 'is-sidebar-collapsed',
      )}
    >
      <a
        href="#main-content"
        className="fixed -top-28 left-4 z-50 rounded-md border border-border bg-background px-3 py-1.5 text-[13px] font-medium text-foreground shadow-lg focus:top-3"
        onClick={event => {
          event.preventDefault();
          contentRef.current?.focus();
        }}
      >
        Đến nội dung chính
      </a>

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-3 border-b border-border bg-[var(--sidebar-bg)] px-3 text-[var(--sidebar-fg)] lg:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] text-foreground hover:bg-[var(--sidebar-hover)] cursor-pointer"
            aria-label={sidebarOpen ? 'Đóng thanh chức năng' : 'Mở thanh chức năng'}
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(open => !open)}
          >
            <StaticIcon name="menu" size={18} />
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground cursor-pointer"
            onClick={() => onNavigate('return')}
            aria-label="Pyneath, về hôm nay"
          >
            <PixelPineLogo className="h-[18px] w-[18px] text-primary" />
            <span>Pyneath.</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] text-muted-foreground hover:bg-[var(--sidebar-hover)] hover:text-foreground cursor-pointer"
            aria-label="Mở bảng lệnh nhanh"
            onClick={() => setPaletteOpen(true)}
          >
            <StaticIcon name="search" size={16} />
          </button>
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] text-muted-foreground hover:bg-[var(--sidebar-hover)] hover:text-foreground cursor-pointer"
            aria-label="Cài đặt"
            aria-current={view === 'settings' ? 'page' : undefined}
            onClick={() => onNavigate('settings')}
          >
            <StaticIcon name="settings" size={16} />
          </button>
        </div>
      </header>

      <div
        className={cn(
          'flex min-h-[calc(100dvh-48px)] w-full flex-1 lg:min-h-dvh',
          lockDesktopViewport && 'lg:h-dvh lg:overflow-hidden',
        )}
      >
        {sidebarOpen && (
          <div
            className="fixed inset-x-0 top-12 bottom-0 z-34 bg-black/35 lg:hidden"
            aria-hidden="true"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Comfortable Pro Sidebar: 248px expanded / 56px collapsed rail */}
        <aside
          aria-label="Điều hướng không gian làm việc"
          className={cn(
            'fixed top-12 bottom-0 left-0 z-35 flex w-[248px] flex-col justify-between gap-3 overflow-x-hidden border-r border-border bg-[var(--sidebar-bg)] px-3 py-3 text-[var(--sidebar-fg)] shadow-xl transition-all duration-150 lg:sticky lg:top-0 lg:h-dvh lg:shrink-0 lg:translate-x-0 lg:border-r-0 lg:shadow-none',
            sidebarOpen ? 'translate-x-0' : '-translate-x-full',
            sidebarCollapsed ? 'lg:w-[56px] lg:items-center lg:px-2' : 'lg:w-[248px]',
          )}
        >
          {/* Top Brand + Quick Search */}
          <div className={cn('grid gap-2', sidebarCollapsed && 'lg:w-full lg:justify-items-center')}>
            <div
              className={cn(
                'flex items-center',
                sidebarCollapsed ? 'justify-center' : 'justify-between gap-2 pl-1',
              )}
            >
              {!sidebarCollapsed && (
                <button
                  type="button"
                  onClick={() => onNavigate('return')}
                  aria-label="Pyneath, về hôm nay"
                  className="inline-flex h-9 items-center gap-2 rounded-[2px] px-1.5 text-[15px] font-semibold tracking-tight text-foreground transition-colors hover:bg-[var(--sidebar-hover)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                >
                  <PixelPineLogo className="h-[19px] w-[19px] text-primary" />
                  <span>Pyneath.</span>
                </button>
              )}

              {sidebarCollapsed ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="hidden h-9 w-9 items-center justify-center rounded-[2px] text-muted-foreground transition-colors hover:bg-[var(--sidebar-hover)] hover:text-foreground lg:inline-flex cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                      aria-label="Mở rộng thanh bên"
                      aria-pressed={sidebarCollapsed}
                      onClick={toggleSidebarCollapsed}
                    >
                      <StaticIcon name="panelLeftOpen" size={16} />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">Mở rộng thanh bên ([)</TooltipContent>
                </Tooltip>
              ) : (
                <button
                  type="button"
                  className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-[2px] text-muted-foreground transition-colors hover:bg-[var(--sidebar-hover)] hover:text-foreground lg:inline-flex cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                  aria-label="Thu gọn thanh bên"
                  aria-pressed={sidebarCollapsed}
                  title="Thu gọn thanh bên ([)"
                  onClick={toggleSidebarCollapsed}
                >
                  <StaticIcon name="panelLeftClose" size={16} />
                </button>
              )}
            </div>

            {sidebarCollapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-[2px] text-muted-foreground transition-colors hover:bg-[var(--sidebar-hover)] hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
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
                className="flex h-9 w-full items-center justify-between gap-2 rounded-[2px] border border-border/80 bg-background/70 px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                onClick={() => setPaletteOpen(true)}
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <StaticIcon name="search" size={14} />
                  <span className="truncate">Tìm nhanh…</span>
                </span>
                <kbd
                  aria-hidden="true"
                  className="rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10px] font-medium text-muted-foreground"
                >
                  Ctrl K
                </kbd>
              </button>
            )}
          </div>

          {/* 2 Semantic Navigation Groups */}
          <LayoutGroup id="sidebar-nav">
            <nav
              className={cn(
                'flex flex-1 flex-col gap-3 overflow-y-auto py-1',
                sidebarCollapsed && 'lg:w-full lg:items-center lg:gap-1',
              )}
              aria-label="Chức năng chính"
            >
              <div className={cn('grid gap-0.5', sidebarCollapsed && 'lg:justify-items-center')}>
                {!sidebarCollapsed && (
                  <span className="px-2.5 pb-1 text-[11px] font-medium text-muted-foreground">Không gian</span>
                )}
                {workspaceItems.map(item => renderNavButton(item, sidebarCollapsed))}
              </div>

              <div className={cn('grid gap-0.5', sidebarCollapsed && 'lg:justify-items-center')}>
                {!sidebarCollapsed && (
                  <span className="px-2.5 pb-1 text-[11px] font-medium text-muted-foreground">Trí tuệ &amp; Tổng kết</span>
                )}
                {insightItems.map(item => renderNavButton(item, sidebarCollapsed))}
                {otherItems.map(item => renderNavButton(item, sidebarCollapsed))}
              </div>
            </nav>
          </LayoutGroup>

          {/* Soft Full-Bleed 2D Pine Horizon + Single Unified User Menu Footer */}
          <div className={cn('flex w-full min-w-0 flex-col gap-1', sidebarCollapsed && 'lg:items-center')}>
            {!sidebarCollapsed && <SidebarPineHorizon className="-mx-3 -mb-1 hidden w-auto lg:block" />}
            <div
              className={cn(
                'border-t border-border pt-2',
                sidebarCollapsed && 'lg:flex lg:w-full lg:justify-center',
              )}
            >
            <UserMenuPopover
              session={session}
              collapsed={sidebarCollapsed}
              activeView={view}
              onNavigate={v => onNavigate(v)}
              onOpenShortcuts={() => setShortcutsOpen(true)}
              onLogout={onLogout}
            />
            </div>
          </div>
        </aside>

        {/* Linear Subtle Inset Workspace Panel */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col pb-16 md:pb-0 lg:py-1.5 lg:pr-1.5">
          <main className="flex min-h-0 min-w-0 flex-1 flex-col" id="main-content" ref={contentRef} tabIndex={-1}>
            <div className="workspace-canopy-aura flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip bg-background text-foreground lg:rounded-[2px] lg:border lg:border-border">
              <m.div
                key={view}
                className="flex min-h-0 min-w-0 flex-1 flex-col"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={VIEW_TRANSITION}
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
        className="fixed inset-x-0 bottom-0 z-25 grid grid-cols-5 border-t border-border bg-background px-1.5 pt-1 pb-[calc(6px+env(safe-area-inset-bottom))] text-muted-foreground md:hidden"
        aria-label="Điều hướng nhanh"
      >
        {primaryNavigationItems
          .filter(item => ['return', 'projects', 'planner', 'assistant', 'dashboard'].includes(item.view))
          .map(item => {
            const active = view === item.view;
            return (
              <button
                type="button"
                key={item.view}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(item.view)}
                className={cn(
                  'flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[2px] px-1 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                  active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <StaticIcon name={toIconName(item.view)} size={18} />
                <span className="truncate">{mobileLabels[item.view] ?? item.label}</span>
              </button>
            );
          })}
      </nav>

      <AnimatePresence>
        <ActiveFocusPill onOpenSession={id => onNavigate(`session/${id}`)} />
      </AnimatePresence>

      {view !== 'assistant' && !copilotOpen && (
        <button
          type="button"
          onClick={() => setCopilotOpen(true)}
          title="Mở khung trò chuyện nhanh với Marten (M)"
          className={cn(
            'group fixed right-4 z-25 inline-flex h-10 cursor-pointer items-center gap-2 overflow-visible rounded-[2px] border border-border bg-popover/95 px-3.5 text-xs font-semibold text-popover-foreground shadow-md backdrop-blur-sm transition-colors hover:border-primary/60 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30',
            hasLiveFocusPill ? 'hidden md:inline-flex md:bottom-16' : 'bottom-20 md:bottom-4',
          )}
        >
          <PixelCornerTicks />
          <PixelGrassCtaAccent />
          <StaticIcon name="assistant" size={15} className="text-primary" />
          <span>Hỏi Marten</span>
        </button>
      )}

      <MartenCopilotDrawer
        open={copilotOpen}
        onClose={() => setCopilotOpen(false)}
        onExpandFull={() => {
          setCopilotOpen(false);
          onNavigate('assistant');
        }}
        onNavigate={targetView => {
          setCopilotOpen(false);
          onNavigate(targetView);
        }}
        onSession={id => {
          setCopilotOpen(false);
          onNavigate(`session/${id}`);
        }}
        onNotice={onNotice ?? (() => {})}
      />

      <CommandPalette
        open={paletteOpen}
        currentView={view}
        sidebarCollapsed={sidebarCollapsed}
        onClose={() => setPaletteOpen(false)}
        onNavigate={onNavigate}
        onToggleSidebar={toggleSidebarCollapsed}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenCopilot={() => {
          if (view === 'assistant') return;
          setCopilotOpen(true);
        }}
        onQuickFocus={handleQuickFocus}
        onNotice={onNotice}
      />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <ToastViewport />
    </div>
  );
}
