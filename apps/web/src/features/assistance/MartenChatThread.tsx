import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import { BookOpen, CalendarClock, Check, Copy, FileText, Paperclip, RotateCcw, SendHorizontal, Sparkles, Square } from 'lucide-react';
import type {
  AgentChangeSet,
  AgentNodeName,
  AgentTraceEvent,
  ChatMessage,
  ChatSuggestedAction,
  Project,
  RagDocument,
  RequestAgentPlan,
} from '@pyneath/contracts';
import {
  approveAgentChangeSet,
  listAgentChangeSets,
  streamAgentPlan,
  undoAgentChangeSet,
} from '../../shared/api/clients/agent';
import { startSolo } from '../../shared/api/clients/focus';
import { createHabit } from '../../shared/api/clients/habits';
import { createPlannerItem } from '../../shared/api/clients/planner';
import { createTask } from '../../shared/api/clients/projects';
import { streamChatMessage, type ChatReplyPayload } from '../../shared/api/clients/rag';
import { newRequestKey } from '../../shared/api/requestKey';
import {
  MartenMeadowCluster,
  PixelCornerTicks,
  PixelGrassCtaAccent,
} from '../../shared/components/botanical/PineGrassAccents';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { AppSelect, Badge, Button, ErrorMessage } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { detectAssistantIntent } from './chatIntent';
import { MarkdownRenderer } from './MarkdownRenderer';
import { consumeReplanHandoff } from './replanHandoff';

const todayKey = () => new Date().toISOString().slice(0, 10);

