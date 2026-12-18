import { useEffect, useState } from 'react';
import { getLearnerProfile } from '../shared/api/clients/chess';
import { isGuestSession } from '../shared/auth/auth';
import { AuthLoading, AuthView, OnboardingView } from '../features/auth/public-api';
import { CoachPortalView } from '../features/coach/public-api';
import { LandingPage } from '../features/landing/public-api';
import { LearnerPortalView, type LearnerTabId } from '../features/learner/public-api';
import { CoreSettingsView } from '../features/settings/public-api';
import { AppLayout } from './AppLayout';
import { useAppSession } from './useAppSession';

export function App() {
  const { route, navigate, session, checking, notice, notify, signOut, retryConnection, authenticated } = useAppSession();
  const [onboardingCheckedFor, setOnboardingCheckedFor] = useState<string | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  const isCoach = session?.role === 'instructor' || session?.role === 'admin';

  useEffect(() => {
    if (!session || isCoach) {
      setOnboardingCheckedFor(session?.subject ?? null);
      setNeedsOnboarding(false);
      return;
    }

    if (isGuestSession(session)) {
      setOnboardingCheckedFor(session.subject);
      setNeedsOnboarding(false);
      return;
    }

    let active = true;
    void getLearnerProfile()
      .then(profile => {
        if (!active) return;
        setOnboardingCheckedFor(session.subject);
        setNeedsOnboarding(!profile.onboardingCompleted);
      })
      .catch(() => {
        if (!active) return;
        setOnboardingCheckedFor(session.subject);
        setNeedsOnboarding(false);
      });
    return () => {
      active = false;
    };
  }, [session, isCoach]);

  // Strict role isolation redirect for students attempting to visit #coach
  useEffect(() => {
    if (session && !isCoach && route.view === 'coach') {
      navigate('today');
    }
  }, [session, isCoach, route.view, navigate]);

  // Redirect new/incomplete students to #onboarding when hitting default landing/today
  useEffect(() => {
    if (
      session &&
      !isCoach &&
      onboardingCheckedFor === session.subject &&
      needsOnboarding &&
      route.view === 'today'
    ) {
      navigate('onboarding');
    }
  }, [session, isCoach, onboardingCheckedFor, needsOnboarding, route.view, navigate]);

  if (route.view === 'landing') {
    return (
      <LandingPage
        signedIn={Boolean(session)}
        defaultSignedInHash={isCoach ? '#coach' : '#today'}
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
        onSuccess={dest => authenticated(dest)}
      />
    );
  }

  // Coach / Admin Portal (strict RBAC)
  if (isCoach) {
    const coachView = route.view === 'settings' ? 'settings' : 'coach';
    return (
      <AppLayout key={session.subject} view={coachView} onNavigate={navigate} session={session} onLogout={signOut}>
        {coachView === 'settings' ? (
          <CoreSettingsView email={session.email} onDeleted={() => navigate('landing')} onNotice={notify} />
        ) : (
          <CoachPortalView
            session={session}
            onNotice={notify}
            onRedirectLearner={() => navigate('today')}
          />
        )}
      </AppLayout>
    );
  }

  // Student Portal (strictly isolated: onboarding, today, path, board, progress, settings)
  const effectiveView =
    route.view === 'coach' || route.view === 'login' || route.view === 'register' || route.view === 'guest'
      ? 'today'
      : route.view;

  const learnerTab: LearnerTabId =
    effectiveView === 'path' || effectiveView === 'board' || effectiveView === 'progress'
      ? effectiveView
      : 'today';

  return (
    <AppLayout key={session.subject} view={effectiveView} onNavigate={navigate} session={session} onLogout={signOut}>
      {effectiveView === 'onboarding' ? (
        <OnboardingView
          onCompleted={() => {
            setNeedsOnboarding(false);
            navigate('today');
          }}
          onNotice={notify}
        />
      ) : effectiveView === 'settings' ? (
        <CoreSettingsView email={session.email} onDeleted={() => navigate('landing')} onNotice={notify} />
      ) : (
        <LearnerPortalView
          activeTab={learnerTab}
          sessionIdParam={effectiveView === 'board' ? route.id : undefined}
          onNavigateTab={(tab, sid) => navigate(sid ? `${tab}/${sid}` : tab)}
          onNotice={notify}
        />
      )}
    </AppLayout>
  );
}
