import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  AgentChangeSet,
  AgentNodeName,
  AgentTraceEvent,
  RequestAgentPlan,
} from '@pyneath/contracts';
import {
  approveAgentChangeSet,
  listAgentChangeSets,
  streamAgentPlan,
  undoAgentChangeSet,
} from '../../shared/api/clients/agent';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { ErrorMessage } from '../../shared/components/ui';
import { MarkdownRenderer } from './MarkdownRenderer';
import { consumeReplanHandoff } from './replanHandoff';

const ORDERED_NODES: Array<{ node: AgentNodeName; label: string }> = [
  { node: 'supervisor', label: '1. Supervisor Marten' },
  { node: 'rag_decomposer', label: '2. RAG & DAG Decomposer' },
  { node: 'bayesian_calibrator', label: '3. Bayesian Calibrator' },
  { node: 'cpsat_optimizer', label: '4. CP-SAT Optimizer' },
  { node: 'habit_focus_coach', label: '5. Habit & Focus Coach' },
  { node: 'critic_verifier', label: '6. Critic Verifier' },
];

const statusText: Record<AgentChangeSet['status'], string> = {
  pending: 'Chờ áp dụng',
  applied: 'Đã áp dụng',
  undone: 'Đã hoàn tác',
};

export function AgentStudioPanel({
  projectId,
  horizonStart,
  horizonEnd,
  onNavigate,
  onNotice,
  initialChangeSets,
  streamFn = streamAgentPlan,
  approveFn = approveAgentChangeSet,
  undoFn = undoAgentChangeSet,
  listFn = listAgentChangeSets,
}: {
  projectId: string | null;
  horizonStart: string;
  horizonEnd: string;
  onNavigate?: (view: string) => void;
  onNotice: (text: string) => void;
  initialChangeSets?: AgentChangeSet[];
  streamFn?: typeof streamAgentPlan;
  approveFn?: typeof approveAgentChangeSet;
  undoFn?: typeof undoAgentChangeSet;
  listFn?: typeof listAgentChangeSets;
}) {
  const [prompt, setPrompt] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [traceOpen, setTraceOpen] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState('');
  const [liveTrace, setLiveTrace] = useState<AgentTraceEvent[]>([]);
  const [changesets, setChangesets] = useState<AgentChangeSet[]>(initialChangeSets ?? []);
  const [selectedId, setSelectedId] = useState<string | null>(initialChangeSets?.[0]?.id ?? null);
  const abortRef = useRef<AbortController | null>(null);
  const handoffAppliedRef = useRef(false);

  useEffect(() => {
    if (initialChangeSets !== undefined) return;
    let active = true;
    void listFn()
      .then(res => {
        if (!active) return;
        const rows = Array.isArray(res.changesets) ? res.changesets : [];
        setChangesets(rows);
        if (rows[0]) {
          setSelectedId(rows[0].id);
        }
      })
      .catch(() => {
        // Empty initial list is non-fatal if service is warming up
      });
    return () => {
      active = false;
    };
  }, [initialChangeSets, listFn]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const activeChangeSet = useMemo(
    () => changesets.find(c => c.id === selectedId) ?? changesets[0] ?? null,
    [changesets, selectedId],
  );

  const displayTrace = liveTrace.length > 0 ? liveTrace : activeChangeSet?.trace ?? [];
  const latestEvent = displayTrace[displayTrace.length - 1] ?? null;

  const traceByNode = useMemo(() => {
    const map = new Map<AgentNodeName, AgentTraceEvent>();
    for (const ev of displayTrace) {
      map.set(ev.node, ev);
    }
    return map;
  }, [displayTrace]);

  const runPlan = async (promptText: string, overrideProjectId?: string | null) => {
    if (!promptText.trim() || streaming) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreaming(true);
    setError('');
    setLiveTrace([]);

    const payload: RequestAgentPlan = {
      projectId: overrideProjectId !== undefined ? overrideProjectId : projectId,
      userPrompt: promptText.trim(),
      horizonStart,
      horizonEnd,
    };

    try {
      const created = await streamFn(payload, {
        signal: controller.signal,
        onTrace: ev => {
          setLiveTrace(prev => [...prev, ev]);
        },
      });
      setChangesets(prev => [created, ...prev.filter(c => c.id !== created.id)]);
      setSelectedId(created.id);
      setPrompt('');
      onNotice('Marten đã tạo đề xuất lịch mới. Bạn có thể xem trước và áp dụng ngay.');
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Chưa thể lập kế hoạch lúc này.');
      }
    } finally {
      setStreaming(false);
    }
  };

  useEffect(() => {
    if (handoffAppliedRef.current) return;
    handoffAppliedRef.current = true;
    const handoff = consumeReplanHandoff();
    if (!handoff) return;
    setPrompt(handoff.prompt);
    if (handoff.autoRun) {
      void runPlan(handoff.prompt, handoff.projectId ?? projectId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleRun(event: FormEvent) {
    event.preventDefault();
    await runPlan(prompt);
  }

  async function handleApprove(cs: AgentChangeSet) {
    setMutating(true);
    setError('');
    try {
      const { changeset } = await approveFn(cs.id);
      setChangesets(prev => prev.map(item => (item.id === changeset.id ? changeset : item)));
      setSelectedId(changeset.id);
      onNotice('Đã áp dụng đề xuất vào Sổ dự án và Lịch ngày.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể áp dụng đề xuất.');
    } finally {
      setMutating(false);
    }
  }

  async function handleUndo(cs: AgentChangeSet) {
    setMutating(true);
    setError('');
    try {
      const { changeset } = await undoFn(cs.id);
      setChangesets(prev => prev.map(item => (item.id === changeset.id ? changeset : item)));
      setSelectedId(changeset.id);
      onNotice('Đã hoàn tác về lịch trước đó.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể hoàn tác.');
    } finally {
      setMutating(false);
    }
  }

  const martenPose = streaming
    ? 'thinking'
    : activeChangeSet?.plan.criticPassed
      ? 'happy'
      : 'idle';

  return (
    <div className="desk-spread">
      <div className="desk-page-left">
        <div className="assistant-chat-header">
          <div className="assistant-chat-brand">
            <MartenMascot size="sm" pose={martenPose} />
            <div>
              <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Marten · Lập kế hoạch tự động</h2>
              <div role="status" aria-atomic="true" className="field-hint" style={{ margin: 0 }}>
                {streaming
                  ? `Đang xử lý: ${latestEvent ? latestEvent.summary : 'Đang phân tích công việc và khung giờ trống…'}`
                  : activeChangeSet
                    ? `Đề xuất gần nhất: ${statusText[activeChangeSet.status]}`
                    : 'Mô tả việc cần làm để Marten chia nhỏ đầu việc và gợi ý lịch hợp lý.'}
              </div>
            </div>
          </div>
          {onNavigate && (
            <button type="button" className="secondary" onClick={() => onNavigate('planner')}>
              Xem Lịch ngày
            </button>
          )}
        </div>

        <ErrorMessage message={error} />

        <form onSubmit={handleRun} style={{ display: 'grid', gap: '10px' }}>
          <textarea
            aria-label="Bạn muốn Marten lập kế hoạch gì?"
            rows={3}
            maxLength={4000}
            value={prompt}
            disabled={streaming}
            onChange={e => setPrompt(e.target.value)}
            placeholder="Ví dụ: Hãy đọc tài liệu dự án, chia nhỏ việc cần làm và xếp lịch giữ nguyên thói quen sáng giúp mình..."
          />
          <div className="assistant-composer-bar">
            <span className="field-hint">
              Khung lịch: {horizonStart.slice(0, 10)} → {horizonEnd.slice(0, 10)}
            </span>
            <button type="submit" className="primary" disabled={streaming || !prompt.trim()}>
              <AnimatedActionIcon name="activity" size={18} autoplay={streaming} />
              <span>{streaming ? 'Đang lập kế hoạch…' : 'Tạo đề xuất lịch'}</span>
            </button>
          </div>
        </form>

        {activeChangeSet && (
          <article className="changeset-card" aria-label="Đề xuất lịch mới">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '.96rem' }}>Chi tiết đề xuất lịch</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <span className="chat-citation-pill">
                  Trạng thái: <strong>{statusText[activeChangeSet.status]}</strong>
                </span>
                <span className="chat-citation-pill">
                  Kiểm tra xung đột: {activeChangeSet.plan.criticPassed ? 'Không trùng thói quen' : 'Có điều chỉnh'}
                </span>
                <span className="chat-citation-pill">
                  Gợi ý nhịp tập trung {activeChangeSet.plan.pomodoroAdvice.recommendedWorkMinutes}/{activeChangeSet.plan.pomodoroAdvice.recommendedBreakMinutes}p
                </span>
              </div>
            </div>

            <MarkdownRenderer content={activeChangeSet.plan.summaryMarkdown} />

            <div className="changeset-action-bar">
              <span className="field-hint">
                {activeChangeSet.plan.tasksToUpsert.length} đầu việc · {activeChangeSet.plan.scheduleBlocksToReplace.length} khối lịch gợi ý
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {activeChangeSet.status === 'pending' && (
                  <button
                    type="button"
                    className="primary"
                    disabled={mutating}
                    onClick={() => void handleApprove(activeChangeSet)}
                  >
                    <StaticIcon name="check" size={16} />
                    <span>{mutating ? 'Đang lưu…' : 'Áp dụng ngay'}</span>
                  </button>
                )}
                {activeChangeSet.status === 'applied' && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={mutating}
                    onClick={() => void handleUndo(activeChangeSet)}
                  >
                    <StaticIcon name="undo" size={16} />
                    <span>{mutating ? 'Đang hoàn tác…' : 'Hoàn tác'}</span>
                  </button>
                )}
              </div>
            </div>
          </article>
        )}
      </div>

      <aside className="desk-page-right" aria-label="Tiến trình và lịch sử đề xuất">
        <details
          className="trace-details"
          open={streaming || traceOpen}
          onToggle={e => setTraceOpen(e.currentTarget.open)}
        >
          <summary>Chi tiết xử lý AI (6 bước · LangGraph, Empirical Bayes, OR-Tools CP-SAT)</summary>
          <ol className="trace-stepper">
            {ORDERED_NODES.map(item => {
              const ev = traceByNode.get(item.node);
              const state = ev
                ? ev.status === 'retry'
                  ? 'retry'
                  : 'completed'
                : streaming
                  ? 'active'
                  : 'idle';
              return (
                <li key={item.node} className="trace-node-card" data-state={state}>
                  <div className="trace-node-head">
                    <span>{item.label}</span>
                    {state === 'active' ? (
                      <AnimatedActionIcon name="loading2" size={16} autoplay />
                    ) : state === 'retry' ? (
                      <AnimatedActionIcon name="alertTriangle" size={16} active />
                    ) : state === 'completed' ? (
                      <StaticIcon name="check" size={16} />
                    ) : (
                      <span className="field-hint">Chờ</span>
                    )}
                  </div>
                  <p className="trace-node-summary">
                    {ev ? ev.summary : 'Chưa kích hoạt trong lượt này.'}
                  </p>
                  {ev && (
                    <span className="field-hint" style={{ fontSize: '.7rem' }}>
                      Vòng {ev.loopIteration} · {ev.durationMs}ms
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </details>

        <div>
          <h2 style={{ margin: '0 0 8px', fontSize: '.94rem' }}>Đề xuất gần đây ({changesets.length})</h2>
          {changesets.length === 0 ? (
            <p className="field-hint" style={{ margin: 0 }}>
              Chưa có đề xuất nào. Hãy nhập mục tiêu bên trái để Marten phân tích tài liệu và sắp xếp lịch giúp bạn.
            </p>
          ) : (
            <ul className="changeset-history-list">
              {changesets.slice(0, 6).map(cs => (
                <li key={cs.id} className="changeset-history-item">
                  <button
                    type="button"
                    className="text-action"
                    onClick={() => {
                      setSelectedId(cs.id);
                      setLiveTrace(cs.trace);
                    }}
                  >
                    <span>{cs.userPrompt.slice(0, 56)}</span>
                  </button>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="chat-citation-pill">{statusText[cs.status]}</span>
                    {cs.status === 'pending' && (
                      <button type="button" className="secondary" disabled={mutating} onClick={() => void handleApprove(cs)}>
                        Áp dụng
                      </button>
                    )}
                    {cs.status === 'applied' && (
                      <button type="button" className="secondary" disabled={mutating} onClick={() => void handleUndo(cs)}>
                        Hoàn tác
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
