import { useEffect, useRef, useState, type ReactNode } from 'react';
import { m } from 'motion/react';
import { ChevronRight, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import type { AuthSession } from '../shared/auth/auth';
import { PyneathLogo } from '../shared/components/brand/BrandMark';
import { StaticIcon } from '../shared/components/icons/StaticIcons';
import { ToastViewport } from '../shared/components/toast/ToastViewport';
import { cn } from '../shared/lib/cn';
import { VIEW_TRANSITION } from '../shared/lib/motion';
import { ThemeToggle } from '../shared/theme/ThemeSelect';
import type { AppRoute, View } from '../shared/types/domain';
import { getDefaultHashForRole, getNavigationItemsForRole, isNavItemActive, type NavItem } from './router';
import { UserMenuPopover } from './UserMenuPopover';

function buildBreadcrumb(route: AppRoute, navItems: NavItem[]): { section: string; detail?: string } {
  if (route.view === 'settings') return { section: 'Cài đặt tài khoản & OCR' };
  const matched = navItems.find(item => isNavItemActive(item, route));
  const section =
    matched?.label ??
    (route.view === 'vendor'
      ? 'Hồ sơ đã nộp'
      : route.view === 'accountant'
        ? 'Hàng đợi đối chiếu'
        : 'Hàng đợi phê duyệt');
  if (route.id) {
    return { section, detail: `Chi tiết #${route.id.slice(0, 8).toUpperCase()}` };
  }
  return { section };
}

function groupNavItems(items: NavItem[]): Array<{ label: string; items: NavItem[] }> {
  const groups: Array<{ label: string; items: NavItem[] }> = [];
  for (const item of items) {
    const label = item.group ?? 'Chung';
    const existing = groups.find(g => g.label === label);
    if (existing) existing.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

export function AppLayout({
  route,
  session,
  onNavigate,
  onLogout,
  children,
}: {
  route: AppRoute;
  onNavigate: (view: View | string) => void;
  session: AuthSession | null;
  onLogout: () => void;
  children: ReactNode;
}) {
  const contentRef = useRef<HTMLElement>(null);
  const navItems = getNavigationItemsForRole(session?.role);
  const navGroups = groupNavItems(navItems);
  const defaultHash = getDefaultHashForRole(session?.role);
  const breadcrumb = buildBreadcrumb(route, navItems);

  const isDetailPage = Boolean(route.id);
  const [manualCollapsed, setManualCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const sidebarCollapsed = isDetailPage ? true : manualCollapsed;

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [route.view, route.section, route.id]);

  useEffect(() => {
    contentRef.current?.focus();
    document.title = `${breadcrumb.detail ? `${breadcrumb.detail} · ` : ''}${breadcrumb.section} — Pyneath`;
  }, [breadcrumb.section, breadcrumb.detail]);

  const roleChip =
    session?.role === 'admin'
      ? 'Checker · Admin'
      : session?.role === 'accountant'
        ? 'Maker · Kế toán'
        : 'Nhà cung cấp';

  const renderNavGroups = (collapsed: boolean, onSelect?: () => void) => (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-2.5 py-3">
      {navGroups.map(group => (
        <div key={group.label} className="grid gap-1">
          {!collapsed && (
            <span className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-sidebar-muted">
              {group.label}
            </span>
          )}
          {group.items.map(item => {
            const active = isNavItemActive(item, route);
            return (
              <button
                key={item.key}
                type="button"
                data-testid={`nav-tab-${item.key}`}
                aria-current={active ? 'page' : undefined}
                aria-label={collapsed ? item.label : undefined}
                title={collapsed ? item.label : undefined}
                onClick={() => {
                  onSelect?.();
                  onNavigate(item.hash);
                }}
                className={cn(
                  'group flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  collapsed && 'justify-center px-0',
                  active
                    ? 'bg-sidebar-active text-sidebar-active-foreground font-semibold'
                    : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-foreground',
                )}
              >
                <StaticIcon
                  name={item.icon}
                  size={16}
                  className={cn('shrink-0', active ? 'text-primary' : 'text-sidebar-muted group-hover:text-sidebar-foreground')}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex min-h-dvh w-full bg-background text-foreground">
      <a
        href="#main-content"
        className="fixed -top-28 left-4 z-50 rounded-md border border-border bg-card px-3 py-1.5 text-[13px] font-medium text-foreground shadow-lg focus:top-3"
        onClick={event => {
          event.preventDefault();
          contentRef.current?.focus();
        }}
      >
        Đến nội dung chính
      </a>

      {/* Desktop Collapsible Left Sidebar */}
      <aside
        data-testid="portal-sidebar"
        data-collapsed={sidebarCollapsed ? 'true' : 'false'}
        aria-label="Điều hướng Pyneath"
        className={cn(
          'hidden md:flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 sticky top-0 h-dvh z-20 no-print',
          sidebarCollapsed ? 'w-16' : 'w-[240px]',
        )}
      >
        <div
          className={cn(
            'flex h-[52px] shrink-0 items-center border-b border-sidebar-border px-3',
            sidebarCollapsed ? 'justify-center' : 'justify-between',
          )}
        >
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-2 rounded-md py-1 text-[15px] font-bold tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => onNavigate(defaultHash)}
            aria-label="Pyneath, về trang làm việc chính"
          >
            <PyneathLogo className="h-6 w-6 shrink-0 text-primary" />
            {!sidebarCollapsed && <span>Pyneath</span>}
          </button>
          {!sidebarCollapsed && !isDetailPage && (
            <button
              type="button"
              onClick={() => setManualCollapsed(true)}
              aria-label="Thu gọn thanh điều hướng"
              title="Thu gọn thanh điều hướng"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-sidebar-muted hover:bg-sidebar-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {renderNavGroups(sidebarCollapsed)}

        <div className="shrink-0 border-t border-sidebar-border p-2.5">
          {!sidebarCollapsed ? (
            <div className="flex items-center justify-between gap-2 rounded-md bg-muted/60 px-2.5 py-2">
              <div className="min-w-0">
                <p className="m-0 truncate text-[11px] font-semibold text-foreground">{session?.organizationName ?? 'Doanh nghiệp'}</p>
                <p className="m-0 text-[10.5px] text-muted-foreground">{roleChip}</p>
              </div>
            </div>
          ) : !isDetailPage ? (
            <button
              type="button"
              onClick={() => setManualCollapsed(false)}
              aria-label="Mở rộng thanh điều hướng"
              title="Mở rộng thanh điều hướng"
              className="mx-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-sidebar-muted hover:bg-sidebar-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </aside>

      {/* Mobile Slide-in Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden no-print" role="dialog" aria-modal="true" aria-label="Menu điều hướng di động">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-[264px] max-w-[85vw] flex-col border-r border-sidebar-border bg-sidebar shadow-2xl">
            <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-sidebar-border px-4">
              <div className="flex items-center gap-2 text-[15px] font-bold tracking-tight text-foreground">
                <PyneathLogo className="h-6 w-6 text-primary" />
                <span>Pyneath</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Đóng menu"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {renderNavGroups(false, () => setMobileMenuOpen(false))}
            <div className="shrink-0 border-t border-sidebar-border p-3 text-[11px] text-muted-foreground">
              <strong className="block truncate text-foreground">{session?.organizationName}</strong>
              <span>{roleChip}</span>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Thin Top Breadcrumb Bar (52px) */}
        <header
          data-testid="portal-topbar"
          className="sticky top-0 z-30 flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-border bg-card/90 px-3 sm:px-6 backdrop-blur-md no-print"
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <nav aria-label="Đường dẫn trang" className="flex min-w-0 items-center gap-1.5 text-[13px]">
              <button
                type="button"
                onClick={() => onNavigate(defaultHash)}
                className="hidden cursor-pointer text-muted-foreground transition-colors hover:text-foreground sm:inline"
              >
                Pyneath
              </button>
              <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground/70 sm:inline" aria-hidden="true" />
              <span className={cn('truncate', breadcrumb.detail ? 'text-muted-foreground' : 'font-semibold text-foreground')}>
                {breadcrumb.section}
              </span>
              {breadcrumb.detail && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" aria-hidden="true" />
                  <span className="truncate font-mono text-xs font-semibold text-foreground">
                    {breadcrumb.detail}
                  </span>
                </>
              )}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href="#home"
              className="hidden rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:inline-flex"
            >
              Trang chủ
            </a>
            <ThemeToggle />
            <UserMenuPopover
              session={session}
              activeView={route.view}
              onNavigate={view => onNavigate(view)}
              onLogout={onLogout}
            />
          </div>
        </header>

        <main
          id="main-content"
          ref={contentRef}
          tabIndex={-1}
          className="relative flex min-w-0 flex-1 flex-col focus:outline-none"
        >
          <m.div
            key={`${route.view}-${route.section ?? ''}-${route.id ?? ''}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={VIEW_TRANSITION}
            className="flex min-w-0 flex-1 flex-col"
          >
            {children}
          </m.div>
        </main>
      </div>

      <ToastViewport />
    </div>
  );
}
