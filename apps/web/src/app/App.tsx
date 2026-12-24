import { AdminAuditPage, AdminUsersPage, VendorsWatchlistPage } from '../features/admin/public-api';
import { AuthLoading, AuthView } from '../features/auth/public-api';
import { ExpenseDetailPage, ExpensesListPage, OverviewPage } from '../features/expenses/public-api';
import { CoreSettingsView } from '../features/settings/public-api';
import { ShowcaseView } from '../features/showcase/public-api';
import { AppLayout } from './AppLayout';
import { getDefaultHashForRole } from './router';
import { useAppSession } from './useAppSession';

export function App() {
  const { route, navigate, session, checking, notice, notify, signOut, retryConnection, authenticated } =
    useAppSession();

  const defaultSignedInHash = `#${getDefaultHashForRole(session?.role)}`;

  if (route.view === 'demo') {
    return (
      <ShowcaseView
        signedIn={Boolean(session)}
        defaultSignedInHash={defaultSignedInHash}
        onNotice={notify}
        onSignedIn={authenticated}
        onNavigate={navigate}
      />
    );
  }

  if (checking) return <AuthLoading />;

  if (!session) {
    return (
      <AuthView
        connectionError={notice}
        onRetry={retryConnection}
        onSuccess={authenticated}
        onNavigate={navigate}
      />
    );
  }

  const activeView = route.view;

  return (
    <AppLayout
      key={JSON.stringify([session.organizationId, session.subject, session.role])}
      route={route}
      onNavigate={navigate}
      session={session}
      onLogout={signOut}
    >
      {activeView === 'overview' ? (
        <OverviewPage session={session} onNavigate={navigate} onNotice={notify} />
      ) : activeView === 'expenses' ? (
        route.id ? (
          <ExpenseDetailPage session={session} expenseId={route.id} onNavigate={navigate} onNotice={notify} />
        ) : (
          <ExpensesListPage session={session} onNavigate={navigate} onNotice={notify} />
        )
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
    </AppLayout>
  );
}
