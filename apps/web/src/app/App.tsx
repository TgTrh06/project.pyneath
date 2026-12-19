import { useEffect } from 'react';
import { AuthLoading, AuthView } from '../features/auth/public-api';
import { AccountantWorkbenchView } from '../features/accountant/public-api';
import { AdminConsoleView } from '../features/admin/public-api';
import { LandingPage } from '../features/landing/public-api';
import { CoreSettingsView } from '../features/settings/public-api';
import { ShowcaseView } from '../features/showcase/public-api';
import { VendorPortalView } from '../features/vendor/public-api';
import { getDefaultViewForRole } from '../shared/auth/auth';
import type { View } from '../shared/types/domain';
import { AppLayout } from './AppLayout';
import { useAppSession } from './useAppSession';

function resolveAllowedView(role: 'admin' | 'accountant' | 'vendor', requested: View): View {
  if (requested === 'settings') return 'settings';
  if (role === 'vendor') return 'vendor';
  if (role === 'accountant') return 'accountant';
  if (requested === 'accountant') return 'accountant';
  return 'admin';
}

export function App() {
  const { route, navigate, session, checking, notice, notify, signOut, retryConnection, authenticated } = useAppSession();

  const defaultSignedInView = getDefaultViewForRole(session?.role);

  useEffect(() => {
    if (!session) return;
    if (route.view === 'login' || route.view === 'register') {
      navigate(defaultSignedInView);
      return;
    }
    if (route.view === 'landing' || route.view === 'demo') return;
    const allowed = resolveAllowedView(session.role, route.view);
    if (allowed !== route.view) {
      navigate(allowed);
    }
  }, [session, route.view, defaultSignedInView, navigate]);

  if (route.view === 'landing') {
    return (
      <LandingPage
        signedIn={Boolean(session)}
        defaultSignedInHash={`#${defaultSignedInView}`}
      />
    );
  }

  if (route.view === 'demo') {
    return (
      <ShowcaseView
        signedIn={Boolean(session)}
        defaultSignedInHash={`#${defaultSignedInView}`}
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
        onSuccess={dest => authenticated(dest)}
      />
    );
  }

  const activeView = resolveAllowedView(session.role, route.view);

  return (
    <AppLayout key={session.subject} view={activeView} onNavigate={navigate} session={session} onLogout={signOut}>
      {activeView === 'settings' ? (
        <CoreSettingsView session={session} onNotice={notify} />
      ) : activeView === 'vendor' ? (
        <VendorPortalView session={session} initialBundleId={route.id} onNotice={notify} />
      ) : activeView === 'accountant' ? (
        <AccountantWorkbenchView session={session} initialBundleId={route.id} onNotice={notify} />
      ) : (
        <AdminConsoleView session={session} initialBundleId={route.id} onNotice={notify} />
      )}
    </AppLayout>
  );
}
