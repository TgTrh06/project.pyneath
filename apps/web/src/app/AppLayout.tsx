import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, FileUp, Menu, Plus } from 'lucide-react';
import { expensesApi } from '../shared/api/expenses';
import type { AuthSession } from '../shared/auth/auth';
import { ToastViewport } from '../shared/components/toast/ToastViewport';
import { Button } from '../shared/components/ui';
import { cn } from '../shared/lib/cn';
import { ThemeToggle } from '../shared/theme/ThemeSelect';
import type { AppRoute } from '../shared/types/domain';
import { CommandPalette } from './CommandPalette';
import { AppSidebar, type SidebarBadges } from './navigation/AppSidebar';
import { useSidebarState } from './navigation/useSidebarState';
import { NotificationBell } from './NotificationBell';
import { getNavigationItemsForRole, isNavItemActive } from './router';
import { UserMenuPopover } from './UserMenuPopover';

export function AppLayout({
  route,
  session,
  detailLabel,
  onNavigate,
  onPrefetch,
  onLogout,
  children,
}: {
  route: AppRoute;
  session: AuthSession;
  detailLabel?: string;
  onNavigate: (hash: string) => void;
  onPrefetch?: (hash: string) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const main = useRef<HTMLElement>(null);
  const [importantUnread, setImportantUnread] = useState(0);
  const [badges, setBadges] = useState<SidebarBadges>({});
  const { compact, toggle, mobileOpen, setMobileOpen } = useSidebarState(session, route.id);
  const items = getNavigationItemsForRole(session.role);
  const current = items.find(item => isNavItemActive(item, route)) ?? items[0];
  const section = current.group ?? 'Tài khoản';
  const title = route.id ? detailLabel ?? 'Chi tiết khoản chi phí' : current.label;
  const vendor = session.role === 'vendor';
  const mobileBottomItems = items.slice(0, 5);
  const leavingMenu = useRef(false);

  const refreshSidebarCounts = useCallback(async () => {
    try {
      const counts = await expensesApi.getSidebarCounts();
      setBadges({
        reviewQueue: counts.reviewQueueCount,
        fraudAlerts: counts.fraudAlertCount,
        vendorActions: counts.vendorActionCount,
        notifications: counts.unreadNotifications,
      });
    } catch {
      // Quietly ignore transient count refresh failure.
    }
  }, []);

  const handleUnreadChange = useCallback((count: number) => {
    setBadges(prev => (prev.notifications === count ? prev : { ...prev, notifications: count }));
  }, []);

  const handleBellActivity = useCallback(() => {
    void refreshSidebarCounts();
  }, [refreshSidebarCounts]);

  useEffect(() => {
    void refreshSidebarCounts();
  }, [route.view, route.id, refreshSidebarCounts]);

  useEffect(() => {
    if (mobileOpen) leavingMenu.current = true;
    setMobileOpen(false);
    main.current?.scrollTo({ top: 0 });
    main.current?.focus();
  }, [route.view, route.section, route.id, setMobileOpen]);

  useEffect(() => {
    document.title = importantUnread > 0 ? `(${importantUnread}) ${title} · Verune` : `${title} · Verune`;
  }, [title, importantUnread]);

  return (
    <div className="shell-enter flex h-svh w-full overflow-hidden bg-sidebar text-foreground">
      <a
        href="#main-content"
        className="fixed -top-28 left-4 z-[90] rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground shadow-sm focus:top-3"
        onClick={event => {
          event.preventDefault();
          main.current?.focus();
        }}
      >
        Đến nội dung chính
      </a>

      <aside
        data-testid="portal-sidebar"
        data-collapsed={compact}
        aria-label="Điều hướng Verune"
        className={cn(
          'no-print hidden h-svh shrink-0 flex-col overflow-y-auto bg-sidebar transition-[width] duration-200 lg:flex',
          compact ? 'w-16' : 'w-[240px]',
        )}
      >
        <AppSidebar
          route={route}
          session={session}
          items={items}
          compact={compact}
          badges={badges}
          toggle={toggle}
          navigate={onNavigate}
          onPrefetch={onPrefetch}
        />
      </aside>

      {/* Square UI Mainline Inset Canvas Wrapper — Outer frame & borders remain 100% locked */}
      <div className="flex h-svh min-w-0 flex-1 overflow-hidden lg:p-2">
        <div
          className={cn(
            'flex h-full w-full min-w-0 flex-col overflow-hidden bg-background text-foreground lg:rounded-xl lg:border lg:border-border/90 lg:shadow-sm',
            vendor && 'max-md:pb-[calc(4rem+env(safe-area-inset-bottom))]',
          )}
        >
          <header className="no-print flex h-13 shrink-0 items-center justify-between gap-2 border-b border-border bg-background px-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-1.5">
              <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
                <Dialog.Trigger asChild>
                  <button
                    type="button"
                    aria-label="Mở menu điều hướng"
                    className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
                  >
                    <Menu size={18} />
                  </button>
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/45" />
                  <Dialog.Content
                    aria-describedby={undefined}
                    onCloseAutoFocus={event => {
                      if (leavingMenu.current || window.innerWidth >= 1024) {
                        event.preventDefault();
                        main.current?.focus();
                      }
                      leavingMenu.current = false;
                    }}
                    className="fixed inset-y-0 left-0 z-[75] flex w-[min(272px,88vw)] flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar shadow-xl motion-safe:animate-menu-in"
                  >
                    <Dialog.Title className="sr-only">Menu điều hướng di động</Dialog.Title>
                    <AppSidebar
                      route={route}
                      session={session}
                      items={items}
                      mobile
                      compact={false}
                      badges={badges}
                      toggle={() => setMobileOpen(false)}
                      onPrefetch={onPrefetch}
                      navigate={hash => {
                        leavingMenu.current = true;
                        setMobileOpen(false);
                        onNavigate(hash);
                      }}
                    />
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>

              <nav aria-label="Đường dẫn trang" className="flex min-w-0 items-center gap-1.5 text-[13.5px]">
                {route.id ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(current.hash)}
                    aria-label={`Quay lại ${current.label}`}
                    className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <ChevronLeft size={15} aria-hidden="true" />
                    <span className="hidden sm:inline">{current.label}</span>
                  </button>
                ) : (
                  <span className="hidden shrink-0 text-muted-foreground sm:inline">{section}</span>
                )}
                <ChevronRight size={13} className="hidden shrink-0 text-muted-foreground/70 sm:block" aria-hidden="true" />
                <span aria-current="page" className="truncate font-medium text-foreground" title={title}>
                  {title}
                </span>
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <CommandPalette session={session} onNavigate={onNavigate} onPrefetch={onPrefetch} />
              {vendor ? (
                <Button
                  size="sm"
                  data-testid="topbar-quick-action"
                  onClick={() => onNavigate('vendor-submit')}
                  onMouseEnter={() => onPrefetch?.('vendor-submit')}
                  className="hidden h-9 gap-1.5 sm:inline-flex"
                >
                  <FileUp size={14} aria-hidden="true" />
                  <span>Nộp hóa đơn</span>
                </Button>
              ) : (
                <Button
                  size="sm"
                  data-testid="topbar-quick-action"
                  onClick={() => onNavigate('expenses?new=1')}
                  onMouseEnter={() => onPrefetch?.('expenses')}
                  className="hidden h-9 gap-1.5 sm:inline-flex"
                >
                  <Plus size={14} aria-hidden="true" />
                  <span className="hidden xl:inline">Tạo khoản chi</span>
                  <span className="xl:hidden">Tạo chi</span>
                </Button>
              )}
              <NotificationBell
                onNavigate={onNavigate}
                onImportantCountChange={setImportantUnread}
                onUnreadChange={handleUnreadChange}
                onActivity={handleBellActivity}
              />
              <ThemeToggle />
              <UserMenuPopover session={session} onNavigate={onNavigate} onLogout={onLogout} />
            </div>
          </header>

          <main
            id="main-content"
            ref={main}
            tabIndex={-1}
            className="relative flex min-w-0 flex-1 flex-col overflow-y-auto focus:outline-none"
          >
            {children}
          </main>
        </div>
      </div>

      {vendor && (
        <nav
          aria-label="Tác vụ nhà cung cấp"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, mobileBottomItems.length)}, minmax(0, 1fr))` }}
          className="no-print fixed inset-x-0 bottom-0 z-40 grid border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {mobileBottomItems.map(item => {
            const Icon = item.icon;
            const shortLabel = item.label.split(' & ')[0].split(' đối tác')[0];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate(item.hash)}
                onMouseEnter={() => onPrefetch?.(item.hash)}
                aria-current={isNavItemActive(item, route) ? 'page' : undefined}
                className="flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 border-t-2 border-transparent px-1 text-[11.5px] text-muted-foreground aria-[current=page]:border-emerald aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
              >
                <Icon size={17} aria-hidden="true" />
                <span className="truncate">{shortLabel}</span>
              </button>
            );
          })}
        </nav>
      )}
      <ToastViewport />
    </div>
  );
}
