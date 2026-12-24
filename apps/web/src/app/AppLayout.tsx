import { useEffect, useRef, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, Menu, UserRound } from 'lucide-react';
import { m } from 'motion/react';
import type { AuthSession } from '../shared/auth/auth';
import { ToastViewport } from '../shared/components/toast/ToastViewport';
import { cn } from '../shared/lib/cn';
import { VIEW_TRANSITION } from '../shared/lib/motion';
import { openApiDocsUrl } from '../shared/api/expenses';
import { useFeatureFlags } from '../shared/features/useFeatureFlags';
import { ThemeToggle } from '../shared/theme/ThemeSelect';
import type { AppRoute } from '../shared/types/domain';
import { AppSidebar } from './navigation/AppSidebar';
import { useSidebarState } from './navigation/useSidebarState';
import { NotificationBell } from './NotificationBell';
import { getNavigationItemsForRole, isNavItemActive } from './router';
import { UserMenuPopover } from './UserMenuPopover';

export function AppLayout({ route, session, detailLabel, onNavigate, onLogout, children }: {
  route: AppRoute;
  session: AuthSession;
  detailLabel?: string;
  onNavigate: (hash: string) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const main = useRef<HTMLElement>(null);
  const { flags } = useFeatureFlags(true);
  const { compact, toggle, mobileOpen, setMobileOpen } = useSidebarState(session, route.id);
  let navigationRoute = route;
  if (session.role === 'admin' && route.view === 'settings') {
    try {
      const key = 'verune.workspace:' + JSON.stringify([session.organizationId, session.subject, session.role]);
      const savedApproval = localStorage.getItem(key) === 'approval' && flags.threeWayAdvanced;
      navigationRoute = { view: 'admin', section: savedApproval ? 'approvals' : 'metrics' };
    } catch { navigationRoute = { view: 'admin', section: 'metrics' }; }
  }
  const items = getNavigationItemsForRole(session.role, navigationRoute, flags);
  const current = items.find(item => isNavItemActive(item, route)) ?? items[0];
  const section = current.workspace === 'approval' ? 'Phê duyệt' : current.workspace === 'management'
    ? 'Quản trị' : route.view === 'accountant' ? 'Đối chiếu' : current.group ?? 'Tài khoản';
  const title = route.id ? detailLabel ?? 'Chi tiết hồ sơ' : current.label;
  const vendor = session.role === 'vendor';
  const navigation = { route, session, items, navigate: onNavigate, showApprovalWorkspace: flags.threeWayAdvanced };
  const leavingMenu = useRef(false);

  useEffect(() => {
    if (mobileOpen) leavingMenu.current = true;
    setMobileOpen(false);
    main.current?.focus();
  }, [route.view, route.section, route.id, setMobileOpen]);

  useEffect(() => {
    document.title = `${title} · ${section} — Verune`;
  }, [title, section]);

  return (
    <div className="flex min-h-dvh w-full bg-background text-foreground">
      <a href="#main-content" className="fixed -top-28 left-4 z-[90] rounded-lg bg-card px-3 py-2 shadow-lg focus:top-3"
        onClick={event => { event.preventDefault(); main.current?.focus(); }}>
        Đến nội dung chính
      </a>
      <aside data-testid="portal-sidebar" data-collapsed={compact} aria-label="Điều hướng Verune"
        className={cn('no-print sticky top-0 z-20 hidden h-dvh shrink-0 flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar transition-[width] duration-200 lg:flex', compact ? 'w-16' : 'w-[240px]')}>
        <AppSidebar {...navigation} compact={compact} toggle={toggle} />
      </aside>
      <div className={cn('flex min-w-0 flex-1 flex-col', vendor && 'max-md:pb-[calc(4.5rem+env(safe-area-inset-bottom))]')}>
        <header className="no-print sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-card/95 px-3 backdrop-blur-md sm:px-6 xl:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
              <Dialog.Trigger asChild>
                <button type="button" aria-label="Mở menu điều hướng" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-muted lg:hidden"><Menu size={20} /></button>
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/40" />
                <Dialog.Content aria-describedby={undefined}
                  onCloseAutoFocus={event => {
                    if (leavingMenu.current || window.innerWidth >= 1024) {
                      event.preventDefault();
                      main.current?.focus();
                    }
                    leavingMenu.current = false;
                  }}
                  className="fixed inset-y-0 left-0 z-[75] flex w-[min(288px,90vw)] flex-col overflow-y-auto bg-sidebar shadow-2xl motion-safe:animate-menu-in">
                  <Dialog.Title className="sr-only">Menu điều hướng di động</Dialog.Title>
                  <AppSidebar {...navigation} mobile compact={false} toggle={() => setMobileOpen(false)}
                    navigate={hash => { leavingMenu.current = true; setMobileOpen(false); onNavigate(hash); }} />
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
            <nav aria-label="Đường dẫn trang" className="flex min-w-0 items-center gap-2 text-[13px]">
              {route.id ? (
                <button type="button" onClick={() => onNavigate(current.hash)} aria-label={`Quay lại ${current.label}`}
                  className="flex h-11 shrink-0 cursor-pointer items-center gap-1 text-muted-foreground hover:text-foreground">
                  <ChevronLeft size={17} aria-hidden="true" /><span className="hidden sm:inline">{current.label}</span>
                </button>
              ) : <span className="hidden shrink-0 text-muted-foreground sm:inline">{section}</span>}
              <ChevronRight size={14} className="hidden shrink-0 text-muted-foreground sm:block" aria-hidden="true" />
              <span aria-current="page" className="truncate font-semibold" title={title}>{title}</span>
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={openApiDocsUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden rounded-md border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground sm:inline-flex"
            >
              OpenAPI Docs
            </a>
            <NotificationBell onNavigate={onNavigate} />
            <ThemeToggle />
            <UserMenuPopover session={session} activeView={route.view} onNavigate={onNavigate} onLogout={onLogout} />
          </div>
        </header>
        <main id="main-content" ref={main} tabIndex={-1} className="relative flex min-w-0 flex-1 flex-col focus:outline-none">
          <m.div key={route.view} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
            transition={VIEW_TRANSITION} className="flex min-w-0 flex-1 flex-col">
            {session.isEvaluation && <aside className="mx-4 mt-4 rounded-lg border border-input bg-card px-4 py-3 text-xs" aria-label="Môi trường đánh giá"><strong>Không gian đánh giá</strong> · Dữ liệu mẫu được giữ riêng, không dùng cho tiến độ doanh nghiệp thật.</aside>}
            {children}
          </m.div>
        </main>
      </div>
      {vendor && (
        <nav
          aria-label="Tác vụ nhà cung cấp"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))` }}
          className="no-print fixed inset-x-0 bottom-0 z-40 grid border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {items.map(item => {
            const Icon = item.view === 'settings' ? UserRound : item.icon;
            const shortLabel: Record<string, string> = {
              'vendor-expenses': 'Chi phí',
              'vendor-bundles': 'Hồ sơ',
              'vendor-upload': 'Nộp tệp',
              'vendor-clarifications': 'Trao đổi',
              settings: 'Tôi',
            };
            return (
              <button key={item.key} type="button" onClick={() => onNavigate(item.hash)}
                aria-current={isNavItemActive(item, route) ? 'page' : undefined}
                className="flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 border-t-2 border-transparent text-xs text-muted-foreground aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary">
                <Icon size={19} aria-hidden="true" />
                {shortLabel[item.key] ?? item.label}
              </button>
            );
          })}
        </nav>
      )}
      <ToastViewport />
    </div>
  );
}
