import { LandingPage } from '../features/landing/public-api';
import { AuthLoading, AuthView } from '../features/auth/public-api';
import { StudioView } from '../features/studio/public-api';
import { InstructorView } from '../features/instructor/public-api';
import { BenchmarksView } from '../features/benchmarks/public-api';
import { CoreSettingsView } from '../features/settings/public-api';
import { AppLayout } from './AppLayout';
import { useAppSession } from './useAppSession';

export function App() {
  const { route, navigate, session, checking, notice, notify, signOut, retryConnection, authenticated } = useAppSession();

  if (route.view === 'landing') {
    return (
      <LandingPage
        signedIn={Boolean(session)}
        onDemoSignedIn={role => authenticated(role === 'instructor' ? 'instructor' : 'studio')}
        onNotice={notify}
      />
    );
  }

  if (checking) return <AuthLoading />;

  if (!session) {
    const authMode =
      route.view === 'register'
        ? 'register'
        : route.view === 'guest'
          ? 'guest'
          : 'login';
    return (
      <AuthView
        mode={authMode}
        connectionError={notice}
        onRetry={retryConnection}
        onSuccess={authenticated}
      />
    );
  }

  return (
    <AppLayout key={session.subject} view={route.view} onNavigate={navigate} session={session} onLogout={signOut}>
      {route.view === 'instructor' ? (
        <InstructorView session={session} onNotice={notify} onNavigateStudio={id => navigate(id ? `studio/${id}` : 'studio')} />
      ) : route.view === 'benchmarks' ? (
        <BenchmarksView onNotice={notify} />
      ) : route.view === 'settings' ? (
        <CoreSettingsView email={session.email} onDeleted={() => navigate('landing')} onNotice={notify} />
      ) : (
        <StudioView
          key={`${session.subject}:${route.id ?? 'latest'}`}
          sessionIdParam={route.view === 'studio' ? route.id : undefined}
          onSelectSession={id => navigate(id ? `studio/${id}` : 'studio')}
          onNotice={notify}
        />
      )}
    </AppLayout>
  );
}
