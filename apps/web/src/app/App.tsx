import { Component, lazy, Suspense, useCallback, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { AuthLoading, AuthView } from '../features/auth/public-api';
import {
  loadAdminAuditPage,
  loadAdminUsersPage,
  loadVendorsWatchlistPage,
} from '../features/admin/public-api';
import {
  loadExpenseDetailPage,
  loadExpensesListPage,
  loadFraudCenterPage,
  loadGuidePage,
  loadNotificationsInboxPage,
  loadOverviewPage,
  loadReportsPage,
  loadReviewQueuePage,
  loadVendorPortalPage,
  loadVendorQuickSubmitPage,
  loadVendorStatementsPage,
} from '../features/expenses/public-api';
import { getPreferences } from '../shared/api/clients/preferences';
import { VeroMascot } from '../shared/components/brand/BrandMark';
import { ToastViewport } from '../shared/components/toast/ToastViewport';
import { Skeleton, TableRowsSkeleton } from '../shared/components/ui/skeleton';
import { biText, getLocale, localeKey, setLocale } from '../shared/i18n';
import { PublicStageShell } from './PublicStageShell';
import { getDefaultHashForRole } from './router';
import { useAppSession } from './useAppSession';

const loadAppLayout = () => import('./AppLayout');
const loadSettingsFeature = () => import('../features/settings/public-api');
const loadShowcaseFeature = () => import('../features/showcase/public-api');

const AppLayout = lazy(() => loadAppLayout().then(m => ({ default: m.AppLayout })));
const OverviewPage = lazy(() => loadOverviewPage().then(m => ({ default: m.OverviewPage })));
const ExpensesListPage = lazy(() => loadExpensesListPage().then(m => ({ default: m.ExpensesListPage })));
const ExpenseDetailPage = lazy(() => loadExpenseDetailPage().then(m => ({ default: m.ExpenseDetailPage })));
const ReviewQueuePage = lazy(() => loadReviewQueuePage().then(m => ({ default: m.ReviewQueuePage })));
const FraudCenterPage = lazy(() => loadFraudCenterPage().then(m => ({ default: m.FraudCenterPage })));
const ReportsPage = lazy(() => loadReportsPage().then(m => ({ default: m.ReportsPage })));
const VendorPortalPage = lazy(() => loadVendorPortalPage().then(m => ({ default: m.VendorPortalPage })));
const VendorQuickSubmitPage = lazy(() =>
  loadVendorQuickSubmitPage().then(m => ({ default: m.VendorQuickSubmitPage })),
);
const VendorStatementsPage = lazy(() =>
  loadVendorStatementsPage().then(m => ({ default: m.VendorStatementsPage })),
);
const NotificationsInboxPage = lazy(() =>
  loadNotificationsInboxPage().then(m => ({ default: m.NotificationsInboxPage })),
);
const GuidePage = lazy(() => loadGuidePage().then(m => ({ default: m.GuidePage })));
const VendorsWatchlistPage = lazy(() =>
  loadVendorsWatchlistPage().then(m => ({ default: m.VendorsWatchlistPage })),
);
const AdminAuditPage = lazy(() => loadAdminAuditPage().then(m => ({ default: m.AdminAuditPage })));
const AdminUsersPage = lazy(() => loadAdminUsersPage().then(m => ({ default: m.AdminUsersPage })));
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
            <button
              type="button"
              className="mt-4 inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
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
            </button>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}

