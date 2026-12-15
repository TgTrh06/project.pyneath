import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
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
import { Badge, Button, ErrorMessage } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { MarkdownRenderer } from './MarkdownRenderer';
import { consumeReplanHandoff } from './replanHandoff';

const ORDERED_NODES: Array<{ node: AgentNodeName; label: string }> = [
  { node: 'supervisor', label: '1. Đọc ngữ cảnh hôm nay' },
  { node: 'rag_decomposer', label: '2. Đọc tài liệu & chia nhỏ việc' },
  { node: 'bayesian_calibrator', label: '3. Ước lượng thời lượng sát thực tế' },
  { node: 'cpsat_optimizer', label: '4. Xếp lịch theo giờ tỉnh táo' },
  { node: 'habit_focus_coach', label: '5. Gợi ý nhịp tập trung & nghỉ' },
  { node: 'critic_verifier', label: '6. Kiểm tra không trùng thói quen' },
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
  composerChips,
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
  composerChips?: ReactNode;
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
    <div className="flex flex-1 flex-col min-h-0">
      {/* Center Scrollable Conversation & Plan Diff Canvas */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto grid w-full max-w-3xl gap-4">
          <ErrorMessage message={error} />

          {!activeChangeSet && !streaming && (
            <div className="flex items-start gap-3.5 rounded-lg border border-border bg-muted/20 p-4">
              <MartenMascot size="sm" pose={martenPose} />
              <div className="grid gap-1">
                <h2 className="m-0 text-sm font-semibold text-foreground">Marten · Lập kế hoạch tự động</h2>
                <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                  Mô tả mục tiêu hoặc đính kèm tài liệu bên dưới để Marten chia nhỏ công việc, ước lượng thời lượng sát thực tế và sắp xếp lịch không trùng thói quen.
                </p>
              </div>
            </div>
          )}

          {/* Collapsible Claude-style Thinking Pill for 6 Agent Nodes */}
          {(streaming || activeChangeSet || displayTrace.length > 0) && (
            <details
              open={streaming || traceOpen}
              onToggle={e => setTraceOpen(e.currentTarget.open)}
              className="rounded-lg border border-border bg-muted/20 px-3.5 py-2"
            >
              <summary className="flex min-h-7 cursor-pointer list-none items-center justify-between gap-2 text-xs font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                <span className="inline-flex items-center gap-2">
                  {streaming ? (
                    <AnimatedActionIcon name="loading2" size={14} autoplay />
                  ) : (
                    <StaticIcon name="sparkle" size={13} className="text-primary" />
                  )}
                  <span>
                    {streaming
                      ? `Đang chuẩn bị đề xuất: ${latestEvent ? latestEvent.summary : 'Đọc đầu việc & lịch trống…'}`
                      : 'Chi tiết 6 bước Marten chuẩn bị lịch'}
                  </span>
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  {displayTrace.length}/6 ▾
                </span>
              </summary>

              <ol className="mt-2.5 mb-1 grid gap-1.5 list-none border-t border-border/60 pt-2.5 p-0 sm:grid-cols-2">
                {ORDERED_NODES.map(item => {
                  const ev = traceByNode.get(item.node);
                  const state = ev ? (ev.status === 'retry' ? 'retry' : 'completed') : streaming ? 'active' : 'idle';
                  return (
                    <li
                      key={item.node}
                      data-state={state}
                      className={cn(
                        'grid gap-0.5 rounded-md border px-2.5 py-2 text-xs transition-colors',
                        state === 'completed'
                          ? 'border-primary/30 bg-primary/[0.04]'
                          : state === 'retry'
                            ? 'border-chestnut/40 bg-[var(--diff-remove-bg)]'
                            : state === 'active'
                              ? 'border-primary bg-background'
                              : 'border-border bg-background/70 opacity-75',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 font-medium text-foreground">
                        <span>{item.label}</span>
                        {state === 'active' ? (
                          <AnimatedActionIcon name="loading2" size={13} autoplay />
                        ) : state === 'retry' ? (
                          <AnimatedActionIcon name="alertTriangle" size={13} active />
                        ) : state === 'completed' ? (
                          <StaticIcon name="check" size={13} className="text-primary" />
                        ) : (
                          <span className="text-[11px] font-normal text-muted-foreground">Chờ</span>
                        )}
                      </div>
                      <p className="m-0 text-[11px] leading-snug text-muted-foreground">
                        {ev ? ev.summary : 'Chưa kích hoạt trong lượt này.'}
                      </p>
                      {ev && (
                        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          Vòng {ev.loopIteration} · {ev.durationMs}ms
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </details>
          )}

          {/* Crisp Plan Diff Artifact */}
          {activeChangeSet && (
            <article
              aria-label="Đề xuất lịch mới"
              className="grid gap-3 rounded-lg border border-border border-l-2 border-l-primary bg-card p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2.5">
                <div className="flex items-center gap-2">
                  <MartenMascot size="xs" pose={martenPose} />
                  <h2 className="m-0 text-sm font-semibold text-foreground">Chi tiết đề xuất lịch</h2>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={activeChangeSet.status === 'applied' ? 'success' : 'secondary'} dot>
                    {statusText[activeChangeSet.status]}
                  </Badge>
                  <Badge variant="outline">
                    {activeChangeSet.plan.criticPassed ? 'Không trùng thói quen' : 'Có điều chỉnh'}
                  </Badge>
                  <Badge variant="chestnut">
                    Nhịp {activeChangeSet.plan.pomodoroAdvice.recommendedWorkMinutes}/
                    {activeChangeSet.plan.pomodoroAdvice.recommendedBreakMinutes}p
                  </Badge>
                </div>
              </div>

              <MarkdownRenderer content={activeChangeSet.plan.summaryMarkdown} promoteH3 />

              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border/70 pt-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                  <span>
                    {activeChangeSet.plan.tasksToUpsert.length} đầu việc ·{' '}
                    {activeChangeSet.plan.scheduleBlocksToReplace.length} khối lịch gợi ý
                  </span>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('planner')}
                      className="font-medium text-primary hover:underline cursor-pointer"
                    >
                      Mở Lịch ngày →
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeChangeSet.status === 'pending' && (
                    <Button size="sm" disabled={mutating} onClick={() => void handleApprove(activeChangeSet)}>
                      <StaticIcon name="check" size={14} />
                      <span>{mutating ? 'Đang lưu…' : 'Áp dụng ngay'}</span>
                    </Button>
                  )}
                  {activeChangeSet.status === 'applied' && (
                    <Button variant="secondary" size="sm" disabled={mutating} onClick={() => void handleUndo(activeChangeSet)}>
                      <StaticIcon name="undo" size={14} />
                      <span>{mutating ? 'Đang hoàn tác…' : 'Hoàn tác'}</span>
                    </Button>
                  )}
                </div>
              </div>
            </article>
          )}

          {/* Slim History Strip */}
          {changesets.length > 1 && (
            <div className="grid gap-1.5 pt-1">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Đề xuất gần đây ({changesets.length})
              </span>
              <div className="grid divide-y divide-border/60 rounded-lg border border-border bg-background">
                {changesets.slice(0, 5).map(cs => (
                  <div
                    key={cs.id}
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs',
                      cs.id === activeChangeSet?.id && 'bg-muted/40',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(cs.id);
                        setLiveTrace(cs.trace);
                      }}
                      className="min-w-0 flex-1 truncate text-left font-medium text-foreground hover:text-primary cursor-pointer"
                    >
                      {cs.userPrompt}
                    </button>
                    <div className="flex shrink-0 items-center gap-1.5">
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
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Sticky Claude/Cursor Composer Dock */}
      <div className="shrink-0 border-t border-border bg-background px-4 py-3 sm:px-6">
        <form
          onSubmit={handleRun}
          className="mx-auto w-full max-w-3xl rounded-lg border border-input bg-background p-2 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/15"
        >
          <textarea
            aria-label="Bạn muốn Marten lập kế hoạch gì?"
            rows={2}
            maxLength={4000}
            value={prompt}
            disabled={streaming}
            onChange={e => setPrompt(e.target.value)}
            placeholder="Mô tả mục tiêu hoặc công việc cần tách bước và tối ưu lịch..."
            className="w-full resize-none border-0 bg-transparent px-2 py-1 text-[13px] leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-50"
          />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {composerChips ?? (
                <span className="px-1 font-mono text-[11px] text-muted-foreground tabular-nums">
                  {horizonStart.slice(0, 10)} → {horizonEnd.slice(0, 10)}
                </span>
              )}
            </div>
            <Button type="submit" size="sm" disabled={streaming || !prompt.trim()}>
              <AnimatedActionIcon name="activity" size={14} autoplay={streaming} />
              <span>{streaming ? 'Đang lập kế hoạch…' : 'Tạo đề xuất lịch'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
