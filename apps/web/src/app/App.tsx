import { LandingPage } from '../features/landing/public-api';
import { AuthLoading, AuthView } from '../features/auth/public-api';
import { ReturnView } from '../features/return/public-api';
import { ProjectsView } from '../features/projects/public-api';
import { PlannerView } from '../features/planner/public-api';
import { HabitsView } from '../features/habits/public-api';
import { AssistantChatView } from '../features/assistance/public-api';
import { DashboardView } from '../features/dashboard/public-api';
import { SessionView } from '../features/focus/public-api';
import { CoreSettingsView } from '../features/settings/public-api';
import { DemoSeedCard, PilotEvaluationSection } from '../features/pilot/public-api';
import { AppLayout } from './AppLayout';
import { useAppSession } from './useAppSession';

export function App() {
  const { route, navigate, session, checking, notice, notify, signOut, retryConnection, authenticated } = useAppSession();
  if (route.view === 'landing') {
    return <LandingPage signedIn={Boolean(session)} />;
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
  if (route.view === 'session' && route.id) {
    return (
      <SessionView
        key={`${session.subject}:${route.id}`}
        id={route.id}
        accountId={session.subject}
        onReturn={() => navigate('return')}
        onNotice={notify}
      />
    );
  }
  return (
    <AppLayout key={session.subject} view={route.view} onNavigate={navigate} session={session} onLogout={signOut} onNotice={notify}>
      {['return', 'login', 'register'].includes(route.view) ? (
        <ReturnView
          onSession={id => navigate(`session/${id}`)}
          onNavigate={navigate}
          onNotice={notify}
        />
      ) : route.view === 'projects' ? (
        <ProjectsView onNavigate={navigate} onNotice={notify} />
      ) : route.view === 'planner' ? (
        <PlannerView onSession={id => navigate(`session/${id}`)} onNavigate={navigate} onNotice={notify} />
      ) : route.view === 'habits' ? (
        <HabitsView onNotice={notify} />
      ) : route.view === 'assistant' ? (
        <AssistantChatView onSession={id => navigate(`session/${id}`)} onNavigate={navigate} onNotice={notify} />
      ) : route.view === 'dashboard' ? (
        <DashboardView onContinue={() => navigate('return')} onSession={id => navigate(`session/${id}`)} />
      ) : route.view === 'survey' ? (
        <section className="mx-auto w-full max-w-4xl space-y-5" aria-labelledby="survey-heading">
          <h1 id="survey-heading" className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Khảo sát trải nghiệm sử dụng
          </h1>
          <PilotEvaluationSection />
        </section>
      ) : route.view === 'workspace-init' ? (
        <section className="mx-auto w-full max-w-4xl space-y-5" aria-labelledby="workspace-init-heading">
          <h1 id="workspace-init-heading" className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Khởi tạo không gian làm việc
          </h1>
          <DemoSeedCard
            onSeeded={res => {
              notify(`Đã khởi tạo không gian "${res.projectTitle}".`);
              navigate('projects');
            }}
          />
        </section>
      ) : (
        <CoreSettingsView email={session.email} onDeleted={() => navigate('landing')} onNotice={notify} />
      )}
    </AppLayout>
  );
}
