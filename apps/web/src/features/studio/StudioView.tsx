import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BktMathTrace,
  HintLevel,
  HintMode,
  KgGraph,
  SocraticLanguage,
  SocraticSessionView,
  SocraticStreamStage,
  StudentProblemView,
} from '@pyneath/contracts';
import {
  createSocraticSession,
  getSocraticKg,
  getSocraticSession,
  listSocraticProblems,
  listSocraticSessions,
  startSocraticDetour,
  streamSocraticTurn,
  submitSocraticTurn,
} from '../../shared/api/clients/socratic';
import { ApiRequestError } from '../../shared/api/transport';
import type { MartenMascotPose } from '../../shared/components/marten/MartenMascot';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { Badge, ErrorMessage } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { createSocraticSocket } from '../../shared/realtime/socraticSocket';
import { BktInspectorDrawer } from './BktInspectorDrawer';
import { DialoguePane } from './DialoguePane';
import { KnowledgeGraphDag } from './KnowledgeGraphDag';

interface StoredSocraticPrefs {
  preferredLanguage: SocraticLanguage;
  defaultHintMode: HintMode;
  autoExpandBktTrace: boolean;
}

export function readStoredSocraticPrefs(): StoredSocraticPrefs {
  try {
    const raw = localStorage.getItem('pyneath.socraticPrefs');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredSocraticPrefs>;
      return {
        preferredLanguage: parsed.preferredLanguage === 'en' ? 'en' : 'vi',
        defaultHintMode:
          parsed.defaultHintMode === 'socratic_strict' || parsed.defaultHintMode === 'guided'
            ? parsed.defaultHintMode
            : 'adaptive',
        autoExpandBktTrace: Boolean(parsed.autoExpandBktTrace),
      };
    }
  } catch {
    // Optional storage
  }
  return {
    preferredLanguage: 'vi',
    defaultHintMode: 'adaptive',
    autoExpandBktTrace: false,
  };
}

