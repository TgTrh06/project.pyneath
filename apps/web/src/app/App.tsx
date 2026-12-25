import { Component, lazy, Suspense, useCallback, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { AuthLoading, AuthView } from '../features/auth/public-api';
import { getPreferences } from '../shared/api/clients/preferences';
import { VeroMascot } from '../shared/components/brand/BrandMark';
import { Button, Skeleton, TableRowsSkeleton } from '../shared/components/ui';
import { biText, getLocale, localeKey, setLocale } from '../shared/i18n';
import { AppLayout } from './AppLayout';
import { getDefaultHashForRole } from './router';
import { TvPortalTransition, type TvPortalDirection } from './TvPortalTransition';
import { useAppSession } from './useAppSession';

const loadExpensesFeature = () => import('../features/expenses/public-api');
const loadAdminFeature = () => import('../features/admin/public-api');
const loadSettingsFeature = () => import('../features/settings/public-api');
const loadShowcaseFeature = () => import('../features/showcase/public-api');

const OverviewPage = lazy(() => loadExpensesFeature().then(m => ({ default: m.OverviewPage })));
const ExpensesListPage = lazy(() => loadExpensesFeature().then(m => ({ default: m.ExpensesListPage })));
const ExpenseDetailPage = lazy(() => loadExpensesFeature().then(m => ({ default: m.ExpenseDetailPage })));
const ReviewQueuePage = lazy(() => loadExpensesFeature().then(m => ({ default: m.ReviewQueuePage })));
const FraudCenterPage = lazy(() => loadExpensesFeature().then(m => ({ default: m.FraudCenterPage })));
const ReportsPage = lazy(() => loadExpensesFeature().then(m => ({ default: m.ReportsPage })));
const VendorPortalPage = lazy(() => loadExpensesFeature().then(m => ({ default: m.VendorPortalPage })));
const VendorQuickSubmitPage = lazy(() => loadExpensesFeature().then(m => ({ default: m.VendorQuickSubmitPage })));
const VendorStatementsPage = lazy(() => loadExpensesFeature().then(m => ({ default: m.VendorStatementsPage })));
const NotificationsInboxPage = lazy(() => loadExpensesFeature().then(m => ({ default: m.NotificationsInboxPage })));
const GuidePage = lazy(() => loadExpensesFeature().then(m => ({ default: m.GuidePage })));
const VendorsWatchlistPage = lazy(() => loadAdminFeature().then(m => ({ default: m.VendorsWatchlistPage })));
const AdminAuditPage = lazy(() => loadAdminFeature().then(m => ({ default: m.AdminAuditPage })));
const AdminUsersPage = lazy(() => loadAdminFeature().then(m => ({ default: m.AdminUsersPage })));
const CoreSettingsView = lazy(() => loadSettingsFeature().then(m => ({ default: m.CoreSettingsView })));
const ShowcaseView = lazy(() => loadShowcaseFeature().then(m => ({ default: m.ShowcaseView })));

const CHUNK_RELOAD_KEY = 'verune_chunk_reloaded';

class RouteErrorBoundary extends Component<
  { resetKey: string; children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    const isChunkError =
      /dynamically imported module|Loading chunk|Importing a module script failed/i.test(error.message);
    if (isChunkError && typeof window !== 'undefined') {
      try {
        if (!window.sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
          window.sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
          window.location.reload();
        }
      } catch {
        // Ignore sessionStorage restrictions.
      }
    }
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      const locale = getLocale();
      return (
        <section className="flex min-w-0 flex-1 items-center justify-center p-6">
          <div className="flex max-w-md flex-col items-center rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
            <VeroMascot className="size-16" />
            <h2 className="m-0 mt-3 text-[16px] font-semibold text-foreground">
              {biText(locale, 'Không thể tải trang làm việc', 'Unable to load workspace page')}
            </h2>
            <p className="m-0 mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
              {biText(
                locale,
                'Phiên bản giao diện vừa được cập nhật hoặc kết nối mạng tạm gián đoạn. Vui lòng tải lại để tiếp tục.',
                'A new release was just deployed or your network connection flickered. Reload to continue.',
              )}
            </p>
            <Button
              size="sm"
              className="mt-4"
              onClick={() => {
                try {
                  window.sessionStorage.removeItem(CHUNK_RELOAD_KEY);
                } catch {
                  // Ignore.
                }
                window.location.reload();
              }}
            >
              <RefreshCw className="size-3.5" />
              <span>{biText(locale, 'Tải lại trang', 'Reload page')}</span>
            </Button>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}

export function prefetchRoute(hash: string): void {
  const clean = hash.replace(/^#/, '').replace(/^\/+/, '');
  if (clean.startsWith('demo')) {
    void loadShowcaseFeature();
  } else if (
    clean.startsWith('overview') ||
    clean.startsWith('expenses') ||
    clean.startsWith('review-queue') ||
    clean.startsWith('fraud-center') ||
    clean.startsWith('reports') ||
    clean.startsWith('vendor-') ||
    clean.startsWith('notifications') ||
    clean.startsWith('guide')
  ) {
    void loadExpensesFeature();
  } else if (clean.startsWith('vendors') || clean.startsWith('audit') || clean.startsWith('users')) {
    void loadAdminFeature();
  } else if (clean.startsWith('settings')) {
    void loadSettingsFeature();
  }
}

function WorkspaceRouteSkeleton() {
  return (
    <section className="flex min-w-0 flex-1 flex-col" aria-busy="true">
      <div className="flex min-h-[72px] shrink-0 items-center justify-between border-b border-border bg-background px-4 py-3.5 sm:px-6">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3.5 w-80 max-w-[65vw]" />
        </div>
        <Skeleton className="h-9 w-28 rounded-lg" />
      </div>
      <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border bg-card p-4">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="mt-3 h-7 w-16" />
              <Skeleton className="mt-2 h-3.5 w-32" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-border bg-card">
          <TableRowsSkeleton rows={5} columns={5} />
        </div>
      </div>
    </section>
  );
}

export function App() {
  const { route, navigate, session, checking, notice, notify, signOut, retryConnection, authenticated } =
    useAppSession();

  const [portal, setPortal] = useState<{
    id: number;
    direction: TvPortalDirection;
    targetHash: string;
    origin: { x: number; y: number } | null;
  } | null>(null);

  const handlePrefetch = useCallback((hash: string) => prefetchRoute(hash), []);
  const defaultSignedInHash = `#${getDefaultHashForRole(session?.role)}`;

  // Intercept Auth <-> Demo transitions with the ~1.85s cinematic CRT TV camera portal.
  const handleStageNavigate = useCallback(
    (hash: string) => {
      const clean = hash.replace(/^#/, '').replace(/^\/+/, '').split('?')[0];
      const onAuth = !session && !checking && route.view !== 'demo';
      const onDemo = route.view === 'demo' && !session;

      if (onAuth && clean === 'demo') {
        void loadShowcaseFeature();
        let origin: { x: number; y: number } | null = null;
        if (typeof document !== 'undefined') {
          const glass = document.querySelector<HTMLElement>('[data-auth-tv-window="true"]');
          if (glass) {
            const box = glass.getBoundingClientRect();
            if (box.width > 40 && box.height > 40) {
              origin = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
            }
          }
        }
        setPortal({ id: Date.now(), direction: 'to-demo', targetHash: hash, origin });
        return;
      }

      if (onDemo && (clean === 'login' || clean === '')) {
        setPortal({ id: Date.now(), direction: 'to-auth', targetHash: 'login', origin: null });
        return;
      }

      navigate(hash);
    },
    [checking, navigate, route.view, session],
  );

  // Hydrate locale from backend preferences on sign-in when browser has no explicit local override yet.
  useEffect(() => {
    if (!session) return;
    let active = true;
    let hasLocal = false;
    try {
      hasLocal = Boolean(localStorage.getItem(localeKey));
    } catch {
      hasLocal = false;
    }
    if (hasLocal) return;
    void getPreferences()
      .then(res => {
        if (active && (res.preferences.locale === 'vi' || res.preferences.locale === 'en')) {
          setLocale(res.preferences.locale);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [session?.subject]);

  const portalOverlay = portal ? (
    <TvPortalTransition
      key={portal.id}
      direction={portal.direction}
      origin={portal.origin}
      prepareTarget={portal.direction === 'to-demo' ? loadShowcaseFeature : undefined}
      onSwapRoute={() => navigate(portal.targetHash)}
      onComplete={() => setPortal(null)}
    />
  ) : null;

  if (route.view === 'demo' || checking || !session) {
    const publicStage =
      route.view === 'demo' ? (
        <RouteErrorBoundary resetKey="demo">
          <Suspense fallback={<AuthLoading />}>
            <div className={portal ? 'min-h-dvh' : 'shell-enter min-h-dvh'}>
              <ShowcaseView
                signedIn={Boolean(session)}
                defaultSignedInHash={defaultSignedInHash}
                onNotice={notify}
                onSignedIn={authenticated}
                onNavigate={handleStageNavigate}
              />
            </div>
          </Suspense>
        </RouteErrorBoundary>
      ) : checking ? (
        <AuthLoading />
      ) : (
        <div className={portal ? 'min-h-dvh' : 'shell-enter min-h-dvh'}>
          <AuthView
            connectionError={notice}
            onRetry={retryConnection}
            onSuccess={authenticated}
            onNavigate={handleStageNavigate}
            onPrefetch={handlePrefetch}
          />
        </div>
      );

    return (
      <>
        {publicStage}
        {portalOverlay}
      </>
    );
  }

  const activeView = route.view;
  const routeResetKey = `${activeView}:${route.section ?? ''}:${route.id ?? ''}`;

  return (
    <AppLayout
      key={JSON.stringify([session.organizationId, session.subject, session.role])}
      route={route}
      onNavigate={navigate}
      onPrefetch={handlePrefetch}
      session={session}
      onLogout={signOut}
    >
      <RouteErrorBoundary resetKey={routeResetKey}>
        <Suspense fallback={<WorkspaceRouteSkeleton />}>
          {activeView === 'overview' ? (
            session.role === 'vendor' ? (
              <VendorPortalPage session={session} onNavigate={navigate} onNotice={notify} />
            ) : (
              <OverviewPage session={session} onNavigate={navigate} onNotice={notify} />
            )
          ) : activeView === 'expenses' ? (
            route.id ? (
              <ExpenseDetailPage session={session} expenseId={route.id} onNavigate={navigate} onNotice={notify} />
            ) : (
              <ExpensesListPage
                session={session}
                initialSection={route.section}
                onNavigate={navigate}
                onNotice={notify}
              />
            )
          ) : activeView === 'review-queue' ? (
            <ReviewQueuePage session={session} onNavigate={navigate} onNotice={notify} />
          ) : activeView === 'fraud-center' ? (
            <FraudCenterPage session={session} onNavigate={navigate} onNotice={notify} />
          ) : activeView === 'reports' ? (
            <ReportsPage session={session} onNavigate={navigate} onNotice={notify} />
          ) : activeView === 'vendor-submit' ? (
            <VendorQuickSubmitPage session={session} onNavigate={navigate} onNotice={notify} />
          ) : activeView === 'vendor-statements' ? (
            <VendorStatementsPage session={session} onNavigate={navigate} onNotice={notify} />
          ) : activeView === 'notifications' ? (
            <NotificationsInboxPage session={session} onNavigate={navigate} onNotice={notify} />
          ) : activeView === 'guide' ? (
            <GuidePage session={session} onNavigate={navigate} />
          ) : activeView === 'vendors' ? (
            <VendorsWatchlistPage
              session={session}
              initialTab={route.section === 'watchlist' ? 'watchlist' : 'vendors'}
              onNotice={notify}
            />
          ) : activeView === 'audit' ? (
            <AdminAuditPage onNotice={notify} />
          ) : activeView === 'users' ? (
            <AdminUsersPage session={session} onNotice={notify} />
          ) : (
            <CoreSettingsView session={session} initialSection={route.section} onNotice={notify} />
          )}
        </Suspense>
      </RouteErrorBoundary>
    </AppLayout>
  );
}
