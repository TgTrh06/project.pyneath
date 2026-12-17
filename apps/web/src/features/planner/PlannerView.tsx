import { startTransition, useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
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
import { MartenMeadowCluster } from '../../shared/components/botanical/PineGrassAccents';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import {
  AppSelect,
  Badge,
  Button,
  Checkbox,
  Dialog,
  ErrorMessage,
  Input,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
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
  high: 'Cao',
};

function focusDurationFor(minutes: number): 5 | 10 | 25 | 50 {
  if (minutes <= 7) return 5;
  if (minutes <= 17) return 10;
  if (minutes <= 37) return 25;
  return 50;
}

const GRID_START_HOUR = 0;
const GRID_HOURS = Array.from({ length: 24 }, (_, i) => GRID_START_HOUR + i); // 00:00 -> 23:00 (24h full day)
const HOUR_HEIGHT = 64; // 64px per hour for crisp 25-30m blocks without text collisions
const GRID_MIN_MINUTES = GRID_START_HOUR * 60;
const GRID_MAX_MINUTES = 24 * 60;

function hhmmToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 9 * 60;
  return h * 60 + m;
}

function blockSpanMinutes(startIso: string, endIso: string): { startMin: number; endMin: number } {
  const rawStart = hhmmToMinutes(startIso.slice(11, 16));
  const rawEnd = hhmmToMinutes(endIso.slice(11, 16));
  const duration = Math.max(25, rawEnd > rawStart ? rawEnd - rawStart : 30);
  const clampedStart = Math.max(GRID_MIN_MINUTES, Math.min(GRID_MAX_MINUTES - 25, rawStart));
  const clampedEnd = Math.min(GRID_MAX_MINUTES, clampedStart + duration);
  return { startMin: clampedStart, endMin: clampedEnd };
}

function spanGeometry(startMin: number, endMin: number): { top: number; height: number } {
  return {
    top: ((startMin - GRID_MIN_MINUTES) / 60) * HOUR_HEIGHT,
    height: Math.max(30, ((endMin - startMin) / 60) * HOUR_HEIGHT),
  };
}