export function resolveInitialHintLevel(
  mode: HintMode,
  sessionHintLevel?: HintLevel,
): HintLevel | undefined {
  if (mode === 'socratic_strict') return 1;
  if (mode === 'guided') return 2;
  return sessionHintLevel;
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

export function StudioView({
  sessionIdParam,
  onSelectSession,
  onNotice,
}: {
  sessionIdParam?: string;
  onSelectSession: (sessionId?: string) => void;
  onNotice: (text: string) => void;
}) {
  const initialPrefs = useMemo(readStoredSocraticPrefs, []);
  const [graph, setGraph] = useState<KgGraph | null>(null);
  const [problems, setProblems] = useState<StudentProblemView[]>([]);
  const [sessions, setSessions] = useState<SocraticSessionView[]>([]);
  const [activeSession, setActiveSession] = useState<SocraticSessionView | null>(null);
  const [selectedConceptId, setSelectedConceptId] = useState<string | null>(null);
  const [language, setLanguage] = useState<SocraticLanguage>(initialPrefs.preferredLanguage);
  const languageRef = useRef<SocraticLanguage>(language);
  languageRef.current = language;

  const [requestedHintLevel, setRequestedHintLevel] = useState<HintLevel | undefined>(() =>
    resolveInitialHintLevel(initialPrefs.defaultHintMode),
  );
  const [mobileTab, setMobileTab] = useState<'dialogue' | 'kg'>('dialogue');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [turnError, setTurnError] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  const [streaming, setStreaming] = useState(false);
  const [streamingStages, setStreamingStages] = useState<
    Partial<Record<SocraticStreamStage, { status: 'running' | 'completed'; detail?: string }>>
  >({});
  const [streamingText, setStreamingText] = useState('');
  const [latestTrace, setLatestTrace] = useState<BktMathTrace | null>(null);
  const [latestDetourConceptId, setLatestDetourConceptId] = useState<string | null>(null);
  const [martenPose, setMartenPose] = useState<MartenMascotPose>('guiding');
  const abortRef = useRef<AbortController | null>(null);

  const applySessionSelection = useCallback(
    (chosen: SocraticSessionView) => {
      setActiveSession(chosen);
      setSelectedConceptId(chosen.problem.conceptId);
      setRequestedHintLevel(resolveInitialHintLevel(initialPrefs.defaultHintMode, chosen.currentHintLevel));
      setTurnError('');
      const lastTutor = [...chosen.turns].reverse().find(t => t.role === 'tutor');
      if (lastTutor?.bktTrace) setLatestTrace(lastTutor.bktTrace);
      if (lastTutor?.guardrailAudit?.status === 'blocked_injection') setMartenPose('guardrail');
      else if (chosen.status === 'solved') setMartenPose('happy');
      else setMartenPose('guiding');
    },
    [initialPrefs.defaultHintMode],
  );

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [kgData, probData, sessData] = await Promise.all([
        getSocraticKg(),
        listSocraticProblems(),
        listSocraticSessions(),
      ]);
      setGraph(kgData);
      setProblems(probData.problems);
      setSessions(sessData.sessions);

      let chosen: SocraticSessionView | null = null;
      if (sessionIdParam) {
        try {
          chosen = await getSocraticSession(sessionIdParam);
        } catch {
          chosen = sessData.sessions[0] ?? null;
        }
      } else {
        chosen = sessData.sessions[0] ?? null;
      }

      if (!chosen && probData.problems.length > 0) {
        chosen = await createSocraticSession({ problemId: probData.problems[0].id, language: languageRef.current });
        setSessions(prev => [chosen!, ...prev]);
      }

      if (chosen) {
        applySessionSelection(chosen);
      } else if (kgData.nodes.length > 0) {
        setSelectedConceptId(kgData.nodes[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải Socratic Studio.');
    } finally {
      setLoading(false);
    }
  }, [applySessionSelection, sessionIdParam]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  // Socket.IO realtime subscription for active session & mastery updates
  useEffect(() => {
    if (!activeSession?.id) return;
    let socketClient: ReturnType<typeof createSocraticSocket> | null = null;
    try {
      socketClient = createSocraticSocket();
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
                nodes: prev.nodes.map(node => ({
                  ...node,
                  pMastery: payload.activeMastery[node.id] ?? node.pMastery,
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

  const handleSelectProblem = async (problemId: string) => {
    if (busyAction || streaming) return;
    setBusyAction(true);
    try {
      const created = await createSocraticSession({ problemId, language });
      applySessionSelection(created);
      setSessions(prev => [created, ...prev.filter(s => s.id !== created.id)]);
      setLatestDetourConceptId(null);
      onSelectSession(created.id);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể mở bài toán đã chọn.');
    } finally {
      setBusyAction(false);
    }
  };

  const handlePracticeConcept = async (conceptId: string) => {
    if (busyAction || streaming) return;
    setBusyAction(true);
    try {
      const created = await createSocraticSession({ conceptId, language });
      applySessionSelection(created);
      setSessions(prev => [created, ...prev.filter(s => s.id !== created.id)]);
      setLatestDetourConceptId(null);
      setMobileTab('dialogue');
      onSelectSession(created.id);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể mở phiên luyện tập khái niệm này.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateCustomProblem = async (prompt: string) => {
    const created = await createSocraticSession({ customProblemPrompt: prompt, language });
    applySessionSelection(created);
    setSessions(prev => [created, ...prev.filter(s => s.id !== created.id)]);
    setLatestDetourConceptId(null);
    onSelectSession(created.id);
    onNotice('Đã phân tích bài toán tự nhập và khởi tạo phiên Socratic.');
  };

  const handleStartDetour = async (conceptId: string) => {
    if (!activeSession || busyAction || streaming) return;
    setBusyAction(true);
    try {
      const detour = await startSocraticDetour(activeSession.id, { targetConceptId: conceptId, language });
      applySessionSelection(detour);
      setSessions(prev => [detour, ...prev.filter(s => s.id !== detour.id)]);
      setLatestDetourConceptId(null);
      onSelectSession(detour.id);
      onNotice(`Đã rẽ nhánh ôn tập kiến thức tiên quyết ${conceptId}.`);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Không thể khởi tạo nhánh ôn tập.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitTurn = async (message: string, hintLevel?: HintLevel): Promise<boolean> => {
    if (!activeSession || streaming) return false;
    const sessionId = activeSession.id;
    const optimisticTurnId = `local-${Date.now()}`;
    const optimisticStudentTurn = {
      id: optimisticTurnId,
      sessionId,
      turnIndex: activeSession.turns.length + 1,
      role: 'student' as const,
      content: message,
      language,
      hintLevel: null,
      misconceptionCode: null,
      misconceptionTitle: null,
      bktTrace: null,
      guardrailAudit: null,
      agentPipelineTrace: [],
      detourTriggered: false,
      isSolved: false,
      createdAt: new Date().toISOString(),
    };

    const rollbackOptimisticTurn = () => {
      setActiveSession(prev =>
        prev && prev.id === sessionId
          ? { ...prev, turns: prev.turns.filter(t => t.id !== optimisticTurnId) }
          : prev,
      );
      setMartenPose('guiding');
    };

    setTurnError('');
    setActiveSession(prev => (prev ? { ...prev, turns: [...prev.turns, optimisticStudentTurn] } : prev));
    setStreaming(true);
    setStreamingStages({});
    setStreamingText('');
    setLatestDetourConceptId(null);
    setMartenPose('thinking');

    const controller = new AbortController();
    abortRef.current = controller;
    let receivedDone = false;
    let streamError: string | null = null;

    try {
      await streamSocraticTurn(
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
            if (event.bktTrace) setLatestTrace(event.bktTrace);
            if (event.detourSuggestedConceptId) setLatestDetourConceptId(event.detourSuggestedConceptId);
            if (event.guardrailAudit.status === 'blocked_injection') setMartenPose('guardrail');
            else if (event.isSolved) setMartenPose('happy');
            else setMartenPose('guiding');
          } else if (event.type === 'done') {
            receivedDone = true;
            setActiveSession(event.session);
            setRequestedHintLevel(resolveInitialHintLevel(initialPrefs.defaultHintMode, event.session.currentHintLevel));
            setSessions(prev => prev.map(s => (s.id === event.session.id ? event.session : s)));
            void getSocraticKg()
              .then(freshKg => {
                if (freshKg) setGraph(freshKg);
              })
              .catch(() => null);
          } else if (event.type === 'error') {
            streamError = event.message;
          }
        },
        { signal: controller.signal },
      );

      if (streamError) {
        rollbackOptimisticTurn();
        setTurnError(streamError);
        onNotice(streamError);
        return false;
      }

      if (!receivedDone && !controller.signal.aborted) {
        const refreshed = await getSocraticSession(sessionId);
        setActiveSession(refreshed);
        setRequestedHintLevel(resolveInitialHintLevel(initialPrefs.defaultHintMode, refreshed.currentHintLevel));
      }
      return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (!receivedDone) rollbackOptimisticTurn();
        return false;
      }

      if (isNonRetryableClientError(err)) {
        rollbackOptimisticTurn();
        const msg = err instanceof Error ? err.message : 'Không thể gửi bước suy luận.';
        setTurnError(msg);
        onNotice(msg);
        return false;
      }

      // Fallback to synchronous POST /turns only for transient/network SSE failures (never 4xx/401)
      try {
        const res = await submitSocraticTurn(sessionId, { message, language, requestedHintLevel: hintLevel });
        setActiveSession(res.session);
        setRequestedHintLevel(resolveInitialHintLevel(initialPrefs.defaultHintMode, res.session.currentHintLevel));
        const freshKg = await getSocraticKg().catch(() => null);
        if (freshKg) setGraph(freshKg);
        return true;
      } catch (fallbackErr) {
        rollbackOptimisticTurn();
        const msg = fallbackErr instanceof Error ? fallbackErr.message : 'Không thể gửi bước suy luận.';
        setTurnError(msg);
        onNotice(msg);
        return false;
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const selectedConcept = useMemo(() => {
    if (!graph) return null;
    return graph.nodes.find(n => n.id === selectedConceptId) ?? graph.nodes[0] ?? null;
  }, [graph, selectedConceptId]);

  return (
    <section className="flex min-w-0 flex-1 flex-col" aria-labelledby="studio-heading">
      <WorkspaceHeader
        icon="dag"
        title="Pyneath Socratic Studio"
        headingId="studio-heading"
        badge={
          <Badge variant="secondary" className="font-mono text-[10px]">
            0%-Leak SymPy Guardrail
          </Badge>
        }
        guide={{
          summary: 'Không gian học Toán & Suy luận Socratic đa tác tử kết hợp BKT và Knowledge Graph 18 khái niệm.',
          steps: [
            'Chọn bài toán từ ngân hàng KG hoặc bấm "Bài toán tự nhập" để nhập đề tự do.',
            'Dùng thanh công cụ LaTeX và xem trước KaTeX trước khi gửi.',
            'Theo dõi 4 giai đoạn Agent + công thức BKT và rẽ nhánh ôn tập tiên quyết khi cần.',
          ],
        }}
      />

      <div className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-6 sm:py-5">
        {error && (
          <div className="mb-4">
            <ErrorMessage message={error} retry={() => void loadWorkspace()} />
          </div>
        )}

        {/* Mobile Segmented Tab Toggle (< lg) */}
        <div
          className="mb-3 grid grid-cols-2 gap-1 rounded-[2px] border border-border bg-muted/60 p-1 lg:hidden"
          role="tablist"
          aria-label="Chuyển đổi khung Studio trên di động"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'dialogue'}
            onClick={() => setMobileTab('dialogue')}
            className={cn(
              'h-8 cursor-pointer rounded-[2px] text-xs font-semibold transition-colors',
              mobileTab === 'dialogue' ? 'bg-background text-foreground shadow-2xs' : 'text-muted-foreground',
            )}
          >
            Hội thoại Socratic
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'kg'}
            onClick={() => setMobileTab('kg')}
            className={cn(
              'h-8 cursor-pointer rounded-[2px] text-xs font-semibold transition-colors',
              mobileTab === 'kg' ? 'bg-background text-foreground shadow-2xs' : 'text-muted-foreground',
            )}
          >
            Đồ thị KG &amp; BKT
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            <div className="h-[460px] animate-pulse rounded-[2px] border border-border bg-card/60" />
            <div className="h-[460px] animate-pulse rounded-[2px] border border-border bg-card/60" />
          </div>
        ) : (
          <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            {/* Left Pane: Socratic Dialogue & Composer */}
            <div className={cn('min-w-0', mobileTab !== 'dialogue' && 'hidden lg:block')}>
              <DialoguePane
                session={activeSession}
                problems={problems}
                sessions={sessions}
                language={language}
                requestedHintLevel={requestedHintLevel}
                onChangeHintLevel={setRequestedHintLevel}
                turnError={turnError}
                onDismissTurnError={() => setTurnError('')}
                onChangeLanguage={setLanguage}
                onSelectProblem={id => void handleSelectProblem(id)}
                onSelectSession={id => {
                  const found = sessions.find(s => s.id === id);
                  if (found) {
                    applySessionSelection(found);
                    onSelectSession(found.id);
                  } else {
                    onSelectSession(id);
                  }
                }}
                onCreateCustomProblem={handleCreateCustomProblem}
                onSubmitTurn={(msg, lvl) => handleSubmitTurn(msg, lvl)}
                onCancelStream={() => abortRef.current?.abort()}
                onStartDetour={cid => void handleStartDetour(cid)}
                streaming={streaming}
                streamingStages={streamingStages}
                streamingText={streamingText}
                latestDetourConceptId={latestDetourConceptId}
                martenPose={martenPose}
                autoExpandTrace={initialPrefs.autoExpandBktTrace}
                busySessionAction={busyAction}
              />
            </div>

            {/* Right Pane: 4-Tier KG DAG + BKT Math Inspector */}
            <div className={cn('grid min-w-0 grid-cols-1 gap-4', mobileTab !== 'kg' && 'hidden lg:grid')}>
              <KnowledgeGraphDag
                graph={graph}
                selectedConceptId={selectedConcept?.id ?? null}
                onSelectConcept={setSelectedConceptId}
                language={language}
              />
              <BktInspectorDrawer
                concept={selectedConcept}
                graph={graph}
                latestTrace={latestTrace}
                language={language}
                busyPractice={busyAction}
                onSelectConcept={setSelectedConceptId}
                onPracticeConcept={cid => void handlePracticeConcept(cid)}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
