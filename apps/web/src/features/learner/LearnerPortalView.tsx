import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BotElo,
  ChessLanguage,
  ChessSessionView,
  ChessStreamStage,
  HintLevel,
  KgGraph,
  LearnerDashboard,
  PlayerColor,
  StudentPuzzleView,
} from '@pyneath/contracts';
import {
  createChessSession,
  getChessPath,
  getChessSession,
  getLearnerDashboard,
  listChessPuzzles,
  listChessSessions,
  startChessDetour,
  streamChessChat,
  submitChessChat,
  submitChessMove,
  updateChessScratchpad,
} from '../../shared/api/clients/chess';
import { ApiRequestError } from '../../shared/api/transport';
import type { RefutationPreviewRequest } from '../../shared/components/chess/PixelChessBoard';
import type { MartenMascotPose } from '../../shared/components/marten/MartenMascot';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { ErrorMessage } from '../../shared/components/ui';
import { createChessSocket } from '../../shared/realtime/chessSocket';
import { BoardTab } from './BoardTab';
import { PathTab } from './PathTab';
import { ProgressTab } from './ProgressTab';
import { TodayTab } from './TodayTab';

export type LearnerTabId = 'today' | 'path' | 'board' | 'progress';

interface StoredChessPrefs {
  preferredLanguage: ChessLanguage;
  autoReplayRefutation: boolean;
}

function readStoredChessPrefs(): StoredChessPrefs {
  try {
    const raw = localStorage.getItem('pyneath.chessPrefs');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredChessPrefs>;
      return {
        preferredLanguage: parsed.preferredLanguage === 'en' ? 'en' : 'vi',
        autoReplayRefutation: typeof parsed.autoReplayRefutation === 'boolean' ? parsed.autoReplayRefutation : true,
      };
    }
  } catch {
    // Optional storage
  }
  return { preferredLanguage: 'vi', autoReplayRefutation: true };
}

function isNonRetryableClientError(err: unknown): boolean {
  if (err instanceof ApiRequestError && err.status !== undefined && err.status >= 400 && err.status < 500) {
    return true;
  }
  if (err instanceof Error && (err.name === 'SessionExpiredError' || (err as { code?: string }).code === 'UNAUTHENTICATED')) {
    return true;
  }
  return false;
}

