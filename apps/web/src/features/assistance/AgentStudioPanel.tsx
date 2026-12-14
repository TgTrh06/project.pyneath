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
import { Badge, Button, Card, ErrorMessage, Textarea } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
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
        if (rows[0]) setSelectedId(rows[0].id);
      })
      .catch(() => {
        // Empty initial list is non-fatal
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
    for (const ev of displayTrace) map.set(ev.node, ev);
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
        onTrace: ev => setLiveTrace(prev => [...prev, ev]),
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
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)] lg:gap-0">
      <div className="grid min-w-0 gap-4 lg:pr-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-3">
            <MartenMascot size="sm" pose={martenPose} />
            <div>
              <h2 className="m-0 text-base font-bold">Marten · Lập kế hoạch tự động</h2>
              <div role="status" aria-atomic="true" className="text-xs text-muted-foreground">
                {streaming
                  ? `Đang xử lý: ${latestEvent ? latestEvent.summary : 'Đang phân tích công việc và khung giờ trống…'}`
                  : activeChangeSet
                    ? `Đề xuất gần nhất: ${statusText[activeChangeSet.status]}`
                    : 'Mô tả việc cần làm để Marten chia nhỏ đầu việc và gợi ý lịch hợp lý.'}
              </div>
            </div>
          </div>
          {onNavigate && (
            <Button variant="secondary" size="sm" onClick={() => onNavigate('planner')}>
              Xem Lịch ngày
            </Button>
          )}
        </div>

        <ErrorMessage message={error} />

        <form onSubmit={handleRun} className="grid gap-2.5">
          <Textarea
            aria-label="Bạn muốn Marten lập kế hoạch gì?"
            rows={3}
            maxLength={4000}
            value={prompt}
            disabled={streaming}
            onChange={e => setPrompt(e.target.value)}
            placeholder="Ví dụ: Hãy đọc tài liệu dự án, chia nhỏ việc cần làm và xếp lịch giữ nguyên thói quen sáng giúp mình..."
          />
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-xs text-muted-foreground tabular-nums">
              Khung lịch: {horizonStart.slice(0, 10)} → {horizonEnd.slice(0, 10)}
            </span>
            <Button type="submit" disabled={streaming || !prompt.trim()}>
              <AnimatedActionIcon name="activity" size={16} autoplay={streaming} />
              <span>{streaming ? 'Đang lập kế hoạch…' : 'Tạo đề xuất lịch'}</span>
            </Button>
          </div>
        </form>

        {activeChangeSet && (
          <article
            aria-label="Đề xuất lịch mới"
            className="grid gap-3 rounded-2xl border border-border border-l-3 border-l-primary bg-card p-4 shadow-xs sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="m-0 text-base font-bold">Chi tiết đề xuất lịch</h3>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={activeChangeSet.status === 'applied' ? 'success' : 'secondary'}>
                  Trạng thái: {statusText[activeChangeSet.status]}
                </Badge>
                <Badge variant="outline">
                  Kiểm tra xung đột: {activeChangeSet.plan.criticPassed ? 'Không trùng thói quen' : 'Có điều chỉnh'}
                </Badge>
                <Badge variant="chestnut">
                  Gợi ý nhịp tập trung {activeChangeSet.plan.pomodoroAdvice.recommendedWorkMinutes}/
                  {activeChangeSet.plan.pomodoroAdvice.recommendedBreakMinutes}p
                </Badge>
              </div>
            </div>

            <MarkdownRenderer content={activeChangeSet.plan.summaryMarkdown} />

            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border pt-3">
              <span className="text-xs text-muted-foreground tabular-nums">
                {activeChangeSet.plan.tasksToUpsert.length} đầu việc ·{' '}
                {activeChangeSet.plan.scheduleBlocksToReplace.length} khối lịch gợi ý
              </span>
              <div className="flex flex-wrap gap-2">
                {activeChangeSet.status === 'pending' && (
                  <Button disabled={mutating} onClick={() => void handleApprove(activeChangeSet)}>
                    <StaticIcon name="check" size={15} />
                    <span>{mutating ? 'Đang lưu…' : 'Áp dụng ngay'}</span>
                  </Button>
                )}
                {activeChangeSet.status === 'applied' && (
                  <Button variant="secondary" disabled={mutating} onClick={() => void handleUndo(activeChangeSet)}>
                    <StaticIcon name="undo" size={15} />
                    <span>{mutating ? 'Đang hoàn tác…' : 'Hoàn tác'}</span>
                  </Button>
                )}
              </div>
            </div>
          </article>
        )}
      </div>

      <aside
        className="grid min-w-0 gap-4 border-t border-border pt-5 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0"
        aria-label="Tiến trình và lịch sử đề xuất"
      >
        <details
          open={streaming || traceOpen}
          onToggle={e => setTraceOpen(e.currentTarget.open)}
          className="rounded-2xl border border-border bg-card px-4 py-3 shadow-xs"
        >
          <summary className="flex min-h-9 cursor-pointer items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground">
            Chi tiết xử lý AI (6 bước · LangGraph, Empirical Bayes, OR-Tools CP-SAT)
          </summary>
          <ol className="mt-3 mb-0 grid gap-2 list-none p-0 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {ORDERED_NODES.map(item => {
              const ev = traceByNode.get(item.node);
              const state = ev ? (ev.status === 'retry' ? 'retry' : 'completed') : streaming ? 'active' : 'idle';
              return (
                <li
                  key={item.node}
                  data-state={state}
                  className={cn(
                    'grid gap-1 rounded-xl border p-3 text-xs transition-colors',
                    state === 'completed'
                      ? 'border-primary/45 bg-secondary'
                      : state === 'retry'
                        ? 'border-chestnut bg-[var(--diff-remove-bg)]'
                        : state === 'active'
                          ? 'border-primary ring-2 ring-primary/20 bg-background'
                          : 'border-border bg-background',
                  )}
                >
                  <div className="flex items-center justify-between gap-2 font-bold">
                    <span>{item.label}</span>
                    {state === 'active' ? (
                      <AnimatedActionIcon name="loading2" size={15} autoplay />
                    ) : state === 'retry' ? (
                      <AnimatedActionIcon name="alertTriangle" size={15} active />
                    ) : state === 'completed' ? (
                      <StaticIcon name="check" size={15} className="text-primary" />
                    ) : (
                      <span className="font-normal text-muted-foreground">Chờ</span>
                    )}
                  </div>
                  <p className="m-0 text-[11px] leading-snug text-muted-foreground">
                    {ev ? ev.summary : 'Chưa kích hoạt trong lượt này.'}
                  </p>
                  {ev && (
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      Vòng {ev.loopIteration} · {ev.durationMs}ms
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </details>

        <Card className="grid gap-2.5 p-4">
          <h2 className="m-0 text-sm font-bold">Đề xuất gần đây ({changesets.length})</h2>
          {changesets.length === 0 ? (
            <p className="m-0 text-xs text-muted-foreground">
              Chưa có đề xuất nào. Hãy nhập mục tiêu bên trái để Marten phân tích tài liệu và sắp xếp lịch giúp bạn.
            </p>
          ) : (
            <ul className="m-0 grid gap-2 list-none p-0">
              {changesets.slice(0, 6).map(cs => (
                <li
                  key={cs.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2 text-xs"
                >
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto min-w-0 justify-start p-0 text-left font-medium text-foreground"
                    onClick={() => {
                      setSelectedId(cs.id);
                      setLiveTrace(cs.trace);
                    }}
                  >
                    <span className="truncate">{cs.userPrompt.slice(0, 56)}</span>
                  </Button>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline">{statusText[cs.status]}</Badge>
                    {cs.status === 'pending' && (
                      <Button variant="secondary" size="sm" disabled={mutating} onClick={() => void handleApprove(cs)}>
                        Áp dụng
                      </Button>
                    )}
                    {cs.status === 'applied' && (
                      <Button variant="secondary" size="sm" disabled={mutating} onClick={() => void handleUndo(cs)}>
                        Hoàn tác
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </aside>
    </div>
  );
}