function layoutOverlappingItems<T extends { startMin: number; endMin: number }>(
  items: T[],
): Array<T & { colIndex: number; colCount: number }> {
  if (items.length === 0) return [];
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

  const clusters: T[][] = [];
  let currentCluster: T[] = [];
  let clusterEnd = -1;

  for (const item of sorted) {
    if (currentCluster.length === 0 || item.startMin < clusterEnd) {
      currentCluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.endMin);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = item.endMin;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const laidOut: Array<T & { colIndex: number; colCount: number }> = [];
  for (const cluster of clusters) {
    const laneEnds: number[] = [];
    const assigned: Array<{ item: T; colIndex: number }> = [];
    for (const item of cluster) {
      let colIndex = laneEnds.findIndex(end => end <= item.startMin);
      if (colIndex === -1) {
        colIndex = laneEnds.length;
        laneEnds.push(item.endMin);
      } else {
        laneEnds[colIndex] = item.endMin;
      }
      assigned.push({ item, colIndex });
    }
    const colCount = Math.max(1, laneEnds.length);
    for (const entry of assigned) {
      laidOut.push({ ...entry.item, colIndex: entry.colIndex, colCount });
    }
  }
  return laidOut;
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

  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [martenPopOpen, setMartenPopOpen] = useState(false);
  const [martenQuickNote, setMartenQuickNote] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [priority, setPriority] = useState<PlannerPriority>('medium');
  const [lockBlock, setLockBlock] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (loading) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    const targetHour = selectedDate === todayKey() ? Math.max(0, new Date().getHours() - 1) : 7;
    container.scrollTop = targetHour * HOUR_HEIGHT;
  }, [loading, selectedDate, calendarMode]);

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

  async function handleQuickAddItem(event: FormEvent) {
    event.preventDefault();
    if (!quickTaskTitle.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const { item } = await createPlannerItem({
        title: quickTaskTitle.trim(),
        scheduledDate: selectedDate,
        durationMinutes: 25,
        priority: 'medium',
      });
      setItems(prev => [...prev, item]);
      setQuickTaskTitle('');
      onNotice(`Đã thêm "${item.title}" vào việc trong ngày.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm việc nhanh.');
    } finally {
      setBusy(false);
    }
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

  const nowDate = new Date();
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  const showNowNeedle = nowMinutes >= GRID_MIN_MINUTES && nowMinutes <= GRID_MAX_MINUTES;
  const nowTop = ((nowMinutes - GRID_MIN_MINUTES) / 60) * HOUR_HEIGHT;
  const isTwoLaneDiff = calendarMode === 'day' && Boolean(pendingChangeSet && showDiffPreview);

  const openSlotDialog = (dayStr: string, hour: number) => {
    setSelectedDate(dayStr);
    setStartTime(`${String(hour).padStart(2, '0')}:00`);
    setDurationMinutes(50);
    setAddDialogOpen(true);
  };

  type LaneItem =
    | { kind: 'habit'; slot: HabitSlot; startMin: number; endMin: number }
    | { kind: 'existing'; block: ScheduleBlock; startMin: number; endMin: number }
    | { kind: 'proposed'; prop: NonNullable<typeof pendingChangeSet>['plan']['scheduleBlocksToReplace'][number]; idx: number; startMin: number; endMin: number };

  const renderCalendarLane = (
    dayStr: string,
    laneMode: 'combined' | 'current_only' | 'proposed_only',
  ) => {
    const dayBlocks = blocks.filter(b => b.startAt.slice(0, 10) === dayStr);
    const diffProposed =
      pendingChangeSet && showDiffPreview
        ? pendingChangeSet.plan.scheduleBlocksToReplace.filter(b => b.startAt.slice(0, 10) === dayStr)
        : [];
    const dow = new Date(`${dayStr}T00:00:00.000Z`).getUTCDay();
    const activeSlots = habitSlots.filter(
      slot => slot.preferredStartTime && (!slot.daysOfWeek?.length || slot.daysOfWeek.includes(dow)),
    );

    const laneItems: LaneItem[] = [];
    for (const slot of activeSlots) {
      const startMin = hhmmToMinutes(slot.preferredStartTime ?? '07:00');
      const endMin = Math.min(GRID_MAX_MINUTES, startMin + Math.max(25, slot.durationMinutes));
      if (startMin >= GRID_MIN_MINUTES && startMin < GRID_MAX_MINUTES) {
        laneItems.push({ kind: 'habit', slot, startMin, endMin });
      }
    }

    if (laneMode !== 'proposed_only') {
      for (const block of dayBlocks) {
        laneItems.push({ kind: 'existing', block, ...blockSpanMinutes(block.startAt, block.endAt) });
      }
    } else {
      for (const block of dayBlocks.filter(b => b.locked)) {
        laneItems.push({ kind: 'existing', block, ...blockSpanMinutes(block.startAt, block.endAt) });
      }
    }

    if (laneMode === 'proposed_only' || (laneMode === 'combined' && calendarMode === 'week')) {
      diffProposed.forEach((prop, idx) => {
        laneItems.push({ kind: 'proposed', prop, idx, ...blockSpanMinutes(prop.startAt, prop.endAt) });
      });
    }

    const laidOut = layoutOverlappingItems(laneItems);

    return (
      <div
        key={`${dayStr}-${laneMode}`}
        className="relative min-w-0 border-l border-border/70 first:border-l-0"
        style={{ height: `${GRID_HOURS.length * HOUR_HEIGHT}px` }}
      >
        {GRID_HOURS.map((hour, idx) => (
          <div
            key={hour}
            className="absolute inset-x-0 border-t border-border/50"
            style={{ top: `${idx * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT}px` }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-border/25"
            />
            <button
              type="button"
              onClick={() => openSlotDialog(dayStr, hour)}
              aria-label={`Thêm khối lịch vào ${String(hour).padStart(2, '0')}:00`}
              className="h-full w-full cursor-pointer bg-transparent text-left transition-colors hover:bg-primary/[0.03] focus-visible:bg-primary/[0.05] focus-visible:outline-none"
            />
          </div>
        ))}

        {/* Current Time Indicator */}
        {showNowNeedle && dayStr === todayKey() && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
            style={{ top: `${nowTop}px` }}
          >
            <span className="-ml-1 h-2 w-2 rounded-full bg-destructive" />
            <span className="h-[1.5px] flex-1 bg-destructive/80" />
          </div>
        )}

        {/* Non-overlapping Side-by-Side Blocks + Protected Habit Slots */}
        {laidOut.map(entry => {
          const { top, height } = spanGeometry(entry.startMin, entry.endMin);
          const leftExpr = `calc(${((entry.colIndex / entry.colCount) * 100).toFixed(3)}% + 3px)`;
          const widthExpr = `calc(${((1 / entry.colCount) * 100).toFixed(3)}% - 6px)`;
          const isShort = height < 48;

          if (entry.kind === 'habit') {
            const { slot } = entry;
            return (
              <div
                key={`slot-${slot.id}`}
                style={{ top: `${top}px`, height: `${height}px`, left: leftExpr, width: widthExpr }}
                className="pointer-events-none absolute z-10 flex items-center overflow-hidden rounded-[2px] border border-dashed border-chestnut/45 bg-chestnut/[0.08] px-2 py-0.5 text-[11px] text-chestnut"
                title="Khung giờ thói quen được bảo vệ"
              >
                <span className="inline-flex min-w-0 items-center gap-1 font-medium">
                  <StaticIcon name="shield" size={11} className="shrink-0" />
                  <span className="truncate font-mono">{slot.preferredStartTime} · Bảo vệ thói quen</span>
                </span>
              </div>
            );
          }

          if (entry.kind === 'proposed') {
            const { prop, idx } = entry;
            return (
              <article
                key={`diff-${prop.taskTempId}-${prop.startAt}-${idx}`}
                style={{ top: `${top}px`, height: `${height}px`, left: leftExpr, width: widthExpr }}
                className={cn(
                  'absolute z-15 flex overflow-hidden rounded-[2px] border border-dashed border-[var(--diff-add-border)] bg-[var(--diff-add-bg)] px-2 text-xs shadow-2xs',
                  isShort ? 'flex-row items-center justify-between gap-2 py-0.5' : 'flex-col justify-between py-1',
                )}
              >
                <div className="flex min-w-0 flex-1 items-center justify-between gap-1.5">
                  <strong className="min-w-0 flex-1 truncate font-medium text-primary">+ {prop.title}</strong>
                  {!isShort && <span className="shrink-0 font-mono text-[10px] font-semibold text-primary">Đề xuất</span>}
                </div>
                <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
                  {prop.startAt.slice(11, 16)}–{prop.endAt.slice(11, 16)}
                </span>
              </article>
            );
          }

          const blk = entry.block;
          const willBeReplaced = Boolean(pendingChangeSet && showDiffPreview && !blk.locked);
          const durMins = Math.max(5, Math.round((Date.parse(blk.endAt) - Date.parse(blk.startAt)) / 60000));
          return (
            <article
              key={blk.id}
              style={{ top: `${top}px`, height: `${height}px`, left: leftExpr, width: widthExpr }}
              className={cn(
                'group absolute z-10 flex overflow-hidden rounded-[2px] border px-2 text-xs transition-colors',
                isShort ? 'flex-row items-center justify-between gap-1.5 py-0.5' : 'flex-col justify-between py-1',
                willBeReplaced
                  ? 'border-dashed border-[var(--diff-remove-border)] bg-[var(--diff-remove-bg)] opacity-70'
                  : blk.locked
                    ? 'border-chestnut/40 border-l-2 border-l-chestnut bg-chestnut/[0.08]'
                    : blk.source === 'cpsat'
                      ? 'border-primary/35 border-l-2 border-l-primary bg-primary/[0.08]'
                      : 'border-border border-l-2 border-l-foreground/60 bg-muted/75',
              )}
            >
              <div className={cn('min-w-0 flex-1', isShort ? 'flex items-center gap-2' : 'grid gap-0')}>
                <strong className={cn('truncate font-medium text-foreground', isShort && 'min-w-0 flex-1', willBeReplaced && 'line-through')}>
                  {blk.title}
                </strong>
                <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
                  {blk.startAt.slice(11, 16)}–{blk.endAt.slice(11, 16)}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-0.5 opacity-85 transition-opacity group-hover:opacity-100">
                <button
                  type="button"
                  aria-label={`Tập trung ${blk.title}`}
                  disabled={busy}
                  onClick={() => void handleStartFocus(blk.title, durMins)}
                  className="inline-flex h-5 w-5 items-center justify-center rounded-[2px] text-primary hover:bg-background cursor-pointer"
                >
                  <StaticIcon name="play" size={11} />
                </button>
                <button
                  type="button"
                  aria-label={`Xóa khối ${blk.title}`}
                  disabled={busy}
                  onClick={() => void handleDeleteBlock(blk.id)}
                  className="inline-flex h-5 w-5 items-center justify-center rounded-[2px] text-muted-foreground hover:bg-background hover:text-destructive cursor-pointer"
                >
                  <AnimatedActionIcon name="trash2" size={11} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    );
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col min-w-0 lg:h-full lg:overflow-hidden" aria-labelledby="planner-heading">
      <WorkspaceHeader
        icon="planner"
        title="Lịch ngày"
        headingId="planner-heading"
        guide={{
          summary: 'Xem toàn bộ khối giờ trong ngày hoặc 7 ngày, thêm khối thủ công hoặc nhờ Marten tự xếp lịch quanh thói quen cố định.',
          steps: [
            'Chọn chế độ xem Ngày hoặc 7 ngày và ngày bạn muốn xem.',
            'Bấm + Thêm khối lịch để chèn nhanh một khung giờ tự chọn.',
            'Dùng Sắp xếp lại lịch hoặc Nhắn Marten khi lịch phát sinh thay đổi đột xuất.',
          ],
          tip: 'Mẹo: Bạn luôn có thể xem trước khung giờ đề xuất và Hoàn tác chỉ với 1 chạm.',
        }}
        badge={<Badge variant="secondary">{blocks.length} khối lịch</Badge>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex gap-0.5 rounded-[2px] border border-border bg-muted/60 p-0.5"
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
                      'inline-flex h-7 items-center rounded-[2px] px-2.5 text-xs font-medium transition-colors cursor-pointer',
                      selected ? 'border border-border bg-background text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {modeItem.label}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center rounded-[2px] border border-border bg-background">
              <button
                type="button"
                aria-label="Ngày trước"
                onClick={() => setSelectedDate(d => addDaysIso(d, -1))}
                className="inline-flex h-8 w-7 cursor-pointer items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(todayKey())}
                className="inline-flex h-8 cursor-pointer items-center border-x border-border px-2.5 text-xs font-medium text-foreground hover:bg-muted"
              >
                Hôm nay
              </button>
              <button
                type="button"
                aria-label="Ngày sau"
                onClick={() => setSelectedDate(d => addDaysIso(d, 1))}
                className="inline-flex h-8 w-7 cursor-pointer items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <Input
              type="date"
              aria-label="Chọn ngày xem lịch"
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              className="h-8 w-auto min-w-[138px]"
            />

            <Button variant="secondary" size="sm" disabled={busy} onClick={() => setAddDialogOpen(true)}>
              + Thêm khối lịch
            </Button>

            <Popover open={martenPopOpen} onOpenChange={setMartenPopOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" disabled={busy}>
                  <StaticIcon name="assistant" size={14} />
                  <span>Nhắn Marten</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 grid gap-2.5 p-3">
                <div className="grid gap-0.5">
                  <strong className="text-xs font-semibold text-foreground">Điều phối nhanh với Marten</strong>
                  <p className="m-0 text-[11px] text-muted-foreground">
                    Chọn nhanh tình huống hoặc nhập yêu cầu để Marten xem trước lịch mới.
                  </p>
                </div>
                <div className="grid gap-1.5">
                  {[
                    {
                      label: 'Họp kéo dài, trễ 45 phút',
                      prompt: `Họp kéo dài trễ 45 phút từ mốc ${selectedDate}. Hãy dời nhẹ các việc còn lại mà không đè lên thói quen.`,
                      autoRun: true,
                    },
                    {
                      label: 'Chèn việc gấp 30p trước 17:00',
                      prompt: `Chèn việc gấp 30p trước 17:00 trong ngày ${selectedDate} và giữ nguyên khung giờ thói quen cố định.`,
                      autoRun: false,
                    },
                    {
                      label: 'Chiều nay hơi đuối sức, dời việc nặng',
                      prompt: `Chiều ${selectedDate} hơi đuối sức, hãy giảm tải buổi chiều và dời việc nặng sang khung giờ tỉnh táo ngày mai.`,
                      autoRun: true,
                    },
                  ].map(option => (
                    <button
                      key={option.label}
                      type="button"
                      onClick={() => {
                        setMartenPopOpen(false);
                        setReplanHandoff({ prompt: option.prompt, autoRun: option.autoRun });
                        if (onNavigate) onNavigate('assistant');
                        else location.hash = 'assistant';
                      }}
                      className="cursor-pointer rounded-[2px] border border-border/80 bg-muted/35 px-2.5 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-muted/70"
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <form
                  className="flex items-center gap-1.5 border-t border-border/70 pt-2"
                  onSubmit={e => {
                    e.preventDefault();
                    const text = martenQuickNote.trim();
                    if (!text) return;
                    setMartenQuickNote('');
                    setMartenPopOpen(false);
                    setReplanHandoff({ prompt: text, autoRun: true });
                    if (onNavigate) onNavigate('assistant');
                    else location.hash = 'assistant';
                  }}
                >
                  <Input
                    aria-label="Yêu cầu nhanh cho Marten"
                    value={martenQuickNote}
                    onChange={e => setMartenQuickNote(e.target.value)}
                    placeholder="Ví dụ: Đẩy họp sang 15h…"
                    className="h-8 flex-1 text-xs"
                  />
                  <Button type="submit" size="sm" disabled={!martenQuickNote.trim()}>
                    Gửi Marten
                  </Button>
                </form>
              </PopoverContent>
            </Popover>

            <Button
              size="sm"
              disabled={busy}
              onClick={handleDynamicReplan}
              title="Tự động sắp xếp lại các việc còn lại mà không đè lên thói quen"
            >
              <StaticIcon name="sparkle" size={14} />
              <span>Sắp xếp lại lịch{overdueBlocks.length > 0 ? ` (${overdueBlocks.length})` : ''}</span>
            </Button>
          </div>
        }
      />

      {error && (
        <div className="border-b border-border px-5 py-2.5">
          <ErrorMessage message={error} retry={load} />
        </div>
      )}

      {lastAppliedId && (
        <div
          role="status"
          aria-atomic="true"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-primary/[0.06] px-5 py-2 text-[13px]"
        >
          <span className="font-medium">Đã áp dụng đề xuất lịch mới.</span>
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => void handleUndoApplied(lastAppliedId)}>
            <StaticIcon name="undo" size={13} />
            <span>Hoàn tác</span>
          </Button>
        </div>
      )}

      {pendingChangeSet && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-5 py-2 text-[13px]">
          <div className="min-w-0">
            <strong className="font-medium text-foreground">
              Đề xuất lịch mới ({pendingChangeSet.plan.scheduleBlocksToReplace.length} khối):
            </strong>{' '}
            <span className="text-xs text-muted-foreground">{pendingChangeSet.userPrompt.slice(0, 70)}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              aria-pressed={showDiffPreview}
              onClick={() => setShowDiffPreview(v => !v)}
            >
              {showDiffPreview ? 'Ẩn xem trước' : 'Xem trước'}
            </Button>
            <Button size="sm" disabled={busy} onClick={() => void handleApprovePending(pendingChangeSet.id)}>
              <StaticIcon name="check" size={13} />
              <span>Áp dụng đề xuất</span>
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <p role="status" className="p-5 text-[13px] text-muted-foreground">
          Đang tải thời gian biểu…
        </p>
      ) : (
        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_310px]">
          {/* Left 68%: Single Unified Scrollable 24h Calendar Grid with Sticky Header */}
          <div className="flex min-h-0 min-w-0 flex-col overflow-hidden">
            <div
              ref={scrollContainerRef}
              className="min-h-0 flex-1 overflow-auto max-h-[calc(100dvh-160px)] lg:max-h-none"
            >
              {calendarMode === 'week' && (
                <div className="sticky top-0 z-30 grid min-w-[680px] grid-cols-[56px_repeat(7,minmax(90px,1fr))] border-b border-border bg-card/95 backdrop-blur-xs">
                  <div className="flex h-8 items-center justify-center border-r border-border text-[11px] font-medium text-muted-foreground">
                    Giờ
                  </div>
                  {weekDays.map(dayStr => (
                    <div
                      key={dayStr}
                      className={cn(
                        'flex h-8 items-center justify-center border-l border-border/70 first:border-l-0 font-mono text-[11px] font-medium tabular-nums',
                        dayStr === selectedDate ? 'bg-primary/8 text-primary' : 'text-muted-foreground',
                      )}
                    >
                      {dayStr.slice(5)}
                    </div>
                  ))}
                </div>
              )}

              {isTwoLaneDiff && (
                <div className="sticky top-0 z-30 grid grid-cols-[56px_minmax(0,1fr)_minmax(0,1fr)] border-b border-border bg-card/95 text-[11px] font-medium backdrop-blur-xs">
                  <div className="flex h-8 items-center justify-center border-r border-border text-muted-foreground">Giờ</div>
                  <div className="flex h-8 items-center justify-between border-r border-border/70 px-3 text-muted-foreground">
                    <span>Lịch hiện tại ({blocks.filter(b => b.startAt.slice(0, 10) === selectedDate).length})</span>
                  </div>
                  <div className="flex h-8 items-center justify-between border-l border-border/70 px-3 text-primary">
                    <span>
                      Đề xuất mới (+
                      {pendingChangeSet?.plan.scheduleBlocksToReplace.filter(b => b.startAt.slice(0, 10) === selectedDate).length ?? 0}{' '}
                      khối)
                    </span>
                  </div>
                </div>
              )}

              <div
                className={cn(
                  'grid',
                  calendarMode === 'week'
                    ? 'min-w-[680px] grid-cols-[56px_repeat(7,minmax(90px,1fr))]'
                    : isTwoLaneDiff
                      ? 'grid-cols-[56px_minmax(0,1fr)_minmax(0,1fr)]'
                      : 'grid-cols-[56px_minmax(0,1fr)]',
                )}
              >
                {/* 24h Hour Gutter */}
                <div className="relative border-r border-border bg-muted/15" style={{ height: `${GRID_HOURS.length * HOUR_HEIGHT}px` }}>
                  {GRID_HOURS.map((hour, idx) => (
                    <span
                      key={hour}
                      className="absolute right-2 -translate-y-1/2 font-mono text-[11px] text-muted-foreground tabular-nums first:translate-y-1"
                      style={{ top: `${idx * HOUR_HEIGHT}px` }}
                    >
                      {String(hour).padStart(2, '0')}:00
                    </span>
                  ))}
                </div>

                {/* Day / Two-Lane Diff / Week Columns */}
                {isTwoLaneDiff ? (
                  <>
                    {renderCalendarLane(selectedDate, 'current_only')}
                    {renderCalendarLane(selectedDate, 'proposed_only')}
                  </>
                ) : (
                  weekDays.map(dayStr => renderCalendarLane(dayStr, 'combined'))
                )}
              </div>
            </div>
          </div>

          {/* Right 32%: Quick-Add + Flat Backlog List + Protected Habit Summary */}
          <aside
            className="flex min-h-0 min-w-0 flex-col overflow-y-auto border-t border-border lg:border-t-0 lg:border-l"
            aria-label="Thói quen bảo vệ và đầu việc"
          >
            <form onSubmit={handleQuickAddItem} className="flex items-center gap-1.5 border-b border-border p-3">
              <Input
                value={quickTaskTitle}
                onChange={e => setQuickTaskTitle(e.target.value)}
                placeholder="+ Thêm nhanh việc trong ngày..."
                aria-label="Thêm nhanh việc trong ngày"
                maxLength={160}
                disabled={busy}
              />
              <Button type="submit" variant="secondary" size="sm" disabled={busy || !quickTaskTitle.trim()}>
                Thêm
              </Button>
            </form>

            {habitSlots.length > 0 && (
              <div className="border-b border-border px-4 py-3">
                <h2 className="m-0 mb-2 text-xs font-medium text-muted-foreground">Khung bảo vệ thói quen</h2>
                <div className="flex flex-wrap gap-1.5" aria-label="Khung giờ bảo vệ của thói quen">
                  {habitSlots.map(slot => (
                    <Badge key={slot.id} variant={slot.rigidity === 'hard' ? 'chestnut' : 'outline'}>
                      <StaticIcon name="shield" size={11} />
                      <span>
                        {slot.preferredStartTime ?? '--:--'} ({slot.durationMinutes}p)
                      </span>
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between border-b border-border bg-muted/20 px-4 py-2">
              <h2 className="m-0 text-xs font-medium text-muted-foreground">Đầu việc ({items.length})</h2>
              {items.length > 0 && (
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {doneCount}/{items.length} · {totalMinutes}p
                </span>
              )}
            </div>

            {items.length === 0 ? (
              <div className="flex flex-col items-start gap-2 p-4 text-[13px] text-muted-foreground">
                <MartenMeadowCluster />
                <p className="m-0">
                  Chưa có đầu việc thủ công nào cho ngày này. Nhập nhanh ở ô trên hoặc bấm &ldquo;+ Thêm khối lịch&rdquo;.
                </p>
              </div>
            ) : (
              <ul className="m-0 list-none divide-y divide-border/60 p-0">
                {items.map(item => (
                  <li
                    key={item.id}
                    data-status={item.status}
                    className="group flex min-h-11 items-center justify-between gap-2 px-4 py-2 text-sm transition-colors hover:bg-muted/40"
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                      <Checkbox
                        checked={item.status === 'done'}
                        disabled={busy}
                        onCheckedChange={() => void handleStatus(item, item.status === 'done' ? 'todo' : 'done')}
                        aria-label={`Hoàn thành ${item.title}`}
                      />
                      <span
                        className={cn(
                          'truncate font-medium',
                          item.status === 'done' ? 'line-through text-muted-foreground' : 'text-foreground',
                        )}
                      >
                        {item.title}
                      </span>
                    </label>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {item.durationMinutes}p
                      </span>
                      {item.status !== 'done' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          aria-label={`Bắt đầu ${item.title}`}
                          disabled={busy}
                          onClick={() => void handleStartFocus(item.title, item.durationMinutes, item)}
                        >
                          <StaticIcon name="play" size={12} />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-destructive"
                        aria-label={`Xóa ${item.title}`}
                        disabled={busy}
                        onClick={() => void handleDeleteItem(item.id)}
                      >
                        <AnimatedActionIcon name="trash2" size={13} />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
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
                  { value: 'high', label: 'Cao' },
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
