import { PactRealtime, PactsView } from '../features/pacts/public-api';
import { LandingPage } from '../features/landing/public-api';
import { AuthView } from '../features/auth/public-api';
import { ReturnView } from '../features/return/public-api';
import { DashboardView } from '../features/dashboard/public-api';
import { CampsView } from '../features/camps/public-api';
import { CampView } from '../features/camps/public-api';
import { PactView } from '../features/pacts/public-api';
import { SessionView } from '../features/focus/public-api';
import { MemoryView } from '../features/memory/public-api';
import { CoreSettingsView } from '../features/settings/public-api';
import { AuthLoading } from '../features/auth/public-api';
import { ProjectsView } from '../features/projects/public-api';
import { AppLayout } from './AppLayout';
import { useAppSession } from './useAppSession';
import { InviteView } from '../features/camps/public-api';
import { writePrivateDraft, draftOwner } from '../shared/auth/privateDrafts';
import { PactReminder } from '../features/pacts/public-api';

import { PersonalForestProvider } from '../features/memory/public-api';
import { PlannerView } from '../features/planner/public-api';
import { HabitsView } from '../features/habits/public-api';
import { AssistantChatView } from '../features/assistance/public-api';

export function App() {
  const { route, navigate, session, checking, notice, setNotice, signOut, retryConnection, authenticated } = useAppSession();
  if (route.view === 'landing') {
    return session ? (
      <>
        <PactRealtime
          key={`pact-realtime:${session.subject}`}
          accountId={session.subject}
          onOpenPact={id => navigate(`pact/${id}`)}
          onOpenSession={id => navigate(`session/${id}`)}
        />
        <LandingPage signedIn />
      </>
    ) : (
      <LandingPage signedIn={false} />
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
  const reminder = <PactReminder key={`reminder:${session.subject}`} onOpen={id => navigate(`pact/${id}`)} />;
  const realtime = (
    <PactRealtime
      key={`pact-realtime:${session.subject}`}
      accountId={session.subject}
      onOpenPact={id => navigate(`pact/${id}`)}
      onOpenSession={id => navigate(`session/${id}`)}
    />
  );
  if (route.view === 'session' && route.id) {
    return (
      <PersonalForestProvider key={session.subject}>
        {realtime}
        {reminder}
        <SessionView
          key={`${session.subject}:${route.id}`}
          id={route.id}
          accountId={session.subject}
          onReturn={() => navigate('return')}
          onRepeatPact={(campId, pactId) => {
            writePrivateDraft(draftOwner(), `camp:${campId}:repeat`, pactId, true);
            navigate(`camp/${campId}`);
          }}
          onNotice={setNotice}
        />
      </PersonalForestProvider>
    );
  }
  return (
    <PersonalForestProvider key={session.subject}>
      {realtime}
      {route.view === 'camp' && reminder}
      <AppLayout key={session.subject} view={route.view} onNavigate={navigate} session={session} onLogout={signOut}>
        {route.view !== 'camp' && reminder}
        {notice && (
          <p className="notice" role="alert">
            {notice}
          </p>
        )}
        {['return', 'login', 'register'].includes(route.view) ? (
          <ReturnView
            onSession={id => navigate(`session/${id}`)}
            onPact={id => navigate(`pact/${id}`)}
            onNotice={setNotice}
          />
        ) : route.view === 'projects' ? (
          <ProjectsView onNavigate={navigate} onNotice={setNotice} />
        ) : route.view === 'planner' ? (
          <PlannerView onSession={id => navigate(`session/${id}`)} onNotice={setNotice} />
        ) : route.view === 'habits' ? (
          <HabitsView />
        ) : route.view === 'assistant' ? (
          <AssistantChatView onSession={id => navigate(`session/${id}`)} onNavigate={navigate} onNotice={setNotice} />
        ) : route.view === 'dashboard' ? (
          <DashboardView onContinue={() => navigate('return')} onSession={id => navigate(`session/${id}`)} />
        ) : route.view === 'pacts' ? (
          <PactsView onOpen={id => navigate(`pact/${id}`)} onSession={id => navigate(`session/${id}`)} />
        ) : route.view === 'camps' ? (
          <CampsView onOpen={id => navigate(`camp/${id}`)} onNotice={setNotice} />
        ) : route.view === 'camp' && route.id ? (
          <CampView
            key={route.id}
            id={route.id}
            accountId={session.subject}
            onLeave={() => navigate('camps')}
            onPact={id => navigate(`pact/${id}`)}
            onNotice={setNotice}
          />
        ) : route.view === 'pact' && route.id ? (
          <PactView
            key={route.id}
            id={route.id}
            accountId={session.subject}
            onSession={id => navigate(`session/${id}`)}
            onPacts={() => navigate('pacts')}
            onNotice={setNotice}
          />
        ) : route.view === 'invite' && route.id ? (
          <InviteView
            key={route.id}
            token={route.id}
            onOpen={id => navigate(`camp/${id}`)}
            onDeclined={() => {
              setNotice('Đã chọn không tham gia Camp này.');
              navigate('camps');
            }}
            onCamps={() => navigate('camps')}
          />
        ) : route.view === 'memory' ? (
          <MemoryView onNotice={setNotice} />
        ) : (
          <CoreSettingsView email={session.email} onDeleted={() => navigate('landing')} onNotice={setNotice} />
        )}
      </AppLayout>
    </PersonalForestProvider>
  );
}