export function prefetchRoute(hash: string): void {
  const clean = hash.replace(/^#/, '').replace(/^\/+/, '').split('?')[0];
  if (clean.startsWith('demo')) {
    void loadShowcaseFeature();
  } else if (clean.startsWith('overview') || clean.startsWith('dashboard')) {
    void loadOverviewPage();
  } else if (/^(?:vendor\/)?expenses\/.+/.test(clean)) {
    void loadExpenseDetailPage();
  } else if (clean.startsWith('expenses') || clean.startsWith('vendor/expenses')) {
    void loadExpensesListPage();
  } else if (clean.startsWith('review-queue')) {
    void loadReviewQueuePage();
  } else if (clean.startsWith('fraud-center')) {
    void loadFraudCenterPage();
  } else if (clean.startsWith('reports')) {
    void loadReportsPage();
  } else if (clean.startsWith('vendor-submit')) {
    void loadVendorQuickSubmitPage();
  } else if (clean.startsWith('vendor-statements')) {
    void loadVendorStatementsPage();
  } else if (clean.startsWith('notifications')) {
    void loadNotificationsInboxPage();
  } else if (clean.startsWith('guide')) {
    void loadGuidePage();
  } else if (clean.startsWith('vendors') || clean.startsWith('watchlist')) {
    void loadVendorsWatchlistPage();
  } else if (clean.startsWith('audit')) {
    void loadAdminAuditPage();
  } else if (clean.startsWith('users')) {
    void loadAdminUsersPage();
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

  const [stageDirection, setStageDirection] = useState<1 | -1>(1);
  const [detailLabel, setDetailLabel] = useState<string | undefined>(undefined);

  const handlePrefetch = useCallback((hash: string) => prefetchRoute(hash), []);
  const defaultSignedInHash = `#${getDefaultHashForRole(session?.role)}`;

  // Clear breadcrumb detailLabel whenever navigating away from an expense detail ID
  useEffect(() => {
    setDetailLabel(undefined);
  }, [route.view, route.id]);

  // Preload Showcase chunk before triggering the continuous Shared-Stage Parallax Slide
  const handleStageNavigate = useCallback(
    (hash: string) => {
      const clean = hash.replace(/^#/, '').replace(/^\/+/, '').split('?')[0];
      const onAuth = !session && !checking && route.view !== 'demo';
      const onDemo = route.view === 'demo' && !session;

      if (onAuth && clean === 'demo') {
        setStageDirection(1);
        void loadShowcaseFeature()
          .catch(() => undefined)
          .finally(() => navigate(hash));
        return;
      }

      if (onDemo && (clean === 'login' || clean === '')) {
        setStageDirection(-1);
        navigate('login');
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

  if (checking && route.view !== 'demo') return <AuthLoading />;

  if (route.view === 'demo' || !session) {
    const stageView = route.view === 'demo' ? 'demo' : 'login';
    return (
      <>
        <PublicStageShell view={stageView} direction={stageDirection}>
          {stageView === 'demo' ? (
            <RouteErrorBoundary resetKey="demo">
              <Suspense fallback={<AuthLoading />}>
                <ShowcaseView
                  sharedStage
                  signedIn={Boolean(session)}
                  defaultSignedInHash={defaultSignedInHash}
                  onNotice={notify}
                  onSignedIn={authenticated}
                  onNavigate={handleStageNavigate}
                />
              </Suspense>
            </RouteErrorBoundary>
          ) : (
            <AuthView
              sharedStage
              connectionError={notice}
              onRetry={retryConnection}
              onSuccess={authenticated}
              onNavigate={handleStageNavigate}
              onPrefetch={handlePrefetch}
            />
          )}
        </PublicStageShell>
        <ToastViewport hasMobileBottomNav={false} />
      </>
    );
  }

  const activeView = route.view;
  const routeResetKey = `${activeView}:${route.section ?? ''}:${route.id ?? ''}`;

  return (
    <Suspense fallback={<AuthLoading />}>
      <AppLayout
        key={JSON.stringify([session.organizationId, session.subject, session.role])}
        route={route}
        detailLabel={detailLabel}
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
                <ExpenseDetailPage
                  session={session}
                  expenseId={route.id}
                  onDetailLabel={setDetailLabel}
                  onNavigate={navigate}
                  onNotice={notify}
                />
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
              <AdminAuditPage session={session} onNavigate={navigate} onNotice={notify} />
            ) : activeView === 'users' ? (
              <AdminUsersPage session={session} onNotice={notify} />
            ) : (
              <CoreSettingsView session={session} initialSection={route.section} onNotice={notify} />
            )}
          </Suspense>
        </RouteErrorBoundary>
      </AppLayout>
    </Suspense>
  );
}
