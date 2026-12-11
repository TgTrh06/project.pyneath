import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { AuthSession } from '../shared/auth/auth';
import type { View } from '../shared/types/domain';
import {
  coworkingNavigationItems,
  navigationItems,
  primaryNavigationItems,
} from './router';
import { ThemeSelect } from '../shared/theme/ThemeSelect';
import { MartenMascot } from '../shared/components/marten/MartenMascot';
import { StaticIcon, type StaticIconName } from '../shared/components/icons/StaticIcons';
import '../shared/styles/forest-pages.css';
import './app-forest.css';

function toIconName(view: string): StaticIconName {
  if (
    view === 'home' ||
    view === 'return' ||
    view === 'projects' ||
    view === 'planner' ||
    view === 'habits' ||
    view === 'assistant' ||
    view === 'dashboard' ||
    view === 'camps' ||
    view === 'pacts' ||
    view === 'memory' ||
    view === 'settings' ||
    view === 'account'
  ) {
    return view;
  }
  return 'menu';
}

const mobileLabels: Partial<Record<View, string>> = {
  return: 'Hôm nay',
  projects: 'Dự án',
  planner: 'Lịch',
  assistant: 'Agent',
  dashboard: 'Phân tích',
};

export function AppLayout({
  view,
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
  const shellRef = useRef<HTMLDivElement>(null);
  const bottomNavRef = useRef<HTMLElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  const accountMenuId = useId();
  const [menu, setMenu] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!menu) return;
    const closeOutside = (event: PointerEvent) => {
      if (!accountRef.current?.contains(event.target as Node)) setMenu(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setMenu(false);
      requestAnimationFrame(() => accountButtonRef.current?.focus());
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menu]);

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
    setMenu(false);
    setSidebarOpen(false);
    document.title = (navigationItems.find(item => item.view === view)?.label ?? 'Pyneath') + ' — Pyneath';
  }, [view]);

  const isNavActive = (itemView: View) =>
    view === itemView ||
    (itemView === 'pacts' && view === 'pact') ||
    (itemView === 'camps' && ['camp', 'invite'].includes(view));

  const renderSidebarButton = (item: { view: View; label: string }) => {
    const active = isNavActive(item.view);
    return (
      <button
        key={item.view}
        type="button"
        className={active ? 'nav-item active' : 'nav-item'}
        aria-current={active ? 'page' : undefined}
        onClick={() => onNavigate(item.view)}
      >
        <StaticIcon name={toIconName(item.view)} size={20} />
        <span>{item.label}</span>
      </button>
    );
  };

  const accountControl = (
    <div ref={accountRef} className="forest-account-control">
      <button
        ref={accountButtonRef}
        type="button"
        className="secondary forest-account-button"
        aria-label="Tài khoản"
        aria-expanded={menu}
        aria-controls={accountMenuId}
        aria-current={view === 'settings' ? 'page' : undefined}
        onClick={() => setMenu(value => !value)}
      >
        <StaticIcon name="account" size={18} />
        <span>Tài khoản</span>
        <span className="account-chevron" aria-hidden="true" />
      </button>
      {menu && (
        <div id={accountMenuId} className="forest-account-menu" aria-label="Tài khoản">
          <button
            type="button"
            className={view === 'settings' ? 'account-menu-item active' : 'account-menu-item'}
            aria-current={view === 'settings' ? 'page' : undefined}
            onClick={() => {
              setMenu(false);
              onNavigate('settings');
            }}
          >
            <StaticIcon name="settings" size={18} />
            <span>Cài đặt</span>
          </button>
          <button
            type="button"
            className="account-menu-item account-menu-logout"
            onClick={() => {
              setMenu(false);
              onLogout();
            }}
          >
            <StaticIcon name="logout" size={18} />
            <span>Đăng xuất</span>
          </button>
        </div>
      )}
    </div>
  );

  const isReturn = ['return', 'login', 'register'].includes(view);

  return (
    <div
      ref={shellRef}
      className={`site-shell forest-shell forest-app pm-shell forest-place-${view}${isReturn ? ' forest-shell-return' : ' forest-page-shell'}`}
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

      <header className="site-header app-topbar">
        <div className="site-header-inner pm-topbar-inner">
          <div className="pm-topbar-left">
            <button
              type="button"
              className="secondary pm-sidebar-toggle"
              aria-label={sidebarOpen ? 'Đóng thanh chức năng' : 'Mở thanh chức năng'}
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(open => !open)}
            >
              <StaticIcon name="menu" size={20} />
            </button>
            <button className="brand" onClick={() => onNavigate('return')} aria-label="Pyneath, về hôm nay">
              <svg width="26" height="30" viewBox="0 0 32 36" fill="none" aria-hidden="true">
                <path d="M16 31V5M16 5 8 15h5L5 25h22l-8-10h5L16 5Z" stroke="currentColor" strokeWidth="2" />
              </svg>
              <span>Pyneath.</span>
            </button>
          </div>
          <div className="header-actions pm-system-actions">
            <ThemeSelect />
            {accountControl}
          </div>
        </div>
      </header>

      <div className="pm-shell-body">
        {sidebarOpen && <div className="pm-sidebar-backdrop" aria-hidden="true" onClick={() => setSidebarOpen(false)} />}
        <aside className={`pm-sidebar${sidebarOpen ? ' is-open' : ''}`} aria-label="Chức năng ứng dụng">
          <div className="pm-sidebar-mascot">
            <MartenMascot size="sm" pose="idle" />
            <div>
              <strong>Marten</strong>
              <span>Không gian làm việc</span>
            </div>
          </div>
          <nav className="pm-sidebar-nav" aria-label="Điều hướng chức năng">
            {primaryNavigationItems.map(renderSidebarButton)}
            <p className="pm-sidebar-section-label">Co-working & Cam kết</p>
            {coworkingNavigationItems.map(renderSidebarButton)}
          </nav>
          <div className="pm-sidebar-footer">
            <p className="field-hint">Calm Botanical Precision</p>
          </div>
        </aside>

        <div className="app-main-column pm-main-column">
          {view === 'camp' && (
            <div className="camp-context-bar">
              <button type="button" className="camp-back" onClick={() => onNavigate('camps')}>
                <span aria-hidden="true">←</span> Các Camp của bạn
              </button>
            </div>
          )}
          <main className="content" id="main-content" ref={contentRef} tabIndex={-1}>
            <div className={`pm-inner-surface ${isReturn ? 'pm-return-content' : 'forest-page-content'}`}>
              {children}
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
    </div>
  );
}