export function LearnerPortalView({
  activeTab,
  sessionIdParam,
  onNavigateTab,
  onNotice,
}: {
  activeTab: LearnerTabId;
  sessionIdParam?: string;
  onNavigateTab: (tab: LearnerTabId, sessionId?: string) => void;
  onNotice: (text: string) => void;
}) {
  const prefs = useMemo(readStoredChessPrefs, []);
  const language: ChessLanguage = prefs.preferredLanguage;

  const [dashboard, setDashboard] = useState<LearnerDashboard | null>(null);
  const [graph, setGraph] = useState<KgGraph | null>(null);
  const [puzzles, setPuzzles] = useState<StudentPuzzleView[]>([]);
  const [sessions, setSessions] = useState<ChessSessionView[]>([]);
  const [activeSession, setActiveSession] = useState<ChessSessionView | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [turnError, setTurnError] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  const [streaming, setStreaming] = useState(false);
  const [streamingStages, setStreamingStages] = useState<
    Partial<Record<ChessStreamStage, { status: 'running' | 'completed'; detail?: string }>>
  >({});
  const [streamingText, setStreamingText] = useState('');
  const [refutationPreview, setRefutationPreview] = useState<RefutationPreviewRequest | null>(null);
  const [detourSuggestedSkillId, setDetourSuggestedSkillId] = useState<string | null>(null);
  const [martenPose, setMartenPose] = useState<MartenMascotPose>('guiding');
  const abortRef = useRef<AbortController | null>(null);

  const applySessionSelection = useCallback((chosen: ChessSessionView) => {
    setActiveSession(chosen);
    setTurnError('');
    if (chosen.status === 'solved') setMartenPose('happy');
    else setMartenPose('guiding');
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dash, pathData, puzData, sessData] = await Promise.all([
        getLearnerDashboard(),
        getChessPath(),
        listChessPuzzles(),
        listChessSessions(),
      ]);
      setDashboard(dash);
      setGraph(pathData);
      setPuzzles(puzData.puzzles);
      setSessions(sessData.sessions);

      let chosen: ChessSessionView | null = null;
      if (sessionIdParam) {
        try {
          chosen = await getChessSession(sessionIdParam);
        } catch {
          chosen = sessData.sessions[0] ?? null;
        }
      } else {
        chosen = sessData.sessions[0] ?? null;
      }

      if (!chosen && puzData.puzzles.length > 0) {
        chosen = await createChessSession({
          mode: 'puzzle',
          puzzleId: dash.recommendedPuzzle?.id ?? puzData.puzzles[0].id,
          language,
        });
        setSessions(prev => [chosen!, ...prev]);
      }

      if (chosen) {
        applySessionSelection(chosen);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa thể tải dữ liệu luyện tập.');
    } finally {
      setLoading(false);
    }
  }, [applySessionSelection, language, sessionIdParam]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!activeSession?.id) return;
    let socketClient: ReturnType<typeof createChessSocket> | null = null;
    try {
      socketClient = createChessSocket();
      void socketClient.joinSession(activeSession.id);
      const offSession = socketClient.onSessionUpdated(updated => {
        if (updated.id === activeSession.id) {
          setActiveSession(updated);
        }
      });
      const offMastery = socketClient.onMasteryUpdated(payload => {
        setGraph(prev =>
          prev
            ? {
                ...prev,
                nodes: prev.nodes.map(n => ({
                  ...n,
                  pMastery: payload.activeMastery[n.id] ?? n.pMastery,
                })),
              }
            : prev,
        );
      });
      return () => {
        offSession();
        offMastery();
        socketClient?.disconnect();
      };
    } catch {
      return undefined;
    }
  }, [activeSession?.id]);

  const refreshSummaries = () => {
    void Promise.all([getLearnerDashboard(), getChessPath()])
      .then(([dash, pathData]) => {
        setDashboard(dash);
        setGraph(pathData);
      })
      .catch(() => null);
  };

  const handleStartPuzzle = async (puzzleId: string) => {
    if (busyAction || streaming) return;
    setBusyAction(true);
    try {
      const created = await createChessSession({ mode: 'puzzle', puzzleId, language });
      applySessionSelection(created);
      setSessions(prev => [created, ...prev.filter(s => s.id !== created.id)]);
      setDetourSuggestedSkillId(null);
      setRefutationPreview(null);
      onNavigateTab('board', created.id);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể mở thế cờ.');
    } finally {
      setBusyAction(false);
    }
  };

  const handlePracticeSkill = async (skillId: string) => {
    if (busyAction || streaming) return;
    setBusyAction(true);
    try {
      const created = await createChessSession({ mode: 'puzzle', skillId, language });
      applySessionSelection(created);
      setSessions(prev => [created, ...prev.filter(s => s.id !== created.id)]);
      setDetourSuggestedSkillId(null);
      setRefutationPreview(null);
      onNavigateTab('board', created.id);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể mở bài tập kỹ năng này.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleStartBotGame = async (botElo: BotElo, playerColor: PlayerColor) => {
    if (busyAction || streaming) return;
    setBusyAction(true);
    try {
      const created = await createChessSession({
        mode: 'practice_game',
        botElo,
        playerColor,
        language,
      });
      applySessionSelection(created);
      setSessions(prev => [created, ...prev.filter(s => s.id !== created.id)]);
      setDetourSuggestedSkillId(null);
      setRefutationPreview(null);
      onNavigateTab('board', created.id);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể khởi tạo ván đấu với máy.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateCustomFen = async (customFen: string) => {
    setBusyAction(true);
    try {
      const created = await createChessSession({
        mode: 'custom_fen',
        customFen,
        language,
      });
      applySessionSelection(created);
      setSessions(prev => [created, ...prev.filter(s => s.id !== created.id)]);
      setDetourSuggestedSkillId(null);
      setRefutationPreview(null);
      onNavigateTab('board', created.id);
      onNotice('Đã phân tích thế cờ FEN và mở bàn cờ luyện tập.');
    } finally {
      setBusyAction(false);
    }
  };

  const handlePlayMove = async (move: {
    from: string;
    to: string;
    promotion?: 'q' | 'r' | 'b' | 'n';
    uci: string;
    san: string;
  }) => {
    if (!activeSession || busyAction || streaming) return;
    setBusyAction(true);
    setTurnError('');
    setMartenPose('thinking');
    try {
      const res = await submitChessMove(activeSession.id, {
        from: move.from,
        to: move.to,
        promotion: move.promotion,
        language,
      });
      setActiveSession(res.session);
      setSessions(prev => prev.map(s => (s.id === res.session.id ? res.session : s)));

      const latestAnnotations = res.turn?.boardAnnotations ?? res.session.latestAnnotations;
      if (latestAnnotations?.refutationMoveUci) {
        setRefutationPreview({
          triggerKey: `${res.turn?.id ?? Date.now()}`,
          blunderMoveUci: move.uci,
          refutationMoveUci: latestAnnotations.refutationMoveUci,
          refutationSan: latestAnnotations.refutationSan,
        });
      }

      if (res.session.status === 'solved') {
        setMartenPose('happy');
        onNotice('Chúc mừng! Bạn đã giải chính xác thế cờ này.');
      } else {
        setMartenPose('guiding');
      }
      refreshSummaries();
    } catch (err) {
      setMartenPose('guiding');
      const msg = err instanceof Error ? err.message : 'Chưa thể ghi nhận nước đi.';
      setTurnError(msg);
      onNotice(msg);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSendChat = async (message: string, hintLevel?: HintLevel): Promise<boolean> => {
    if (!activeSession || streaming) return false;
    const sessionId = activeSession.id;
    const optimisticTurnId = `local-${Date.now()}`;
    const optimisticTurn = {
      id: optimisticTurnId,
      sessionId,
      turnIndex: activeSession.turns.length + 1,
      role: 'student' as const,
      content: message,
      language,
      hintLevel: null,
      moveUci: null,
      moveSan: null,
      fenAfter: null,
      evalCp: null,
      moveQuality: null,
      misconceptionCode: null,
      misconceptionTitle: null,
      boardAnnotations: null,
      bktTrace: null,
      guardrailAudit: null,
      agentPipelineTrace: [],
      detourTriggered: false,
      isSolved: false,
      createdAt: new Date().toISOString(),
    };

    const rollback = () => {
      setActiveSession(prev =>
        prev && prev.id === sessionId
          ? { ...prev, turns: prev.turns.filter(t => t.id !== optimisticTurnId) }
          : prev,
      );
      setMartenPose('guiding');
    };

    setTurnError('');
    setActiveSession(prev => (prev ? { ...prev, turns: [...prev.turns, optimisticTurn] } : prev));
    setStreaming(true);
    setStreamingStages({});
    setStreamingText('');
    setMartenPose('thinking');

    const controller = new AbortController();
    abortRef.current = controller;
    let receivedDone = false;
    let streamError: string | null = null;

    try {
      await streamChessChat(
        sessionId,
        { message, language, requestedHintLevel: hintLevel },
        event => {
          if (event.type === 'stage') {
            setStreamingStages(prev => ({
              ...prev,
              [event.stage]: { status: event.status, detail: event.detail },
            }));
          } else if (event.type === 'token') {
            setStreamingText(prev => prev + event.delta);
          } else if (event.type === 'metadata') {
            if (event.detourSuggestedSkillId) setDetourSuggestedSkillId(event.detourSuggestedSkillId);
            if (event.isSolved) setMartenPose('happy');
            else setMartenPose('guiding');
          } else if (event.type === 'done') {
            receivedDone = true;
            setActiveSession(event.session);
            setSessions(prev => prev.map(s => (s.id === event.session.id ? event.session : s)));
            refreshSummaries();
          } else if (event.type === 'error') {
            streamError = event.message;
          }
        },
        { signal: controller.signal },
      );

      if (streamError) {
        rollback();
        setTurnError(streamError);
        onNotice(streamError);
        return false;
      }

      if (!receivedDone && !controller.signal.aborted) {
        const fresh = await getChessSession(sessionId);
        setActiveSession(fresh);
      }
      return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (!receivedDone) rollback();
        return false;
      }
      if (isNonRetryableClientError(err)) {
        rollback();
        const msg = err instanceof Error ? err.message : 'Chưa thể gửi câu hỏi.';
        setTurnError(msg);
        onNotice(msg);
        return false;
      }

      try {
        const res = await submitChessChat(sessionId, { message, language, requestedHintLevel: hintLevel });
        setActiveSession(res.session);
        refreshSummaries();
        return true;
      } catch (fallbackErr) {
        rollback();
        const msg = fallbackErr instanceof Error ? fallbackErr.message : 'Chưa thể gửi câu hỏi.';
        setTurnError(msg);
        onNotice(msg);
        return false;
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleSaveScratchpad = async (scratchpadText: string) => {
    if (!activeSession) return;
    try {
      await updateChessScratchpad(activeSession.id, { scratchpadText });
      setActiveSession(prev => (prev ? { ...prev, scratchpadText } : prev));
      onNotice('Đã lưu ghi chú tính biến.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể lưu nháp lúc này.');
    }
  };

  const handleStartDetour = async (targetSkillId: string) => {
    if (!activeSession || busyAction || streaming) return;
    setBusyAction(true);
    try {
      const detour = await startChessDetour(activeSession.id, { targetSkillId, language });
      applySessionSelection(detour);
      setSessions(prev => [detour, ...prev.filter(s => s.id !== detour.id)]);
      setDetourSuggestedSkillId(null);
      onNavigateTab('board', detour.id);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể mở bài ôn tập nền tảng.');
    } finally {
      setBusyAction(false);
    }
  };

  const tabMeta = {
    today: { title: 'Hôm nay', icon: 'home' as const },
    path: { title: 'Lộ trình Chiến thuật', icon: 'dag' as const },
    board: { title: 'Bàn cờ Luyện tập', icon: 'play' as const },
    progress: { title: 'Tiến bộ của bạn', icon: 'dashboard' as const },
  }[activeTab];

  return (
    <section className="flex min-w-0 flex-1 flex-col" aria-labelledby="learner-portal-heading">
      <WorkspaceHeader icon={tabMeta.icon} title={tabMeta.title} headingId="learner-portal-heading" />

      <div className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-6 sm:py-5">
        {error && (
          <div className="mb-4">
            <ErrorMessage message={error} retry={() => void loadAll()} />
          </div>
        )}

        {loading ? (
          <div className="h-[420px] animate-pulse rounded-[2px] border border-border bg-card/60" />
        ) : activeTab === 'today' && dashboard ? (
          <TodayTab
            dashboard={dashboard}
            busyAction={busyAction}
            onStartRecommendedPuzzle={id => void handleStartPuzzle(id)}
            onStartBotGame={(elo, color) => void handleStartBotGame(elo, color)}
            onOpenSession={id => {
              const found = sessions.find(s => s.id === id);
              if (found) applySessionSelection(found);
              onNavigateTab('board', id);
            }}
            onOpenPath={() => onNavigateTab('path')}
          />
        ) : activeTab === 'path' ? (
          <PathTab
            graph={graph}
            puzzles={puzzles}
            busyAction={busyAction}
            onPracticeSkill={id => void handlePracticeSkill(id)}
            onStartPuzzle={id => void handleStartPuzzle(id)}
          />
        ) : activeTab === 'progress' && dashboard ? (
          <ProgressTab
            dashboard={dashboard}
            graph={graph}
            onPracticeSkill={id => void handlePracticeSkill(id)}
          />
        ) : (
          <BoardTab
            session={activeSession}
            puzzles={puzzles}
            sessions={sessions}
            language={language}
            streaming={streaming}
            streamingStages={streamingStages}
            streamingText={streamingText}
            turnError={turnError}
            busyAction={busyAction}
            autoReplayRefutation={prefs.autoReplayRefutation}
            refutationPreview={refutationPreview}
            detourSuggestedSkillId={detourSuggestedSkillId}
            martenPose={martenPose}
            onDismissTurnError={() => setTurnError('')}
            onPlayMove={move => void handlePlayMove(move)}
            onSendChat={handleSendChat}
            onCancelStream={() => abortRef.current?.abort()}
            onSaveScratchpad={handleSaveScratchpad}
            onStartPuzzle={id => void handleStartPuzzle(id)}
            onStartBotGame={(elo, color) => void handleStartBotGame(elo, color)}
            onCreateCustomFen={handleCreateCustomFen}
            onSelectSession={id => {
              const found = sessions.find(s => s.id === id);
              if (found) applySessionSelection(found);
              onNavigateTab('board', id);
            }}
            onStartDetour={id => void handleStartDetour(id)}
          />
        )}
      </div>
    </section>
  );
}
