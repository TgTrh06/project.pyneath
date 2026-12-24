import { useCallback, useEffect, useState } from 'react';
import { AuthLoading, AuthView } from '../features/auth/public-api';
import { AccountantWorkbenchView } from '../features/accountant/public-api';
import { AdminConsoleView } from '../features/admin/public-api';
import { OnboardingChecklist } from '../features/admin/public-api';
import { ExpenseDetailPage, ExpensesListPage } from '../features/expenses/public-api';
import { LandingPage } from '../features/landing/public-api';
import { CoreSettingsView } from '../features/settings/public-api';
import { ShowcaseView } from '../features/showcase/public-api';
import { VendorPortalView } from '../features/vendor/public-api';
import { AppLayout } from './AppLayout';
import { getDefaultHashForRole } from './router';
import { useAppSession } from './useAppSession';

export function App() {
  const { route, navigate, session, checking, notice, notify, signOut, retryConnection, authenticated } = useAppSession();

  const [heading, setHeading] = useState<{ id: string; label: string } | null>(null);
  const onBundleLoaded = useCallback((bundle: { id: string; bundleCode: string; version: number }) =>
    setHeading({ id: bundle.id, label: `${bundle.bundleCode} · v${bundle.version}` }), []);
  const defaultSignedInHash = `#${getDefaultHashForRole(session?.role)}`;

  useEffect(() => setHeading(null), [route.id, route.view, session?.subject, session?.organizationId]);

  if (route.view === 'landing') {
    return (
      <LandingPage
        signedIn={Boolean(session)}
        defaultSignedInHash={defaultSignedInHash}
      />
    );
  }

  if (route.view === 'demo') {
    return (
      <ShowcaseView
        signedIn={Boolean(session)}
        defaultSignedInHash={defaultSignedInHash}
        onNotice={notify}
      />
    );
  }

  if (checking) return <AuthLoading />;

  if (!session) {
    return (
      <AuthView
        mode={route.view === 'register' ? 'register' : 'login'}
        connectionError={notice}
        onRetry={retryConnection}
        onSuccess={authenticated}
      />
    );
  }

  const activeView = route.view;

  return (
    <AppLayout
      key={JSON.stringify([session.organizationId, session.subject, session.role])}
      route={route}
      detailLabel={heading && heading.id === route.id ? heading.label : undefined}
      onNavigate={navigate}
      session={session}
      onLogout={signOut}
    >
      {session.role === 'admin' && activeView === 'admin' && !route.id && ['metrics', 'users', 'master-data', 'audit'].includes(route.section ?? '') && <OnboardingChecklist key={route.section} onNavigate={navigate} />}
      {activeView === 'settings' ? (
        <CoreSettingsView session={session} onNotice={notify} />
      ) : activeView === 'expenses' ? (
        route.id ? (
          <ExpenseDetailPage session={session} expenseId={route.id} onNavigate={navigate} onNotice={notify} />
        ) : (
          <ExpensesListPage session={session} onNavigate={navigate} onNotice={notify} />
        )
      ) : activeView === 'vendor' ? (
        route.section === 'expenses' ? (
          route.id ? (
            <ExpenseDetailPage session={session} expenseId={route.id} onNavigate={navigate} onNotice={notify} />
          ) : (
            <ExpensesListPage session={session} onNavigate={navigate} onNotice={notify} />
          )
        ) : (
          <VendorPortalView
            session={session}
            section={route.section}
            bundleId={route.id}
            onBundleLoaded={onBundleLoaded}
            onNavigate={navigate}
            onNotice={notify}
          />
        )
      ) : activeView === 'accountant' ? (
        <AccountantWorkbenchView
          session={session}
          section={route.section}
          bundleId={route.id}
          onBundleLoaded={onBundleLoaded}
          onNavigate={navigate}
          onNotice={notify}
        />
      ) : (
        <AdminConsoleView
          session={session}
          section={route.section}
          bundleId={route.id}
          onBundleLoaded={onBundleLoaded}
          onNavigate={navigate}
          onNotice={notify}
        />
      )}
    </AppLayout>
  );
}
