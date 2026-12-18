import { useCallback, useEffect, useRef, useState } from 'react';
import type { WerewolfRoomView } from '@pyneath/contracts';
import { LandingPage } from '../features/landing/public-api';
import { AuthLoading, AuthView } from '../features/auth/public-api';
import { LobbyView } from '../features/lobby/public-api';
import { GameRoomView } from '../features/game/public-api';
import { InspectorView } from '../features/inspector/public-api';
import { TournamentView } from '../features/tournament/public-api';
import { CoreSettingsView } from '../features/settings/public-api';
import { joinWerewolfByCode } from '../shared/api/clients/werewolf';
import { getStoredPlayerName, type AuthSession } from '../shared/auth/auth';
import { Button, ErrorMessage } from '../shared/components/ui';
import { AppLayout } from './AppLayout';
import { useAppSession } from './useAppSession';

const inFlightJoinByCode = new Map<string, Promise<WerewolfRoomView & { roomId: string }>>();

function JoinByCodeView({
  code,
  session,
  onJoined,
  onBackLobby,
  onNotice,
}: {
  code: string;
  session: AuthSession;
  onJoined: (roomId: string) => void;
  onBackLobby: () => void;
  onNotice: (text: string) => void;
}) {
  const [error, setError] = useState('');
  const onJoinedRef = useRef(onJoined);
  const onNoticeRef = useRef(onNotice);
  onJoinedRef.current = onJoined;
  onNoticeRef.current = onNotice;

  const attemptJoin = useCallback(async (signal?: { active: boolean }) => {
    setError('');
    const cacheKey = `${session.subject}:${code}`;
    let pending = inFlightJoinByCode.get(cacheKey);
    if (!pending) {
      pending = joinWerewolfByCode({
        code,
        displayName: getStoredPlayerName(session),
      });
      inFlightJoinByCode.set(cacheKey, pending);
      void pending.finally(() => {
        if (inFlightJoinByCode.get(cacheKey) === pending) {
          inFlightJoinByCode.delete(cacheKey);
        }
      });
    }
    try {
      const joined = await pending;
      if (signal && !signal.active) return;
      onNoticeRef.current(`Đã vào phòng ${joined.room.code}.`);
      onJoinedRef.current(joined.room.id);
    } catch (err) {
      if (signal && !signal.active) return;
      setError(err instanceof Error ? err.message : `Không tìm thấy bàn ${code} hoặc ván đã bắt đầu.`);
    }
  }, [code, session]);

  useEffect(() => {
    const signal = { active: true };
    void attemptJoin(signal);
    return () => {
      signal.active = false;
    };
  }, [code, session.subject]);

  return (
    <section className="mx-auto grid w-full max-w-md gap-4 px-5 py-16 text-center" aria-live="polite">
      {!error ? (
        <p role="status" className="m-0 text-sm text-muted-foreground">
          Đang dẫn bạn vào bàn <strong className="font-mono text-foreground">{code}</strong>…
        </p>
      ) : (
        <div className="grid gap-3">
          <ErrorMessage message={error} retry={() => void attemptJoin()} />
          <Button type="button" variant="outline" size="sm" onClick={onBackLobby}>
            Quay lại Sảnh Làng
          </Button>
        </div>
      )}
    </section>
  );
}

export function App() {
  const { route, navigate, session, checking, notice, notify, signOut, retryConnection, authenticated } = useAppSession();
  if (route.view === 'landing') {
    return <LandingPage signedIn={Boolean(session)} />;
  }
  if (checking) return <AuthLoading />;
  if (!session) {
    const authMode =
      route.view === 'register'
        ? 'register'
        : route.view === 'login'
          ? 'login'
          : 'guest';
    return (
      <AuthView
        mode={authMode}
        inviteCode={route.view === 'join' ? route.id : undefined}
        connectionError={notice}
        onRetry={retryConnection}
        onSuccess={authenticated}
      />
    );
  }
  return (
    <AppLayout key={session.subject} view={route.view} onNavigate={navigate} session={session} onLogout={signOut}>
      {route.view === 'join' && route.id ? (
        <JoinByCodeView
          key={`join:${session.subject}:${route.id}`}
          code={route.id}
          session={session}
          onJoined={id => navigate(`room/${id}`)}
          onBackLobby={() => navigate('lobby')}
          onNotice={notify}
        />
      ) : route.view === 'room' && route.id ? (
        <GameRoomView
          key={`${session.subject}:${route.id}`}
          roomId={route.id}
          session={session}
          onBackLobby={() => navigate('lobby')}
          onOpenInspector={id => navigate(`inspector/${id}`)}
          onNotice={notify}
        />
      ) : route.view === 'inspector' && route.id ? (
        <InspectorView
          key={`insp:${session.subject}:${route.id}`}
          roomId={route.id}
          onBackRoom={id => navigate(`room/${id}`)}
        />
      ) : route.view === 'tournament' ? (
        <TournamentView onNotice={notify} />
      ) : route.view === 'settings' ? (
        <CoreSettingsView email={session.email} onDeleted={() => navigate('landing')} onNotice={notify} />
      ) : (
        <LobbyView
          session={session}
          onEnterRoom={id => navigate(`room/${id}`)}
          onOpenInspector={id => navigate(`inspector/${id}`)}
          onOpenTournament={() => navigate('tournament')}
          onNotice={notify}
        />
      )}
    </AppLayout>
  );
}
