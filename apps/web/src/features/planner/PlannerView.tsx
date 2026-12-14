import { startTransition, useCallback, useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { m } from 'motion/react';
import type {
  AgentChangeSet,
  HabitSlot,
  PlannerItem,
  PlannerPriority,
  PlannerStatus,
  ScheduleBlock,
} from '@pyneath/contracts';
import {
  approveAgentChangeSet,
  listAgentChangeSets,
  undoAgentChangeSet,
} from '../../shared/api/clients/agent';
import { startSolo } from '../../shared/api/clients/focus';
import {
  createPlannerItem,
  deletePlannerItem,
  listPlannerItems,
  updatePlannerItem,
} from '../../shared/api/clients/planner';
import {
  createScheduleBlock,
  deleteScheduleBlock,
  listHabitSlots,
  listScheduleBlocks,
} from '../../shared/api/clients/projects';
import { newRequestKey } from '../../shared/api/requestKey';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import {
  AppSelect,
  Badge,
  Button,
  Card,
  Checkbox,
  Dialog,
  ErrorMessage,
  Input,
  Label,
  Textarea,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { setReplanHandoff } from '../assistance/public-api';

const todayKey = () => new Date().toISOString().slice(0, 10);

function addDaysIso(dateStr: string, offset: number): string {
  const base = new Date(`${dateStr}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + offset);
  return base.toISOString().slice(0, 10);
}

const priorityLabel: Record<PlannerPriority, string> = {
  low: 'Thấp',
  medium: 'Vừa',
  high: 'Ưu tiên cao',
};

const statusLabel: Record<PlannerStatus, string> = {
  todo: 'Cần làm',
  in_progress: 'Đang làm',
  done: 'Hoàn thành',
};

function focusDurationFor(minutes: number): 5 | 10 | 25 | 50 {
  if (minutes <= 7) return 5;
  if (minutes <= 17) return 10;
  if (minutes <= 37) return 25;
  return 50;
}

export function PlannerView({
  onSession,
  onNavigate,
  onNotice,
}: {
  onSession: (id: string) => void;
  onNavigate?: (view: string) => void;
  onNotice: (text: string) => void;
}) {
  const titleId = useId();
  const descId = useId();
  const startId = useId();
  const durId = useId();
  const prioId = useId();
  const lockId = useId();

  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [calendarMode, setCalendarMode] = useState<'day' | 'week'>('day');
  const [showDiffPreview, setShowDiffPreview] = useState(true);
  const [addDialogOpen, setAddDialogOpen] = useState(false);

  const [items, setItems] = useState<PlannerItem[]>([]);
  const [blocks, setBlocks] = useState<ScheduleBlock[]>([]);
  const [habitSlots, setHabitSlots] = useState<HabitSlot[]>([]);
  const [changesets, setChangesets] = useState<AgentChangeSet[]>([]);
  const [lastAppliedId, setLastAppliedId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [priority, setPriority] = useState<PlannerPriority>('medium');
  const [lockBlock, setLockBlock] = useState(false);

  const rangeStartDate = selectedDate;
  const rangeEndDate = calendarMode === 'week' ? addDaysIso(selectedDate, 6) : selectedDate;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const fromIso = `${rangeStartDate}T00:00:00.000Z`;
    const toIso = `${rangeEndDate}T23:59:59.999Z`;
    try {
      const [plannerRes, blockRes, slotRes, csRes] = await Promise.all([
        listPlannerItems(rangeStartDate, rangeEndDate),
        listScheduleBlocks(fromIso, toIso),
        listHabitSlots(),
        listAgentChangeSets(),
      ]);
      setItems(Array.isArray(plannerRes.items) ? plannerRes.items : []);
      setBlocks(Array.isArray(blockRes.blocks) ? blockRes.blocks : []);
      setHabitSlots(Array.isArray(slotRes.slots) ? slotRes.slots : []);
      setChangesets(Array.isArray(csRes.changesets) ? csRes.changesets : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa tải được lịch ngày.');
    } finally {
      setLoading(false);
    }
  }, [rangeStartDate, rangeEndDate]);

  useEffect(() => {
    void load();
  }, [load]);

  const pendingChangeSet = useMemo(
    () => changesets.find(cs => cs.status === 'pending') ?? null,
    [changesets],
  );

  const totalMinutes = useMemo(() => items.reduce((sum, item) => sum + item.durationMinutes, 0), [items]);
  const doneCount = useMemo(() => items.filter(item => item.status === 'done').length, [items]);
  const unfinishedItems = useMemo(() => items.filter(item => item.status !== 'done'), [items]);
  const overdueBlocks = useMemo(() => {
    const nowMs = Date.now();
    return blocks.filter(blk => Date.parse(blk.endAt) < nowMs);
  }, [blocks]);

  function handleDynamicReplan() {
    const nowTime = new Date().toISOString().slice(11, 16);
    const affected = [
      ...overdueBlocks.map(b => `${b.title} (trễ khung ${b.startAt.slice(11, 16)}-${b.endAt.slice(11, 16)})`),
      ...unfinishedItems.map(i => `${i.title} (${i.durationMinutes}p, ưu tiên ${priorityLabel[i.priority]})`),
    ];
    const detail = affected.length
      ? `Các khối/việc cần xếp lại: ${affected.slice(0, 6).join('; ')}.`
      : 'Sắp xếp lại toàn bộ công việc còn mở trong khoảng thời gian hiện tại.';
    setReplanHandoff({
      prompt: `Sắp xếp lại lịch từ mốc hiện tại ${selectedDate} ${nowTime} UTC do trễ tiến độ. ${detail} Hãy tối ưu lịch mới và giữ nguyên tuyệt đối các khung giờ thói quen cố định.`,
      autoRun: true,
    });
    if (onNavigate) onNavigate('assistant');
    else location.hash = 'assistant';
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const startAtIso = `${selectedDate}T${startTime || '09:00'}:00.000Z`;
      const endAtIso = new Date(Date.parse(startAtIso) + durationMinutes * 60000).toISOString();
      const [{ item }, { block }] = await Promise.all([
        createPlannerItem({
          title: title.trim(),
          description: description.trim() || null,
          scheduledDate: selectedDate,
          startTime: startTime || null,
          durationMinutes,
          priority,
        }),
        createScheduleBlock({
          title: title.trim(),
          startAt: startAtIso,
          endAt: endAtIso,
          source: 'manual',
          locked: lockBlock,
        }),
      ]);
      setItems(prev => [...prev, item]);
      setBlocks(prev => [...prev, block]);
      setTitle('');
      setDescription('');
      setAddDialogOpen(false);
      onNotice(`Đã thêm khối lịch "${block.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo khối thời gian.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteBlock(id: string) {
    setBusy(true);
    try {
      await deleteScheduleBlock(id);
      setBlocks(prev => prev.filter(b => b.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa khối lịch.');
    } finally {
      setBusy(false);
    }
  }

  async function handleApprovePending(id: string) {
    setBusy(true);
    setError('');
    try {
      await approveAgentChangeSet(id);
      setLastAppliedId(id);
      onNotice('Đã áp dụng đề xuất lịch mới.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể áp dụng đề xuất lịch.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUndoApplied(id: string) {
    setBusy(true);
    setError('');
    try {
      await undoAgentChangeSet(id);
      setLastAppliedId(null);
      onNotice('Đã hoàn tác về lịch trình trước đó.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể hoàn tác.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStatus(item: PlannerItem, status: PlannerStatus) {
    setBusy(true);
    try {
      const { item: updated } = await updatePlannerItem(item.id, { status });
      setItems(prev => prev.map(row => (row.id === item.id ? updated : row)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteItem(id: string) {
    setBusy(true);
    try {
      await deletePlannerItem(id);
      setItems(prev => prev.filter(row => row.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa đầu việc.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStartFocus(titleText: string, mins: number, item?: PlannerItem) {
    setBusy(true);
    setError('');
    try {
      const { session } = await startSolo(
        { intention: titleText, durationMinutes: focusDurationFor(mins) },
        newRequestKey(),
      );
      if (item) {
        await updatePlannerItem(item.id, { status: 'in_progress', linkedSessionId: session.id });
      }
      onNotice(`Đã mở phiên tập trung cho "${titleText}".`);
      onSession(session.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể bắt đầu phiên tập trung.');
      setBusy(false);
    }
  }

  const weekDays = useMemo(() => {
    if (calendarMode === 'day') return [selectedDate];
    return Array.from({ length: 7 }, (_, idx) => addDaysIso(selectedDate, idx));
  }, [calendarMode, selectedDate]);

  const renderBlockCard = (blk: ScheduleBlock) => {
    const willBeReplaced = Boolean(pendingChangeSet && showDiffPreview && !blk.locked);
    const durMins = Math.max(5, Math.round((Date.parse(blk.endAt) - Date.parse(blk.startAt)) / 60000));
    return (
      <article
        key={blk.id}
        className={cn(
          'grid gap-2 rounded-xl border p-3.5 text-sm shadow-xs transition-all duration-150 hover:-translate-y-px',
          willBeReplaced
            ? 'border-dashed border-[var(--diff-remove-border)] bg-[var(--diff-remove-bg)] opacity-75'
            : blk.locked
              ? 'border-border border-l-4 border-l-chestnut bg-card'
              : blk.source === 'cpsat'
                ? 'border-border border-l-4 border-l-primary bg-card'
                : 'border-border bg-card',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <strong className={cn('font-semibold', willBeReplaced && 'line-through')}>{blk.title}</strong>
          <Badge variant="outline" className="shrink-0">
            {blk.startAt.slice(11, 16)}–{blk.endAt.slice(11, 16)}
          </Badge>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {blk.locked && (
            <Badge variant="chestnut">
              <AnimatedActionIcon name="lock" size={12} active />
              <span>Cố định</span>
            </Badge>
          )}
          <Badge
            variant="secondary"
            title={blk.source === 'cpsat' ? 'Tối ưu tự động bằng OR-Tools CP-SAT' : undefined}
          >
            {blk.source === 'cpsat' ? 'Gợi ý lịch' : 'Tự thêm'}
          </Badge>
          {willBeReplaced && <Badge variant="destructive">Sẽ cập nhật</Badge>}
        </div>
        <div className="flex items-center gap-2 pt-0.5">
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => void handleStartFocus(blk.title, durMins)}>
            <StaticIcon name="play" size={14} />
            <span>Bắt đầu</span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label={`Xóa khối ${blk.title}`}
            disabled={busy}
            onClick={() => void handleDeleteBlock(blk.id)}
          >
            <AnimatedActionIcon name="trash2" size={15} />
          </Button>
        </div>
      </article>
    );
  };

  return (
    <section className="grid gap-4" aria-labelledby="planner-heading">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex items-center gap-2.5">
          <h1 id="planner-heading" className="m-0 text-2xl font-bold tracking-tight">
            Lịch ngày
          </h1>
          <Badge variant="secondary">{blocks.length} khối lịch</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="relative inline-flex gap-1 rounded-xl border border-border bg-secondary p-1"
            role="tablist"
            aria-label="Chế độ xem lịch"
          >
            {(
              [
                { id: 'day', label: 'Ngày' },
                { id: 'week', label: '7 ngày' },
              ] as const
            ).map(modeItem => {
              const selected = calendarMode === modeItem.id;
              return (
                <button
                  key={modeItem.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => startTransition(() => setCalendarMode(modeItem.id))}
                  className={cn(
                    'relative z-10 min-h-8 rounded-lg px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
                    selected ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {selected && (
                    <m.span
                      layoutId="planner-mode-pill"
                      className="absolute inset-0 -z-10 rounded-lg border border-border bg-background shadow-xs"
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{modeItem.label}</span>
                </button>
              );
            })}
          </div>

          <Input
            type="date"
            aria-label="Chọn ngày xem lịch"
            value={selectedDate}
            onChange={e => setSelectedDate(e.target.value)}
            className="w-auto min-w-[148px]"
          />

          <Button variant="secondary" disabled={busy} onClick={() => setAddDialogOpen(true)}>
            + Thêm khối lịch
          </Button>
          <Button
            disabled={busy}
            onClick={handleDynamicReplan}
            title="Tự động sắp xếp lại các việc còn lại bằng OR-Tools CP-SAT"
          >
            <StaticIcon name="sparkle" size={16} />
            <span>Sắp xếp lại lịch{overdueBlocks.length > 0 ? ` (${overdueBlocks.length})` : ''}</span>
          </Button>
        </div>
      </header>

      <ErrorMessage message={error} retry={load} />

      {lastAppliedId && (
        <div
          role="status"
          aria-atomic="true"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-secondary px-4 py-3 text-sm"
        >
          <span className="font-medium">Đã áp dụng đề xuất lịch mới.</span>
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => void handleUndoApplied(lastAppliedId)}>
            <StaticIcon name="undo" size={15} />
            <span>Hoàn tác</span>
          </Button>
        </div>
      )}

      {pendingChangeSet && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/50 bg-secondary px-4 py-3">
          <div>
            <strong className="text-sm font-semibold">
              Có đề xuất lịch mới chờ áp dụng: "{pendingChangeSet.userPrompt.slice(0, 80)}"
            </strong>
            <p className="mt-0.5 mb-0 text-xs text-muted-foreground">
              Đề xuất {pendingChangeSet.plan.scheduleBlocksToReplace.length} khối lịch không trùng thói quen.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              aria-pressed={showDiffPreview}
              onClick={() => setShowDiffPreview(v => !v)}
            >
              {showDiffPreview ? 'Ẩn xem trước' : 'Xem trước thay đổi'}
            </Button>
            <Button size="sm" disabled={busy} onClick={() => void handleApprovePending(pendingChangeSet.id)}>
              <StaticIcon name="check" size={15} />
              <span>Áp dụng đề xuất</span>
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Đang tải thời gian biểu…
        </p>
      ) : calendarMode === 'week' ? (
        <div className="grid gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-base font-bold">
              Tổng quan 7 ngày ({weekDays[0]} → {weekDays[weekDays.length - 1]})
            </h2>
            <span className="text-xs text-muted-foreground tabular-nums">{blocks.length} khối thời gian</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {weekDays.map(dayStr => {
              const dayBlocks = blocks.filter(b => b.startAt.slice(0, 10) === dayStr);
              const diffProposed =
                pendingChangeSet && showDiffPreview
                  ? pendingChangeSet.plan.scheduleBlocksToReplace.filter(b => b.startAt.slice(0, 10) === dayStr)
                  : [];
              return (
                <div key={dayStr} className="grid content-start gap-2 rounded-2xl border border-border bg-card p-3 shadow-xs">
                  <div className="border-b border-border pb-1.5 text-xs font-bold text-muted-foreground tabular-nums">
                    {dayStr}
                  </div>
                  {dayBlocks.length === 0 && diffProposed.length === 0 ? (
                    <span className="text-xs text-muted-foreground">Chưa có khối giờ.</span>
                  ) : (
                    <>
                      {dayBlocks.map(renderBlockCard)}
                      {diffProposed.map((prop, idx) => (
                        <article
                          key={`diff-${prop.taskTempId}-${prop.startAt}-${idx}`}
                          className="grid gap-1 rounded-xl border-2 border-dashed border-[var(--diff-add-border)] bg-[var(--diff-add-bg)] p-3 text-sm"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <strong className="font-semibold">+ {prop.title}</strong>
                            <Badge variant="outline">
                              {prop.startAt.slice(11, 16)}–{prop.endAt.slice(11, 16)}
                            </Badge>
                          </div>
                          <p className="m-0 text-xs text-muted-foreground">Đề xuất mới: {prop.rationale}</p>
                        </article>
                      ))}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)] lg:gap-0">
          <div className="grid min-w-0 gap-3.5 lg:pr-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="m-0 text-lg font-bold">Khối thời gian · {selectedDate}</h2>
              <span className="text-xs text-muted-foreground tabular-nums">{blocks.length} khối</span>
            </div>

            {(() => {
              const dayBlocks = blocks.filter(b => b.startAt.slice(0, 10) === selectedDate);
              const diffProposed =
                pendingChangeSet && showDiffPreview
                  ? pendingChangeSet.plan.scheduleBlocksToReplace.filter(b => b.startAt.slice(0, 10) === selectedDate)
                  : [];
              if (dayBlocks.length === 0 && diffProposed.length === 0) {
                return (
                  <Card className="flex items-center gap-3.5 p-5">
                    <MartenMascot size="sm" pose="idle" />
                    <div>
                      <strong className="text-sm font-semibold">Lịch trình ngày {selectedDate} đang trống.</strong>
                      <p className="mt-1 mb-0 text-xs text-muted-foreground">
                        Bấm "+ Thêm khối lịch" hoặc nhờ Marten tự động xếp lịch theo dự án của bạn.
                      </p>
                    </div>
                  </Card>
                );
              }
              return (
                <div className="grid gap-2.5">
                  {dayBlocks.map(renderBlockCard)}
                  {diffProposed.map((prop, idx) => (
                    <article
                      key={`diff-${prop.taskTempId}-${prop.startAt}-${idx}`}
                      className="grid gap-1 rounded-xl border-2 border-dashed border-[var(--diff-add-border)] bg-[var(--diff-add-bg)] p-3.5 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="font-semibold">+ {prop.title}</strong>
                        <Badge variant="outline">
                          {prop.startAt.slice(11, 16)}–{prop.endAt.slice(11, 16)}
                        </Badge>
                      </div>
                      <p className="m-0 text-xs text-muted-foreground">Đề xuất mới: {prop.rationale}</p>
                    </article>
                  ))}
                </div>
              );
            })()}
          </div>

          <aside
            className="grid min-w-0 gap-4 border-t border-border pt-5 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0"
            aria-label="Thói quen bảo vệ và đầu việc"
          >
            {habitSlots.length > 0 && (
              <div className="grid gap-2.5 border-b border-border pb-4">
                <h2 className="m-0 text-base font-bold">Khung giờ thói quen được giữ chỗ</h2>
                <div className="flex flex-wrap gap-2" aria-label="Khung giờ bảo vệ của thói quen">
                  {habitSlots.map(slot => (
                    <Badge
                      key={slot.id}
                      variant={slot.rigidity === 'hard' ? 'chestnut' : 'secondary'}
                      className="px-2.5 py-1 text-xs"
                    >
                      <StaticIcon name="shield" size={13} />
                      <span>
                        {slot.preferredStartTime ?? '--:--'} ({slot.durationMinutes}p ·{' '}
                        {slot.rigidity === 'hard' ? 'Cố định' : 'Linh hoạt'})
                      </span>
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="m-0 text-base font-bold">Đầu việc trong ngày ({items.length})</h2>
                {items.length > 0 && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Xong {doneCount}/{items.length} ({totalMinutes}p)
                  </span>
                )}
              </div>
              {items.length === 0 ? (
                <p className="m-0 text-xs text-muted-foreground">
                  Chưa có đầu việc thủ công nào cho ngày này. Nhấn "+ Thêm khối lịch" để tạo nhanh hoặc mở Trợ lý Marten để lên lịch tự động.
                </p>
              ) : (
                <ul className="m-0 grid gap-2 list-none p-0">
                  {items.map(item => (
                    <li
                      key={item.id}
                      data-status={item.status}
                      className="grid gap-2 rounded-xl border border-border bg-card p-3.5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <span
                          className={cn(
                            'text-sm font-semibold text-foreground',
                            item.status === 'done' && 'line-through text-muted-foreground',
                          )}
                        >
                          {item.title}
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {item.startTime && <Badge variant="outline">{item.startTime}</Badge>}
                          <Badge variant="secondary">{item.durationMinutes} phút</Badge>
                          <Badge variant={item.priority === 'high' ? 'chestnut' : 'secondary'}>
                            {priorityLabel[item.priority]}
                          </Badge>
                          <Badge variant={item.status === 'done' ? 'success' : 'outline'}>
                            {statusLabel[item.status]}
                          </Badge>
                        </div>
                      </div>
                      {item.description && <p className="m-0 text-xs text-muted-foreground">{item.description}</p>}
                      <div className="flex flex-wrap items-center gap-2">
                        {item.status !== 'done' && (
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => void handleStartFocus(item.title, item.durationMinutes, item)}
                          >
                            <StaticIcon name="play" size={14} />
                            <span>Bắt đầu</span>
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleStatus(item, item.status === 'done' ? 'todo' : 'done')}
                        >
                          {item.status === 'done' ? 'Mở lại' : 'Đánh dấu xong'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={`Xóa ${item.title}`}
                          disabled={busy}
                          onClick={() => void handleDeleteItem(item.id)}
                        >
                          <AnimatedActionIcon name="trash2" size={16} />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}

      {addDialogOpen && (
        <Dialog title="Thêm khối lịch mới" onClose={() => !busy && setAddDialogOpen(false)}>
          <form className="grid gap-3.5" onSubmit={handleCreate}>
            <div className="grid gap-1.5">
              <Label htmlFor={titleId}>Tên việc / Khối lịch</Label>
              <Input
                id={titleId}
                autoFocus
                required
                maxLength={160}
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Ví dụ: Hoàn thiện bản báo cáo tuần"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={descId}>Ghi chú (tùy chọn)</Label>
              <Textarea
                id={descId}
                rows={2}
                maxLength={1000}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Mục tiêu cụ thể trong khoảng thời gian này..."
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor={startId}>Giờ bắt đầu</Label>
                <Input id={startId} type="time" value={startTime} onChange={e => setStartTime(e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={durId}>Thời lượng (phút)</Label>
                <Input
                  id={durId}
                  type="number"
                  min={5}
                  max={480}
                  step={5}
                  value={durationMinutes}
                  onChange={e => setDurationMinutes(Number(e.target.value) || 25)}
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={prioId}>Mức ưu tiên</Label>
              <AppSelect
                id={prioId}
                value={priority}
                onValueChange={val => setPriority(val as PlannerPriority)}
                options={[
                  { value: 'low', label: 'Thấp' },
                  { value: 'medium', label: 'Vừa' },
                  { value: 'high', label: 'Ưu tiên cao' },
                ]}
              />
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              <Checkbox
                id={lockId}
                checked={lockBlock}
                onCheckedChange={checked => setLockBlock(checked === true)}
              />
              <Label htmlFor={lockId} className="cursor-pointer font-medium">
                Giữ cố định giờ này
              </Label>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" disabled={busy} onClick={() => setAddDialogOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={busy || !title.trim()}>
                {busy ? 'Đang lưu…' : 'Thêm khối lịch'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </section>
  );
}
