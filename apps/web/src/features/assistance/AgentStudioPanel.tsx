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
  pending: 'Chờ duyệt',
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
        setChangesets(res.changesets);
        if (res.changesets[0]) {
          setSelectedId(res.changesets[0].id);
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
      onNotice('Multi-Agent đã hoàn tất kiểm chứng và tạo gói Plan Diff chờ duyệt.');
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Chưa thể chạy Multi-Agent lúc này.');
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
      onNotice('Đã duyệt Plan Diff và ghi Task DAG + lịch CP-SAT vào cơ sở dữ liệu.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể duyệt ChangeSet.');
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
      onNotice('Đã hoàn tác ChangeSet về trạng thái trước khi duyệt.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể hoàn tác ChangeSet.');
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
    <div style={{ display: 'grid', gap: '16px' }}>
      <div className="assistant-chat-header">
        <div className="assistant-chat-brand">
          <MartenMascot size="sm" pose={martenPose} />
          <div>
            <strong>LangGraph Supervisor · Execution Trace &amp; Plan Diff</strong>
            <div role="status" aria-atomic="true" className="field-hint" style={{ margin: 0 }}>
              {streaming
                ? `Đang chạy: ${latestEvent ? `${latestEvent.node} — ${latestEvent.summary}` : 'Khởi tạo đồ thị trạng thái…'}`
                : activeChangeSet
                  ? `ChangeSet gần nhất: ${statusText[activeChangeSet.status]} (${displayTrace.length} bước thực thi)`
                  : 'Nhập mục tiêu để Marten phân rã RAG + Task DAG + CP-SAT'}
            </div>
          </div>
        </div>
        {onNavigate && (
          <button type="button" className="secondary" onClick={() => onNavigate('planner')}>
            Xem trên Lịch Time-block
          </button>
        )}
      </div>

      <ErrorMessage message={error} />

      <form onSubmit={handleRun} style={{ display: 'grid', gap: '10px' }}>
        <textarea
          aria-label="Mục tiêu hoặc yêu cầu lập kế hoạch cho Multi-Agent"
          rows={3}
          maxLength={4000}
          value={prompt}
          disabled={streaming}
          onChange={e => setPrompt(e.target.value)}
          placeholder="Ví dụ: Hãy đọc tài liệu dự án, tách thành các bước phụ thuộc và xếp lịch né giờ habit buổi sáng giúp mình..."
        />
        <div className="assistant-composer-bar">
          <span className="field-hint">
            Horizon: {horizonStart.slice(0, 10)} → {horizonEnd.slice(0, 10)} · Tự sửa tối đa 3 vòng
          </span>
          <button type="submit" className="primary" disabled={streaming || !prompt.trim()}>
            <AnimatedActionIcon name="activity" size={18} autoplay={streaming} />
            <span>{streaming ? 'Đang chạy Trace SSE…' : 'Chạy Multi-Agent (SSE)'}</span>
          </button>
        </div>
      </form>

      <div>
        <h3 style={{ margin: '0 0 8px', fontSize: '.92rem' }}>Sơ đồ Execution Trace (6 nút LangGraph)</h3>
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
      </div>

      {activeChangeSet && (
        <article className="changeset-card" aria-label="Gói thay đổi đã kiểm chứng">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <span className="chat-citation-pill">
                Trạng thái: <strong>{statusText[activeChangeSet.status]}</strong>
              </span>
              <span className="chat-citation-pill">
                Critic: {activeChangeSet.plan.criticPassed ? 'Hợp lệ 100%' : 'Cần chú ý'} (đã sửa {activeChangeSet.plan.criticViolationsFixed})
              </span>
              <span className="chat-citation-pill">
                Pomodoro {activeChangeSet.plan.pomodoroAdvice.recommendedWorkMinutes}/{activeChangeSet.plan.pomodoroAdvice.recommendedBreakMinutes}p
              </span>
            </div>
          </div>

          <MarkdownRenderer content={activeChangeSet.plan.summaryMarkdown} />

          <div className="changeset-action-bar">
            <span className="field-hint">
              {activeChangeSet.plan.tasksToUpsert.length} nút DAG · {activeChangeSet.plan.scheduleBlocksToReplace.length} khối lịch CP-SAT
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
                  <span>{mutating ? 'Đang ghi DB…' : 'Approve 1 chạm'}</span>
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
                  <span>{mutating ? 'Đang hoàn tác…' : 'Undo 1 chạm'}</span>
                </button>
              )}
            </div>
          </div>
        </article>
      )}

      {changesets.length > 0 && (
        <div>
          <h3 style={{ margin: '0 0 8px', fontSize: '.92rem' }}>Lịch sử ChangeSet ({changesets.length})</h3>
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
                  <span>{cs.userPrompt.slice(0, 64)}</span>
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="chat-citation-pill">{statusText[cs.status]}</span>
                  {cs.status === 'pending' && (
                    <button type="button" className="secondary" disabled={mutating} onClick={() => void handleApprove(cs)}>
                      Approve
                    </button>
                  )}
                  {cs.status === 'applied' && (
                    <button type="button" className="secondary" disabled={mutating} onClick={() => void handleUndo(cs)}>
                      Undo
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
