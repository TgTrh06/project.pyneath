import { lazy, Suspense, useCallback } from 'react';
import { AuthLoading, AuthView } from '../features/auth/public-api';
import { Skeleton, TableRowsSkeleton } from '../shared/components/ui';
import { AppLayout } from './AppLayout';
import { getDefaultHashForRole } from './router';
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
const VendorsWatchlistPage = lazy(() => loadAdminFeature().then(m => ({ default: m.VendorsWatchlistPage })));
const AdminAuditPage = lazy(() => loadAdminFeature().then(m => ({ default: m.AdminAuditPage })));
const AdminUsersPage = lazy(() => loadAdminFeature().then(m => ({ default: m.AdminUsersPage })));
const CoreSettingsView = lazy(() => loadSettingsFeature().then(m => ({ default: m.CoreSettingsView })));
const ShowcaseView = lazy(() => loadShowcaseFeature().then(m => ({ default: m.ShowcaseView })));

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
    clean.startsWith('notifications')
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
      <div className="page-block-enter mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 sm:px-6">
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

  const handlePrefetch = useCallback((hash: string) => prefetchRoute(hash), []);
  const defaultSignedInHash = `#${getDefaultHashForRole(session?.role)}`;

  if (route.view === 'demo') {
    return (
      <Suspense fallback={<AuthLoading />}>
        <div className="shell-enter min-h-dvh">
          <ShowcaseView
            signedIn={Boolean(session)}
            defaultSignedInHash={defaultSignedInHash}
            onNotice={notify}
            onSignedIn={authenticated}
            onNavigate={navigate}
          />
        </div>
      </Suspense>
    );
  }

  if (checking) return <AuthLoading />;

  if (!session) {
    return (
      <div className="shell-enter min-h-dvh">
        <AuthView
          connectionError={notice}
          onRetry={retryConnection}
          onSuccess={authenticated}
          onNavigate={navigate}
          onPrefetch={handlePrefetch}
        />
      </div>
    );
  }

  const activeView = route.view;

  return (
    <AppLayout
      key={JSON.stringify([session.organizationId, session.subject, session.role])}
      route={route}
      onNavigate={navigate}
      onPrefetch={handlePrefetch}
      session={session}
      onLogout={signOut}
    >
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
            <ExpensesListPage session={session} onNavigate={navigate} onNotice={notify} />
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
          <CoreSettingsView session={session} onNotice={notify} />
        )}
      </Suspense>
    </AppLayout>
  );
}
