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
import { ActiveFocusPill } from './ActiveFocusPill';
import { CommandPalette } from './CommandPalette';
import { ShortcutsDialog } from './ShortcutsDialog';
import '../shared/styles/forest-pages.css';
import './app-forest.css';
import './power-shell.css';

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
  const shellRef = useRef<HTMLDivElement>(null);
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
      const box = document.querySelector<HTMLTextAreaElement>('.return-composer textarea');
      box?.focus();
    });
  }, [onNavigate]);

  useEffect(() => {
    const nav = bottomNavRef.current;
    if (!nav || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      shellRef.current?.style.setProperty(
        '--mobile-nav-height',
        `${Math.max(72, nav.getBoundingClientRect().height)}px`,
      );
    });
    observer.observe(nav);
    return () => observer.disconnect();
  }, [view]);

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
      if (isEditableTarget(event.target) || document.querySelector('dialog[open]')) return;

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

  const renderSidebarButton = (item: { view: View; label: string }) => {
    const active = isNavActive(item.view);
    return (
      <button
        key={item.view}
        type="button"
        className={active ? 'nav-item active' : 'nav-item'}
        aria-current={active ? 'page' : undefined}
        aria-label={item.label}
        title={sidebarCollapsed ? item.label : undefined}
        onClick={() => onNavigate(item.view)}
      >
        {active && (
          <m.span
            layoutId="sidebar-active-pill"
            className="pm-sidebar-active-pill"
            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
            aria-hidden="true"
          />
        )}
        <span className="pm-nav-item-content">
          <StaticIcon name={toIconName(item.view)} size={19} />
          <span className="pm-nav-label-text">{item.label}</span>
        </span>
      </button>
    );
  };

  const isReturn = ['return', 'login', 'register'].includes(view);

  return (
    <div
      ref={shellRef}
      className={`site-shell forest-shell forest-app pm-shell forest-place-${view}${isReturn ? ' forest-shell-return' : ' forest-page-shell'}${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}
    >
      <a
        className="skip-link"
        href="#main-content"
        onClick={event => {
          event.preventDefault();
          contentRef.current?.focus();
        }}
      >
        Đến nội dung chính
      </a>

      <header className="pm-mobile-topbar">
        <div className="pm-topbar-left">
          <button
            type="button"
            className="pm-sidebar-toggle"
            aria-label={sidebarOpen ? 'Đóng thanh chức năng' : 'Mở thanh chức năng'}
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(open => !open)}
          >
            <StaticIcon name="menu" size={20} />
          </button>
          <button className="brand" onClick={() => onNavigate('return')} aria-label="Pyneath, về hôm nay">
            <svg width="22" height="26" viewBox="0 0 32 36" fill="none" aria-hidden="true">
              <path d="M16 31V5M16 5 8 15h5L5 25h22l-8-10h5L16 5Z" stroke="currentColor" strokeWidth="2.1" />
            </svg>
            <span>Pyneath.</span>
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="pm-mobile-settings-btn"
            aria-label="Mở bảng lệnh nhanh"
            onClick={() => setPaletteOpen(true)}
          >
            <StaticIcon name="search" size={18} />
          </button>
          <button
            type="button"
            className="pm-mobile-settings-btn"
            aria-label="Cài đặt"
            aria-current={view === 'settings' ? 'page' : undefined}
            onClick={() => onNavigate('settings')}
          >
            <StaticIcon name="settings" size={18} />
          </button>
        </div>
      </header>

      <div className="pm-shell-body">
        {sidebarOpen && <div className="pm-sidebar-backdrop" aria-hidden="true" onClick={() => setSidebarOpen(false)} />}
        <aside className={`pm-sidebar${sidebarOpen ? ' is-open' : ''}`} aria-label="Điều hướng không gian làm việc">
          <div className="pm-sidebar-top">
            <div className="pm-sidebar-header-row">
              <button className="brand pm-sidebar-brand" onClick={() => onNavigate('return')} aria-label="Pyneath, về hôm nay">
                <svg width="22" height="26" viewBox="0 0 32 36" fill="none" aria-hidden="true">
                  <path d="M16 31V5M16 5 8 15h5L5 25h22l-8-10h5L16 5Z" stroke="currentColor" strokeWidth="2.1" />
                </svg>
                <span>Pyneath.</span>
              </button>
              <button
                type="button"
                className="pm-rail-toggle-btn"
                aria-label={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
                aria-pressed={sidebarCollapsed}
                title={sidebarCollapsed ? 'Mở rộng thanh bên ([)' : 'Thu gọn thanh bên ([)'}
                onClick={toggleSidebarCollapsed}
              >
                <StaticIcon name={sidebarCollapsed ? 'panelLeftOpen' : 'panelLeftClose'} size={17} />
              </button>
            </div>

            <button
              type="button"
              className="pm-cmd-trigger"
              aria-label={sidebarCollapsed ? 'Tìm nhanh (Ctrl+K)' : undefined}
              title={sidebarCollapsed ? 'Tìm nhanh (Ctrl+K)' : undefined}
              onClick={() => setPaletteOpen(true)}
            >
              <span className="pm-cmd-trigger-left">
                <StaticIcon name="search" size={15} />
                <span className="pm-cmd-trigger-text">Tìm nhanh…</span>
              </span>
              <kbd className="pm-cmd-trigger-kbd" aria-hidden="true">
                Ctrl+K
              </kbd>
            </button>

            <div className="pm-sidebar-mascot">
              <MartenMascot size="sm" pose="idle" />
              <div>
                <strong>Marten</strong>
                <span>Bàn làm việc</span>
              </div>
            </div>
          </div>

          <nav className="pm-sidebar-nav" aria-label="Chức năng chính">
            {primaryNavigationItems.map(renderSidebarButton)}
          </nav>

          <div className="pm-sidebar-footer">
            <ThemeSelect />
            <div className="pm-sidebar-account-row">
              <button
                type="button"
                className={view === 'settings' ? 'pm-utility-btn active' : 'pm-utility-btn'}
                aria-current={view === 'settings' ? 'page' : undefined}
                aria-label="Cài đặt"
                title={sidebarCollapsed ? 'Cài đặt' : undefined}
                onClick={() => onNavigate('settings')}
              >
                <StaticIcon name="settings" size={17} />
                <span>Cài đặt</span>
              </button>
              <button
                type="button"
                className="pm-utility-btn pm-utility-btn--logout"
                aria-label="Đăng xuất"
                title={sidebarCollapsed ? 'Đăng xuất' : undefined}
                onClick={onLogout}
              >
                <StaticIcon name="logout" size={17} />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>
        </aside>

        <div className="app-main-column pm-main-column">
          <main className="content" id="main-content" ref={contentRef} tabIndex={-1}>
            <div className={`pm-inner-surface ${isReturn ? 'pm-return-content' : 'forest-page-content'}`}>
              <m.div
                key={view}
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

      <nav ref={bottomNavRef} className="forest-bottom-nav" aria-label="Điều hướng nhanh">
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
              >
                <StaticIcon name={toIconName(item.view)} size={20} />
                <span>{mobileLabels[item.view] ?? item.label}</span>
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