function addDaysIso(dateStr: string, offset: number): string {
  const base = new Date(`${dateStr}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + offset);
  return base.toISOString().slice(0, 10);
}

function snapFocusDuration(minutes: number): 5 | 10 | 25 | 50 {
  if (minutes <= 7) return 5;
  if (minutes <= 17) return 10;
  if (minutes <= 37) return 25;
  return 50;
}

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

const ACTION_LABEL: Record<ChatSuggestedAction['kind'], string> = {
  create_task: '+ Lưu vào Sổ dự án',
  create_habit: '+ Tạo Thói quen',
  add_to_planner: '+ Thêm vào Lịch ngày',
  start_focus: 'Bắt đầu tập trung',
  open_plan: 'Xếp lịch cùng Marten',
};

const WELCOME_SUGGESTIONS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Hôm nay mình nên ưu tiên gì?',
    prompt: 'Hôm nay mình có những việc và lịch trình nào cần ưu tiên trước?',
  },
  {
    label: 'Họp kéo dài, trễ 45 phút',
    prompt: 'Họp kéo dài trễ 45 phút. Hãy sắp xếp lại lịch các việc còn lại mà không đè lên thói quen.',
  },
  {
    label: 'Viết nháp & brainstorm ý tưởng',
    prompt: 'Giúp mình brainstorm 5 cách chia nhỏ một mục tiêu lớn để dễ bắt tay vào làm hơn.',
  },
  {
    label: 'Giải thích kỹ thuật Pomodoro',
    prompt: 'Giải thích ngắn gọn kỹ thuật Pomodoro là gì và khi nào nên dùng nhịp 25/5 vs 50/10?',
  },
];

const MARTEN_CAPABILITIES: Array<{
  title: string;
  desc: string;
  prompt: string;
  icon: 'chat' | 'doc' | 'plan' | 'habit';
}> = [
  {
    title: 'Trò chuyện & Giải đáp tự do',
    desc: 'Hỏi đáp kiến thức, viết nháp, brainstorm ý tưởng hoặc gỡ vướng bài tập.',
    prompt: 'Giúp mình brainstorm 5 cách chia nhỏ một mục tiêu lớn để dễ bắt tay vào làm hơn.',
    icon: 'chat',
  },
  {
    title: 'Đọc & Tóm tắt tài liệu',
    desc: 'Tóm tắt PDF/DOCX/MD đã tải lên, rút ra các ý chính và việc cần làm.',
    prompt: 'Hãy đọc tài liệu mình vừa tải lên, tóm tắt ý chính và gợi ý các bước bắt tay vào làm báo cáo.',
    icon: 'doc',
  },
  {
    title: 'Chia việc & Xếp lịch ngày',
    desc: 'Biến mục tiêu hoặc biến cố trễ giờ thành lịch trình rõ ràng không đè thói quen.',
    prompt: 'Hãy sắp xếp gọn các đầu việc còn mở hôm nay vào khung giờ tỉnh táo nhất mà vẫn giữ nguyên thói quen cố định.',
    icon: 'plan',
  },
  {
    title: 'Tạo thói quen & Phiên tập trung',
    desc: 'Gợi ý tạo thói quen mới hoặc khởi động nhanh một chặng Pomodoro 25/50 phút.',
    prompt: 'Mình muốn tạo thói quen đọc sách 20 phút mỗi tối lúc 21:30, gợi ý giúp mình.',
    icon: 'habit',
  },
];

export type HorizonPreset = 'today' | 'tomorrow' | '3days';

interface InlinePlanEntry {
  id: string;
  afterMessageCount: number;
  userPrompt: string;
  changeset: AgentChangeSet;
}

export function MartenChatThread({
  compact = false,
  threadId,
  messages,
  onMessagesUpdated,
  projects,
  selectedProjectId,
  onProjectChange,
  documents = [],
  documentCount,
  onOpenDocs,
  onUploadFile,
  onNavigate,
  onSession,
  onNotice,
  streamChatFn = streamChatMessage,
  streamPlanFn = streamAgentPlan,
  approvePlanFn = approveAgentChangeSet,
  undoPlanFn = undoAgentChangeSet,
  listPlansFn = listAgentChangeSets,
}: {
  compact?: boolean;
  threadId?: string;
  messages: ChatMessage[];
  onMessagesUpdated: (payload: ChatReplyPayload) => void;
  projects: Project[];
  selectedProjectId: string;
  onProjectChange: (projectId: string) => void;
  documents?: RagDocument[];
  documentCount: number;
  onOpenDocs?: () => void;
  onUploadFile?: (file: File) => Promise<void>;
  onNavigate?: (view: string) => void;
  onSession?: (id: string) => void;
  onNotice: (text: string) => void;
  streamChatFn?: typeof streamChatMessage;
  streamPlanFn?: typeof streamAgentPlan;
  approvePlanFn?: typeof approveAgentChangeSet;
  undoPlanFn?: typeof undoAgentChangeSet;
  listPlansFn?: typeof listAgentChangeSets;
}) {
  const [input, setInput] = useState('');
  const [planMode, setPlanMode] = useState(false);
  const [horizonPreset, setHorizonPreset] = useState<HorizonPreset>('today');
  const [streamingKind, setStreamingKind] = useState<'chat' | 'plan' | null>(null);
  const [optimisticUserText, setOptimisticUserText] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [liveTrace, setLiveTrace] = useState<AgentTraceEvent[]>([]);
  const [inlinePlans, setInlinePlans] = useState<InlinePlanEntry[]>([]);
  const [traceOpenIds, setTraceOpenIds] = useState<Record<string, boolean>>({});
  const [mutatingPlanId, setMutatingPlanId] = useState<string | null>(null);
  const [doneActionKeys, setDoneActionKeys] = useState<Record<string, true>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [error, setError] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const handoffCheckedRef = useRef(false);
  const prevThreadIdRef = useRef<string | undefined>(threadId);

  const horizon = useMemo(() => {
    const today = todayKey();
    if (horizonPreset === 'tomorrow') {
      const tmr = addDaysIso(today, 1);
      return { start: `${tmr}T08:00:00.000Z`, end: `${tmr}T22:00:00.000Z` };
    }
    if (horizonPreset === '3days') {
      const endDay = addDaysIso(today, 2);
      return { start: `${today}T08:00:00.000Z`, end: `${endDay}T22:00:00.000Z` };
    }
    return { start: `${today}T08:00:00.000Z`, end: `${today}T22:00:00.000Z` };
  }, [horizonPreset]);

  // Reset per-thread transient UI only when switching between loaded threads
  useEffect(() => {
    if (prevThreadIdRef.current !== threadId) {
      prevThreadIdRef.current = threadId;
      setInlinePlans([]);
    }
  }, [threadId]);

  // Load any pending schedule proposal from backend cleanly on mount
  useEffect(() => {
    let active = true;
    void listPlansFn()
      .then(res => {
        if (!active) return;
        const rows = Array.isArray(res.changesets) ? res.changesets : [];
        const pendingOnly = rows.filter(cs => cs.status === 'pending').slice(0, 1);
        if (pendingOnly.length > 0) {
          setInlinePlans(prev =>
            prev.length > 0
              ? prev
              : pendingOnly.map(cs => ({
                  id: cs.id,
                  afterMessageCount: messages.length,
                  userPrompt: cs.userPrompt,
                  changeset: cs,
                })),
          );
        }
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (streamingKind || inlinePlans.length > 0 || messages.length > 0) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, inlinePlans.length, streamingKind, streamingText, liveTrace.length]);

  const runChat = async (promptText: string, overrideProjectId?: string | null) => {
    const cleanPrompt = promptText.trim();
    if (!cleanPrompt) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreamingKind('chat');
    setOptimisticUserText(cleanPrompt);
    setStreamingText('');
    setLiveTrace([]);
    setError('');

    try {
      const result = await streamChatFn(
        {
          threadId: threadId || undefined,
          projectId: (overrideProjectId !== undefined ? overrideProjectId : selectedProjectId) || null,
          message: cleanPrompt,
        },
        {
          signal: controller.signal,
          onDelta: delta => setStreamingText(prev => prev + delta),
        },
      );
      setInput('');
      setOptimisticUserText('');
      setStreamingText('');
      onMessagesUpdated(result);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Marten chưa thể trả lời lúc này.');
        setOptimisticUserText('');
        setStreamingText('');
      }
    } finally {
      setStreamingKind(null);
    }
  };

  const runPlan = async (promptText: string, overrideProjectId?: string | null) => {
    const cleanPrompt = promptText.trim();
    if (!cleanPrompt || streamingKind) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreamingKind('plan');
    setOptimisticUserText(cleanPrompt);
    setStreamingText('');
    setLiveTrace([]);
    setError('');

    const payload: RequestAgentPlan = {
      projectId: overrideProjectId !== undefined ? overrideProjectId : selectedProjectId || null,
      userPrompt: cleanPrompt,
      horizonStart: horizon.start,
      horizonEnd: horizon.end,
    };

    try {
      const created = await streamPlanFn(payload, {
        signal: controller.signal,
        onTrace: ev => setLiveTrace(prev => [...prev, ev]),
      });
      setInlinePlans(prev => [
        ...prev.filter(p => p.id !== created.id),
        {
          id: created.id,
          afterMessageCount: messages.length,
          userPrompt: cleanPrompt,
          changeset: created,
        },
      ]);
      setInput('');
      setOptimisticUserText('');
      setLiveTrace([]);
      setStreamingKind(null);
      onNotice('Marten đã chuẩn bị xong đề xuất lịch mới ngay trong cuộc trò chuyện.');
    } catch {
      if (!controller.signal.aborted) {
        setStreamingKind(null);
        setLiveTrace([]);
        onNotice('Bộ xếp lịch tự động đang khởi động, Marten chuyển sang gợi ý trực tiếp qua trò chuyện.');
        await runChat(cleanPrompt, overrideProjectId);
      }
    }
  };

  useEffect(() => {
    if (handoffCheckedRef.current) return;
    handoffCheckedRef.current = true;
    const handoff = consumeReplanHandoff();
    if (!handoff) return;
    if (handoff.projectId) {
      onProjectChange(handoff.projectId);
    }
    setPlanMode(true);
    setInput(handoff.prompt);
    if (handoff.autoRun) {
      void runPlan(handoff.prompt, handoff.projectId ?? (selectedProjectId || null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitMessage = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || streamingKind) return;
    const intent = detectAssistantIntent(text, planMode);
    if (intent === 'plan') {
      await runPlan(text);
    } else {
      await runChat(text);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitMessage();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) {
      e.preventDefault();
      void submitMessage();
    }
  };

  const handleDirectFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !onUploadFile) return;
    setUploadingFile(true);
    setError('');
    try {
      await onUploadFile(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đọc tệp đính kèm.');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(curr => (curr === id ? null : curr)), 1800);
    } catch {
      onNotice('Trình duyệt chưa cấp quyền sao chép.');
    }
  };

  const handleApprovePlan = async (cs: AgentChangeSet) => {
    setMutatingPlanId(cs.id);
    setError('');
    try {
      const { changeset } = await approvePlanFn(cs.id);
      setInlinePlans(prev => prev.map(p => (p.id === changeset.id ? { ...p, changeset } : p)));
      onNotice('Đã áp dụng đề xuất vào Sổ dự án và Lịch ngày.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể áp dụng đề xuất.');
    } finally {
      setMutatingPlanId(null);
    }
  };

  const handleUndoPlan = async (cs: AgentChangeSet) => {
    setMutatingPlanId(cs.id);
    setError('');
    try {
      const { changeset } = await undoPlanFn(cs.id);
      setInlinePlans(prev => prev.map(p => (p.id === changeset.id ? { ...p, changeset } : p)));
      onNotice('Đã hoàn tác về lịch trước đó.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể hoàn tác.');
    } finally {
      setMutatingPlanId(null);
    }
  };

  const handleSuggestedAction = async (actionKey: string, action: ChatSuggestedAction) => {
    if (doneActionKeys[actionKey]) return;
    setError('');
    try {
      if (action.kind === 'open_plan') {
        setDoneActionKeys(prev => ({ ...prev, [actionKey]: true }));
        await runPlan(action.prompt ?? action.title, action.projectId ?? undefined);
        return;
      }
      if (action.kind === 'add_to_planner') {
        await createPlannerItem({
          title: action.title,
          scheduledDate: todayKey(),
          durationMinutes: action.durationMinutes ?? 25,
          priority: 'medium',
        });
        setDoneActionKeys(prev => ({ ...prev, [actionKey]: true }));
        onNotice(`Đã thêm "${action.title}" vào Lịch ngày.`);
        return;
      }
      if (action.kind === 'create_task') {
        const targetProjectId = action.projectId ?? (selectedProjectId || projects[0]?.id || '');
        if (!targetProjectId) {
          onNotice('Hãy tạo hoặc chọn 1 sổ dự án trước khi lưu đầu việc.');
          onNavigate?.('projects');
          return;
        }
        await createTask({
          projectId: targetProjectId,
          title: action.title,
          category: 'deep_work',
          cognitiveLoad: 2,
          estimatedMinutes: action.durationMinutes ?? 25,
          priority: 'medium',
          dependsOnTaskIds: [],
        });
        setDoneActionKeys(prev => ({ ...prev, [actionKey]: true }));
        onNotice(`Đã lưu đầu việc "${action.title}" vào Sổ dự án.`);
        return;
      }
      if (action.kind === 'create_habit') {
        await createHabit(
          {
            title: action.title,
            frequency: 'daily',
            targetPerWeek: 7,
            reminderTime: action.reminderTime ?? '07:30',
          },
          todayKey(),
        );
        setDoneActionKeys(prev => ({ ...prev, [actionKey]: true }));
        onNotice(`Đã tạo thói quen "${action.title}".`);
        return;
      }
      if (action.kind === 'start_focus') {
        const { session } = await startSolo(
          { intention: action.title.slice(0, 280), durationMinutes: snapFocusDuration(action.durationMinutes ?? 25) },
          newRequestKey(),
        );
        setDoneActionKeys(prev => ({ ...prev, [actionKey]: true }));
        onNotice(`Đã mở phiên tập trung "${action.title}".`);
        onSession?.(session.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa thể thực hiện hành động.');
    }
  };

  const renderPlanCard = (cs: AgentChangeSet, trace: AgentTraceEvent[], isPendingStream = false) => {
    const traceByNode = new Map<AgentNodeName, AgentTraceEvent>();
    for (const ev of trace) traceByNode.set(ev.node, ev);
    const latestEvent = trace[trace.length - 1] ?? null;
    const pose = isPendingStream ? 'thinking' : cs.plan.criticPassed ? 'happy' : 'idle';

    return (
      <div className="grid gap-3">
        {!isPendingStream && (
          <p className="m-0 text-[13px] leading-relaxed text-foreground">
            Mình đã phân tích quỹ giờ và xếp gọn{' '}
            <strong>{cs.plan.scheduleBlocksToReplace.length} khung giờ</strong> mà vẫn bảo vệ trọn vẹn thói quen cho bạn:
          </p>
        )}

        {(isPendingStream || trace.length > 0) && (
          <details
            open={isPendingStream || Boolean(traceOpenIds[cs.id])}
            onToggle={e => {
              const isOpen = e.currentTarget.open;
              setTraceOpenIds(prev => ({ ...prev, [cs.id]: isOpen }));
            }}
            className="rounded-[2px] border border-border bg-muted/20 px-3.5 py-2"
          >
            <summary className="flex min-h-7 cursor-pointer list-none items-center justify-between gap-2 text-xs font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-2">
                {isPendingStream ? (
                  <AnimatedActionIcon name="loading2" size={14} autoplay />
                ) : (
                  <StaticIcon name="sparkle" size={13} className="text-primary" />
                )}
                <span>
                  {isPendingStream
                    ? `Đang chuẩn bị đề xuất: ${latestEvent ? latestEvent.summary : 'Đọc đầu việc & lịch trống…'}`
                    : 'Chi tiết 6 bước Marten chuẩn bị lịch'}
                </span>
              </span>
              <span className="font-mono text-[11px] tabular-nums">{trace.length}/6 ▾</span>
            </summary>

            <ol className="mt-2.5 mb-1 grid gap-1.5 list-none border-t border-border/60 pt-2.5 p-0 sm:grid-cols-2">
              {ORDERED_NODES.map(item => {
                const ev = traceByNode.get(item.node);
                const state = ev ? (ev.status === 'retry' ? 'retry' : 'completed') : isPendingStream ? 'active' : 'idle';
                return (
                  <li
                    key={item.node}
                    data-state={state}
                    className={cn(
                      'grid gap-0.5 rounded-[2px] border px-2.5 py-2 text-xs transition-colors',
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
                  </li>
                );
              })}
            </ol>
          </details>
        )}

        {!isPendingStream && (
          <article
            aria-label="Đề xuất lịch mới"
            className="relative grid gap-4 rounded-[2px] border border-border border-l-2 border-l-primary bg-card p-4"
          >
            <PixelCornerTicks />
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2.5">
              <div className="flex items-center gap-2">
                <MartenMascot size="xs" pose={pose} />
                <h2 className="m-0 text-sm font-semibold text-foreground">Chi tiết đề xuất lịch</h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={cs.status === 'applied' ? 'success' : 'secondary'} dot>
                  {statusText[cs.status]}
                </Badge>
                <Badge variant="outline">
                  {cs.plan.criticPassed ? 'Không trùng thói quen' : 'Có điều chỉnh'}
                </Badge>
                <Badge variant="chestnut">
                  Nhịp {cs.plan.pomodoroAdvice.recommendedWorkMinutes}/
                  {cs.plan.pomodoroAdvice.recommendedBreakMinutes}p
                </Badge>
              </div>
            </div>

            <section className="grid gap-2">
              <span className="font-mono text-[11px] font-semibold tracking-wider text-primary uppercase">
                01 · Chẩn đoán &amp; Tóm tắt
              </span>
              <MarkdownRenderer content={cs.plan.summaryMarkdown} promoteH3 />
            </section>

            <section className="grid gap-2 border-t border-border/60 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold tracking-wider text-primary uppercase">
                  02 · Phương án lịch đề xuất
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {cs.plan.tasksToUpsert.length} đầu việc · {cs.plan.scheduleBlocksToReplace.length} khung giờ gợi ý
                </span>
              </div>

              {cs.plan.scheduleBlocksToReplace.length > 0 && (
                <ul className="m-0 grid list-none gap-1.5 p-0">
                  {cs.plan.scheduleBlocksToReplace.map((blk, idx) => (
                    <li
                      key={`${blk.taskTempId}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-border/75 bg-muted/25 px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="shrink-0 font-mono text-[11px] font-medium text-primary tabular-nums">
                          {blk.startAt.slice(11, 16)}–{blk.endAt.slice(11, 16)}
                        </span>
                        <span className="truncate font-medium text-foreground">{blk.title}</span>
                      </div>
                      <span className="text-[11px] text-muted-foreground">{blk.rationale}</span>
                    </li>
                  ))}
                </ul>
              )}

              {cs.plan.tasksToUpsert.some(t => t.calibratedMinutes !== t.estimatedMinutes) && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {cs.plan.tasksToUpsert
                    .filter(t => t.calibratedMinutes !== t.estimatedMinutes)
                    .slice(0, 4)
                    .map(t => (
                      <span
                        key={t.tempId}
                        className="inline-flex items-center gap-1 rounded-[2px] border border-border/70 bg-background px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums"
                      >
                        <span className="max-w-[160px] truncate text-foreground">{t.title}:</span>
                        <span>
                          {t.estimatedMinutes}p → <strong className="text-primary">{t.calibratedMinutes}p</strong> (theo tốc độ thật)
                        </span>
                      </span>
                    ))}
                </div>
              )}
            </section>

            <section className="grid gap-2 border-t border-border/70 pt-3">
              <span className="font-mono text-[11px] font-semibold tracking-wider text-primary uppercase">
                03 · Duyệt 1 chạm &amp; Hoàn tác
              </span>
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>Lịch thật chỉ thay đổi khi bạn bấm Áp dụng và luôn hoàn tác được 1 chạm.</span>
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
                  {cs.status === 'pending' && (
                    <Button size="sm" disabled={mutatingPlanId === cs.id} onClick={() => void handleApprovePlan(cs)}>
                      <StaticIcon name="check" size={14} />
                      <span>{mutatingPlanId === cs.id ? 'Đang lưu…' : 'Áp dụng ngay'}</span>
                    </Button>
                  )}
                  {cs.status === 'applied' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={mutatingPlanId === cs.id}
                      onClick={() => void handleUndoPlan(cs)}
                    >
                      <StaticIcon name="undo" size={14} />
                      <span>{mutatingPlanId === cs.id ? 'Đang hoàn tác…' : 'Hoàn tác'}</span>
                    </Button>
                  )}
                </div>
              </div>
            </section>
          </article>
        )}
      </div>
    );
  };

  const plansByAnchor = useMemo(() => {
    const map = new Map<number, InlinePlanEntry[]>();
    for (const p of inlinePlans) {
      const anchor = Math.min(messages.length, Math.max(0, p.afterMessageCount));
      const arr = map.get(anchor) ?? [];
      arr.push(p);
      map.set(anchor, arr);
    }
    return map;
  }, [inlinePlans, messages.length]);

  const lastAssistantIdx = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return i;
    }
    return -1;
  }, [messages]);

  const renderUserBubble = (text: string) => (
    <article className="relative ml-auto max-w-[82%] rounded-[2px] border border-primary/30 bg-primary/[0.08] px-3.5 py-2 text-[13px] text-foreground">
      <span aria-hidden="true" className="pointer-events-none absolute top-1 left-1 h-[2px] w-[2px] bg-primary/50" />
      <span aria-hidden="true" className="pointer-events-none absolute right-1 bottom-1 h-[2px] w-[2px] bg-primary/50" />
      <p className="m-0 whitespace-pre-wrap">{text}</p>
    </article>
  );

  const showWelcome = messages.length === 0 && inlinePlans.length === 0 && !streamingKind;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Unified Scrollable Editorial Pixel-Botanical Chat Stream */}
      <div className={cn('flex-1 overflow-y-auto', compact ? 'px-3 py-4' : 'px-4 py-5 sm:px-6')}>
        <div className={cn('mx-auto grid w-full gap-5', compact ? 'max-w-none' : 'max-w-3xl')}>
          <ErrorMessage message={error} />

          {showWelcome && (
            <div className="ethereal-glass-pixel relative grid gap-4 rounded-[2px] p-5">
              <PixelCornerTicks />
              <div className="flex items-center gap-4">
                <div className="flex shrink-0 flex-col items-center">
                  <MartenMascot size="sm" pose="happy" />
                  <MartenMeadowCluster className="-mt-1.5" />
                </div>
                <div className="grid gap-1">
                  <h2 className="m-0 text-base font-semibold text-foreground">
                    Chào bạn, hôm nay mình có thể giúp gì?
                  </h2>
                  <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">
                    Bạn có thể trò chuyện tự do như ChatGPT/Gemini, hỏi về tài liệu, hoặc nhờ mình sắp xếp lại lịch trình theo nhịp làm việc thật.
                  </p>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2" aria-label="Bốn khả năng chính của Marten">
                {MARTEN_CAPABILITIES.map(cap => {
                  const CapIcon =
                    cap.icon === 'doc'
                      ? FileText
                      : cap.icon === 'plan'
                        ? CalendarClock
                        : cap.icon === 'habit'
                          ? Sparkles
                          : BookOpen;
                  return (
                    <button
                      key={cap.title}
                      type="button"
                      onClick={() => void submitMessage(cap.prompt)}
                      className="flex cursor-pointer items-start gap-2.5 rounded-[2px] border border-border/80 bg-background/70 p-2.5 text-left transition-colors hover:border-primary/55 hover:bg-muted/40"
                    >
                      <CapIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span className="grid gap-0.5">
                        <strong className="text-xs font-semibold text-foreground">{cap.title}</strong>
                        <span className="text-[11px] leading-snug text-muted-foreground">{cap.desc}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Gợi ý nhanh cho Marten">
                {WELCOME_SUGGESTIONS.map(item => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => void submitMessage(item.prompt)}
                    className="cursor-pointer rounded-[2px] border border-border/85 bg-background/85 px-2.5 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(plansByAnchor.get(0) ?? []).map(entry => (
            <div key={entry.id} className="grid gap-3">
              {renderUserBubble(entry.userPrompt)}
              <div className="flex items-start gap-3">
                <MartenMascot size="xs" pose="happy" className="mt-1 shrink-0" />
                <div className="min-w-0 flex-1">{renderPlanCard(entry.changeset, entry.changeset.trace)}</div>
              </div>
            </div>
          ))}

          {messages.map((msg, idx) => {
            const isLastAssistant = idx === lastAssistantIdx;
            const prevUserMsg =
              isLastAssistant && idx > 0
                ? messages
                    .slice(0, idx)
                    .reverse()
                    .find(m => m.role === 'user')
                : undefined;

            return (
              <div key={msg.id} className="grid gap-4">
                {msg.role === 'user' ? (
                  renderUserBubble(msg.content)
                ) : (
                  <article className="group flex items-start gap-3">
                    <MartenMascot size="xs" pose="idle" className="mt-0.5 shrink-0" />
                    <div className="grid min-w-0 flex-1 gap-2">
                      <MarkdownRenderer content={msg.content} />

                      {msg.citations.length > 0 && (
                        <div className="flex flex-wrap gap-1.5" aria-label="Tài liệu đã tham khảo">
                          {msg.citations.map((c, cIdx) => (
                            <Badge key={`${c.documentId}-${cIdx}`} variant="outline">
                              [{cIdx + 1}] {c.title}
                            </Badge>
                          ))}
                        </div>
                      )}

                      {msg.suggestedActions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {msg.suggestedActions.map((act, aIdx) => {
                            const key = `${msg.id}:${aIdx}`;
                            const done = Boolean(doneActionKeys[key]);
                            return (
                              <Button
                                key={key}
                                type="button"
                                size="sm"
                                disabled={done}
                                variant={act.kind === 'start_focus' || act.kind === 'open_plan' ? 'default' : 'secondary'}
                                onClick={() => void handleSuggestedAction(key, act)}
                              >
                                {done ? (
                                  <>
                                    <StaticIcon name="check" size={12} />
                                    <span>Đã thực hiện ✓</span>
                                  </>
                                ) : (
                                  <span>
                                    {ACTION_LABEL[act.kind]}: {act.title}
                                  </span>
                                )}
                              </Button>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 opacity-85">
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.content)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          {copiedId === msg.id ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
                          <span>{copiedId === msg.id ? 'Đã chép' : 'Sao chép'}</span>
                        </button>

                        {isLastAssistant && prevUserMsg && !streamingKind && (
                          <button
                            type="button"
                            onClick={() => void runChat(prevUserMsg.content)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            <span>Tạo lại</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                )}

                {(plansByAnchor.get(idx + 1) ?? []).map(entry => (
                  <div key={entry.id} className="grid gap-3">
                    {renderUserBubble(entry.userPrompt)}
                    <div className="flex items-start gap-3">
                      <MartenMascot size="xs" pose="happy" className="mt-1 shrink-0" />
                      <div className="min-w-0 flex-1">{renderPlanCard(entry.changeset, entry.changeset.trace)}</div>
                    </div>
                  </div>
                ))}
              </div>
            );
          })}

          {streamingKind && (
            <div className="grid gap-3">
              {optimisticUserText && renderUserBubble(optimisticUserText)}
              <div className="flex items-start gap-3">
                <MartenMascot size="xs" pose="thinking" className="mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  {streamingKind === 'plan' ? (
                    renderPlanCard(
                      {
                        id: 'streaming-plan',
                        projectId: null,
                        userPrompt: optimisticUserText,
                        status: 'pending',
                        plan: {
                          summaryMarkdown: '',
                          tasksToUpsert: [],
                          scheduleBlocksToReplace: [],
                          pomodoroAdvice: { recommendedWorkMinutes: 25, recommendedBreakMinutes: 5, note: '' },
                          criticPassed: true,
                          criticViolationsFixed: 0,
                        },
                        trace: liveTrace,
                        createdAt: '',
                        updatedAt: '',
                      },
                      liveTrace,
                      true,
                    )
                  ) : streamingText ? (
                    <div className="grid gap-1">
                      <MarkdownRenderer content={streamingText} />
                      <span className="inline-block h-3 w-1.5 animate-pulse bg-primary" aria-hidden="true" />
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-2 text-xs text-muted-foreground" role="status">
                      <AnimatedActionIcon name="loading2" size={14} autoplay />
                      <span>Marten đang đọc ngữ cảnh Workspace &amp; tài liệu…</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>
      </div>

      {/* Pixel-Modern Frosted Glass Composer Dock */}
      <div className={cn('shrink-0 border-t border-border bg-background', compact ? 'px-3 py-2.5' : 'px-4 py-3 sm:px-6')}>
        <form
          onSubmit={handleSubmit}
          className={cn(
            'ethereal-glass-pixel relative mx-auto w-full rounded-[2px] p-2.5 transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20',
            compact ? 'max-w-none' : 'max-w-3xl',
          )}
        >
          <PixelCornerTicks />

          {onUploadFile && (
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md,.doc,.docx"
              aria-label="Tải lên tài liệu tham chiếu"
              tabIndex={-1}
              className="sr-only"
              onChange={e => void handleDirectFileChange(e)}
            />
          )}

          {documents.filter(d => d.sourceType === 'file' || d.sourceType === 'note').length > 0 && (
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5 border-b border-border/50 px-1.5 pb-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Đang đính kèm:</span>
              {documents
                .filter(d => d.sourceType === 'file' || d.sourceType === 'note')
                .slice(0, 3)
                .map(doc => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onOpenDocs?.()}
                    title={`Đang có trong ngữ cảnh: ${doc.title}`}
                    className="inline-flex max-w-[190px] cursor-pointer items-center gap-1 rounded-[2px] border border-border/80 bg-muted/45 px-2 py-0.5 text-[11px] text-foreground transition-colors hover:border-primary/50"
                  >
                    <FileText className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
                    <span className="truncate">{doc.title}</span>
                  </button>
                ))}
              {documents.filter(d => d.sourceType === 'file' || d.sourceType === 'note').length > 3 && (
                <button
                  type="button"
                  onClick={() => onOpenDocs?.()}
                  className="cursor-pointer rounded-[2px] border border-border/80 px-1.5 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  +{documents.filter(d => d.sourceType === 'file' || d.sourceType === 'note').length - 3} tệp
                </button>
              )}
            </div>
          )}

          <textarea
            aria-label="Nhắn gì đó cho Marten"
            rows={2}
            maxLength={4000}
            value={input}
            onKeyDown={handleKeyDown}
            onChange={e => setInput(e.target.value)}
            placeholder={
              planMode
                ? 'Mô tả lịch muốn sắp xếp hoặc biến cố hôm nay (Enter để gửi, Shift+Enter xuống dòng)...'
                : 'Nhắn gì đó cho Marten… hỏi mọi chủ đề hoặc nhờ xếp lịch (Enter để gửi)'
            }
            className="max-h-40 min-h-[48px] w-full resize-none border-0 bg-transparent px-2 py-1 text-[13px] leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none"
          />

          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(onUploadFile || onOpenDocs) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={uploadingFile}
                  className="h-7 rounded-[2px] px-2 text-xs text-muted-foreground"
                  onClick={() => {
                    if (onUploadFile) fileInputRef.current?.click();
                    else onOpenDocs?.();
                  }}
                  title={onUploadFile ? 'Tải nhanh tài liệu PDF / DOCX / MD từ máy' : 'Mở kho tài liệu'}
                >
                  <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{uploadingFile ? 'Đang nạp…' : `Tài liệu (${documentCount})`}</span>
                </Button>
              )}

              {projects.length > 0 && (
                <AppSelect
                  ariaLabel="Chọn dự án ngữ cảnh"
                  value={selectedProjectId}
                  onValueChange={onProjectChange}
                  className="h-7 w-auto min-w-[126px] max-w-[180px] rounded-[2px] border-border/70 bg-muted/40 px-2 text-xs"
                  options={[
                    { value: '', label: 'Toàn bộ dự án' },
                    ...projects.map(p => ({ value: p.id, label: p.title })),
                  ]}
                />
              )}

              <Button
                type="button"
                size="sm"
                variant={planMode ? 'secondary' : 'ghost'}
                aria-pressed={planMode}
                className={cn(
                  'h-7 rounded-[2px] px-2 text-xs',
                  planMode ? 'border border-primary/40 text-primary' : 'text-muted-foreground',
                )}
                onClick={() => setPlanMode(v => !v)}
              >
                <StaticIcon name="sparkle" size={12} />
                <span>Lập lịch</span>
              </Button>

              {planMode && (
                <AppSelect
                  ariaLabel="Chọn khung thời gian lập lịch"
                  value={horizonPreset}
                  onValueChange={val => setHorizonPreset(val as HorizonPreset)}
                  className="h-7 w-auto min-w-[106px] rounded-[2px] border-border/70 bg-muted/40 px-2 text-xs"
                  options={[
                    { value: 'today', label: 'Hôm nay' },
                    { value: 'tomorrow', label: 'Ngày mai' },
                    { value: '3days', label: '3 ngày tới' },
                  ]}
                />
              )}
            </div>

            {streamingKind ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-label="Dừng phản hồi"
                onClick={() => {
                  abortRef.current?.abort();
                  setStreamingKind(null);
                  setStreamingText('');
                  setOptimisticUserText('');
                }}
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>Dừng</span>
              </Button>
            ) : (
              <Button
                type="submit"
                size="sm"
                disabled={!input.trim()}
                aria-label="Gửi tin nhắn cho Marten"
                className="group relative overflow-visible rounded-[2px]"
              >
                <PixelGrassCtaAccent />
                <SendHorizontal className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                <span className="relative z-10">Gửi</span>
              </Button>
            )}
          </div>

          <p className="mt-1.5 mb-0 flex items-center gap-1.5 border-t border-border/40 px-1 pt-1.5 text-[11px] text-muted-foreground">
            <StaticIcon name="shield" size={12} className="shrink-0 text-primary" />
            <span>Trợ lý AI · Tự lọc thông tin nhạy cảm · Bạn luôn giữ quyền duyệt mọi thay đổi trong Workspace.</span>
          </p>
        </form>
      </div>
    </div>
  );
}
