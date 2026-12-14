import { startTransition, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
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
import { Dialog, ErrorMessage } from '../../shared/components/ui';
import { setReplanHandoff } from '../assistance/public-api';
import './planner.css';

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

  const totalMinutes = useMemo(
    () => items.reduce((sum, item) => sum + item.durationMinutes, 0),
    [items],
  );
  const doneCount = useMemo(
    () => items.filter(item => item.status === 'done').length,
    [items],
  );
  const unfinishedItems = useMemo(
    () => items.filter(item => item.status !== 'done'),
    [items],
  );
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
    if (onNavigate) {
      onNavigate('assistant');
    } else {
      location.hash = 'assistant';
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

  return (
    <section className="planner-page" aria-labelledby="planner-heading">
      <header className="desk-header-bar">
        <div className="workspace-compact-title">
          <h1 id="planner-heading">Lịch ngày</h1>
          <span className="compact-metric-pill">{blocks.length} khối lịch</span>
        </div>

        <div className="planner-header-controls">
          <div className="planner-mode-tabs" role="tablist" aria-label="Chế độ xem lịch">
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
                >
                  {selected && (
                    <m.span
                      layoutId="planner-mode-pill"
                      className="planner-mode-tabs__pill"
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="planner-mode-tabs__label">{modeItem.label}</span>
                </button>
              );
            })}
          </div>
          <label className="planner-date-picker">
            <span className="sr-only">Chọn ngày</span>
            <input type="date" aria-label="Chọn ngày xem lịch" value={selectedDate} onChange={e => setSelectedDate(e.target.value)} />
          </label>
          <button type="button" className="secondary" disabled={busy} onClick={() => setAddDialogOpen(true)}>
            + Thêm khối lịch
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={handleDynamicReplan}
            title="Tự động sắp xếp lại các việc còn lại bằng OR-Tools CP-SAT"
          >
            <StaticIcon name="sparkle" size={16} />
            <span>
              Sắp xếp lại lịch{overdueBlocks.length > 0 ? ` (${overdueBlocks.length})` : ''}
            </span>
          </button>
        </div>
      </header>

      <ErrorMessage message={error} retry={load} />

      {lastAppliedId && (
        <div className="plan-diff-banner" role="status" aria-atomic="true">
          <span>Đã áp dụng đề xuất lịch mới.</span>
          <button type="button" className="secondary" disabled={busy} onClick={() => void handleUndoApplied(lastAppliedId)}>
            <StaticIcon name="undo" size={16} />
            <span>Hoàn tác</span>
          </button>
        </div>
      )}

      {pendingChangeSet && (
        <div className="plan-diff-banner">
          <div>
            <strong>Có đề xuất lịch mới chờ áp dụng: "{pendingChangeSet.userPrompt.slice(0, 80)}"</strong>
            <p className="field-hint" style={{ margin: '4px 0 0' }}>
              Đề xuất {pendingChangeSet.plan.scheduleBlocksToReplace.length} khối lịch không trùng thói quen.
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button
              type="button"
              className="secondary"
              aria-pressed={showDiffPreview}
              onClick={() => setShowDiffPreview(v => !v)}
            >
              {showDiffPreview ? 'Ẩn xem trước' : 'Xem trước thay đổi'}
            </button>
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => void handleApprovePending(pendingChangeSet.id)}
            >
              <StaticIcon name="check" size={16} />
              <span>Áp dụng ngay</span>
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <p role="status">Đang tải lịch trình…</p>
      ) : calendarMode === 'week' ? (
        <div className="planner-week-surface">
          <div className="planner-toolbar">
            <h2 style={{ margin: 0 }}>Tuần {rangeStartDate} → {rangeEndDate}</h2>
            {items.length > 0 && (
              <span className="field-hint">
                Hoàn thành {doneCount}/{items.length} việc ({totalMinutes} phút)
              </span>
            )}
          </div>

          {habitSlots.length > 0 && (
            <div className="habit-band-list" aria-label="Khung giờ bảo vệ của thói quen">
              {habitSlots.map(slot => (
                <span
                  key={slot.id}
                  className={`habit-band-pill${slot.rigidity === 'soft' ? ' habit-band-pill--soft' : ''}`}
                >
                  <StaticIcon name="shield" size={14} />
                  <span>
                    Thói quen bảo vệ {slot.preferredStartTime ?? '--:--'} ({slot.durationMinutes}p ·{' '}
                    {slot.rigidity === 'hard' ? 'Cố định' : 'Linh hoạt'})
                  </span>
                </span>
              ))}
            </div>
          )}

          <div className="schedule-week-grid">
            {weekDays.map(dayStr => {
              const dayBlocks = blocks.filter(b => b.startAt.slice(0, 10) === dayStr);
              const diffProposed =
                pendingChangeSet && showDiffPreview
                  ? pendingChangeSet.plan.scheduleBlocksToReplace.filter(b => b.startAt.slice(0, 10) === dayStr)
                  : [];
              return (
                <div key={dayStr} className="schedule-day-col">
                  <div className="schedule-day-head">{dayStr}</div>
                  {dayBlocks.length === 0 && diffProposed.length === 0 ? (
                    <span className="field-hint">Chưa có khối giờ.</span>
                  ) : (
                    <>
                      {dayBlocks.map(blk => {
                        const willBeReplaced = Boolean(pendingChangeSet && showDiffPreview && !blk.locked);
                        const cls = willBeReplaced
                          ? 'schedule-block-card schedule-block-card--diff-remove'
                          : blk.locked
                            ? 'schedule-block-card schedule-block-card--locked'
                            : blk.source === 'cpsat'
                              ? 'schedule-block-card schedule-block-card--cpsat'
                              : 'schedule-block-card';
                        const durMins = Math.max(
                          5,
                          Math.round((Date.parse(blk.endAt) - Date.parse(blk.startAt)) / 60000),
                        );
                        return (
                          <article key={blk.id} className={cls}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                              <strong>{blk.title}</strong>
                              <span className="planner-badge">
                                {blk.startAt.slice(11, 16)}–{blk.endAt.slice(11, 16)}
                              </span>
                            </div>
                            <div className="planner-badges">
                              {blk.locked && (
                                <span className="planner-badge">
                                  <AnimatedActionIcon name="lock" size={13} active /> Cố định
                                </span>
                              )}
                              <span
                                className="planner-badge"
                                title={blk.source === 'cpsat' ? 'Tối ưu tự động bằng OR-Tools CP-SAT' : undefined}
                              >
                                {blk.source === 'cpsat' ? 'Gợi ý lịch' : 'Tự thêm'}
                              </span>
                              {willBeReplaced && <span className="planner-badge">Sẽ cập nhật</span>}
                            </div>
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button
                                type="button"
                                className="secondary"
                                disabled={busy}
                                onClick={() => void handleStartFocus(blk.title, durMins)}
                              >
                                <StaticIcon name="play" size={14} />
                                <span>Bắt đầu</span>
                              </button>
                              <button
                                type="button"
                                className="text-action"
                                aria-label={`Xóa khối ${blk.title}`}
                                disabled={busy}
                                onClick={() => void handleDeleteBlock(blk.id)}
                              >
                                <AnimatedActionIcon name="trash2" size={15} />
                              </button>
                            </div>
                          </article>
                        );
                      })}

                      {diffProposed.map((prop, idx) => (
                        <article
                          key={`diff-${prop.taskTempId}-${prop.startAt}-${idx}`}
                          className="schedule-block-card schedule-block-card--diff-add"
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                            <strong>+ {prop.title}</strong>
                            <span className="planner-badge">
                              {prop.startAt.slice(11, 16)}–{prop.endAt.slice(11, 16)}
                            </span>
                          </div>
                          <p className="field-hint" style={{ margin: 0 }}>
                            Đề xuất mới: {prop.rationale}
                          </p>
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
        <div className="desk-spread">
          <div className="desk-page-left">
            <div className="planner-toolbar">
              <h2 style={{ margin: 0 }}>Khối thời gian · {selectedDate}</h2>
              <span className="field-hint">{blocks.length} khối</span>
            </div>

            {(() => {
              const dayBlocks = blocks.filter(b => b.startAt.slice(0, 10) === selectedDate);
              const diffProposed =
                pendingChangeSet && showDiffPreview
                  ? pendingChangeSet.plan.scheduleBlocksToReplace.filter(b => b.startAt.slice(0, 10) === selectedDate)
                  : [];
              if (dayBlocks.length === 0 && diffProposed.length === 0) {
                return (
                  <div className="planner-empty">
                    <MartenMascot size="sm" pose="idle" />
                    <div>
                      <strong>Lịch trình ngày {selectedDate} đang trống.</strong>
                      <p className="field-hint" style={{ margin: '4px 0 0' }}>
                        Bấm "+ Thêm khối lịch" hoặc nhờ Marten tự động xếp lịch theo dự án của bạn.
                      </p>
                    </div>
                  </div>
                );
              }
              return (
                <div className="schedule-blocks-grid">
                  {dayBlocks.map(blk => {
                    const willBeReplaced = Boolean(pendingChangeSet && showDiffPreview && !blk.locked);
                    const cls = willBeReplaced
                      ? 'schedule-block-card schedule-block-card--diff-remove'
                      : blk.locked
                        ? 'schedule-block-card schedule-block-card--locked'
                        : blk.source === 'cpsat'
                          ? 'schedule-block-card schedule-block-card--cpsat'
                          : 'schedule-block-card';
                    const durMins = Math.max(
                      5,
                      Math.round((Date.parse(blk.endAt) - Date.parse(blk.startAt)) / 60000),
                    );
                    return (
                      <article key={blk.id} className={cls}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                          <strong>{blk.title}</strong>
                          <span className="planner-badge">
                            {blk.startAt.slice(11, 16)}–{blk.endAt.slice(11, 16)}
                          </span>
                        </div>
                        <div className="planner-badges">
                          {blk.locked && (
                            <span className="planner-badge">
                              <AnimatedActionIcon name="lock" size={13} active /> Cố định
                            </span>
                          )}
                          <span
                            className="planner-badge"
                            title={blk.source === 'cpsat' ? 'Tối ưu tự động bằng OR-Tools CP-SAT' : undefined}
                          >
                            {blk.source === 'cpsat' ? 'Gợi ý lịch' : 'Tự thêm'}
                          </span>
                          {willBeReplaced && <span className="planner-badge">Sẽ cập nhật</span>}
                        </div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            type="button"
                            className="secondary"
                            disabled={busy}
                            onClick={() => void handleStartFocus(blk.title, durMins)}
                          >
                            <StaticIcon name="play" size={14} />
                            <span>Bắt đầu</span>
                          </button>
                          <button
                            type="button"
                            className="text-action"
                            aria-label={`Xóa khối ${blk.title}`}
                            disabled={busy}
                            onClick={() => void handleDeleteBlock(blk.id)}
                          >
                            <AnimatedActionIcon name="trash2" size={15} />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                  {diffProposed.map((prop, idx) => (
                    <article
                      key={`diff-${prop.taskTempId}-${prop.startAt}-${idx}`}
                      className="schedule-block-card schedule-block-card--diff-add"
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <strong>+ {prop.title}</strong>
                        <span className="planner-badge">
                          {prop.startAt.slice(11, 16)}–{prop.endAt.slice(11, 16)}
                        </span>
                      </div>
                      <p className="field-hint" style={{ margin: 0 }}>
                        Đề xuất mới: {prop.rationale}
                      </p>
                    </article>
                  ))}
                </div>
              );
            })()}
          </div>

          <aside className="desk-page-right" aria-label="Thói quen bảo vệ và đầu việc">
            {habitSlots.length > 0 && (
              <div className="planner-right-section">
                <h2 style={{ margin: 0, fontSize: '1.02rem' }}>Khung giờ thói quen được giữ chỗ</h2>
                <div className="habit-band-list" aria-label="Khung giờ bảo vệ của thói quen">
                  {habitSlots.map(slot => (
                    <span
                      key={slot.id}
                      className={`habit-band-pill${slot.rigidity === 'soft' ? ' habit-band-pill--soft' : ''}`}
                    >
                      <StaticIcon name="shield" size={14} />
                      <span>
                        {slot.preferredStartTime ?? '--:--'} ({slot.durationMinutes}p ·{' '}
                        {slot.rigidity === 'hard' ? 'Cố định' : 'Linh hoạt'})
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="planner-right-section">
              <div className="planner-toolbar">
                <h2 style={{ margin: 0, fontSize: '1.02rem' }}>Đầu việc trong ngày ({items.length})</h2>
                {items.length > 0 && (
                  <span className="field-hint">
                    Xong {doneCount}/{items.length} ({totalMinutes}p)
                  </span>
                )}
              </div>
              {items.length === 0 ? (
                <p className="field-hint" style={{ margin: 0 }}>
                  Chưa có đầu việc thủ công nào cho ngày này. Nhấn "+ Thêm khối lịch" để tạo nhanh hoặc mở Trợ lý Marten để lên lịch tự động.
                </p>
              ) : (
                <ul className="planner-list">
                  {items.map(item => (
                    <li key={item.id} className="planner-item" data-status={item.status}>
                      <div className="planner-item__top">
                        <span className="planner-item__title">{item.title}</span>
                        <div className="planner-badges">
                          {item.startTime && <span className="planner-badge">{item.startTime}</span>}
                          <span className="planner-badge">{item.durationMinutes} phút</span>
                          <span className={`planner-badge planner-badge--${item.priority}`}>
                            {priorityLabel[item.priority]}
                          </span>
                          <span className="planner-badge">{statusLabel[item.status]}</span>
                        </div>
                      </div>
                      {item.description && (
                        <p className="field-hint" style={{ margin: 0 }}>
                          {item.description}
                        </p>
                      )}
                      <div className="planner-item__actions">
                        {item.status !== 'done' && (
                          <button
                            type="button"
                            className="primary"
                            disabled={busy}
                            onClick={() => void handleStartFocus(item.title, item.durationMinutes, item)}
                          >
                            <StaticIcon name="play" size={15} />
                            <span>Bắt đầu</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy}
                          onClick={() => void handleStatus(item, item.status === 'done' ? 'todo' : 'done')}
                        >
                          {item.status === 'done' ? 'Mở lại' : 'Đánh dấu xong'}
                        </button>
                        <button
                          type="button"
                          className="text-action"
                          aria-label={`Xóa ${item.title}`}
                          disabled={busy}
                          onClick={() => void handleDeleteItem(item.id)}
                        >
                          <AnimatedActionIcon name="trash2" size={16} />
                        </button>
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
          <form className="planner-form" onSubmit={handleCreate}>
            <label>
              Tên việc / Khối lịch
              <input
                autoFocus
                required
                maxLength={160}
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Ví dụ: Hoàn thiện bản báo cáo tuần"
              />
            </label>
            <label>
              Ghi chú (tùy chọn)
              <textarea
                rows={2}
                maxLength={1000}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Mục tiêu cụ thể trong khoảng thời gian này..."
              />
            </label>
            <div className="planner-form-row">
              <label>
                Giờ bắt đầu
                <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} />
              </label>
              <label>
                Thời lượng (phút)
                <input
                  type="number"
                  min={5}
                  max={480}
                  step={5}
                  value={durationMinutes}
                  onChange={e => setDurationMinutes(Number(e.target.value) || 25)}
                />
              </label>
            </div>
            <label>
              Mức ưu tiên
              <select value={priority} onChange={e => setPriority(e.target.value as PlannerPriority)}>
                <option value="low">Thấp</option>
                <option value="medium">Vừa</option>
                <option value="high">Ưu tiên cao</option>
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={lockBlock}
                onChange={e => setLockBlock(e.target.checked)}
                style={{ width: '18px', minHeight: '18px', margin: 0 }}
              />
              <span>Giữ cố định giờ này</span>
            </label>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button type="button" className="secondary" disabled={busy} onClick={() => setAddDialogOpen(false)}>
                Hủy
              </button>
              <button type="submit" className="primary" disabled={busy || !title.trim()}>
                {busy ? 'Đang lưu…' : 'Thêm vào lịch'}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </section>
  );
}
