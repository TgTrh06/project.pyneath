import { startTransition, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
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
import { ErrorMessage } from '../../shared/components/ui';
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
      setError(err instanceof Error ? err.message : 'Chưa tải được lịch Time-block.');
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
      : 'Sắp xếp lại toàn bộ công việc còn mở trong chân trời hiện tại.';
    setReplanHandoff({
      prompt: `Tái lập lịch động (Dynamic Re-plan) từ mốc hiện tại ${selectedDate} ${nowTime} UTC do trễ tiến độ. ${detail} Hãy chạy CP-SAT tìm lịch tối ưu mới và giữ nguyên tuyệt đối các khung giờ Thói quen bảo vệ cứng.`,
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
      onNotice('Đã duyệt gói Plan Diff CP-SAT vào lịch trình.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể duyệt Plan Diff.');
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
      onNotice('Đã hoàn tác (Undo) lịch trình về trạng thái trước đó.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể hoàn tác Plan Diff.');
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
      onNotice(`Đã mở phiên Focus cho "${titleText}".`);
      onSession(session.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể bắt đầu phiên Focus.');
      setBusy(false);
    }
  }

  const weekDays = useMemo(() => {
    if (calendarMode === 'day') return [selectedDate];
    return Array.from({ length: 7 }, (_, idx) => addDaysIso(selectedDate, idx));
  }, [calendarMode, selectedDate]);

  return (
    <section className="planner-page" aria-labelledby="planner-heading">
      <div className="planner-header">
        <div>
          <p className="eyebrow">LỊCH TIME-BLOCK &amp; PLAN DIFF</p>
          <h1 id="planner-heading">Time-block Calendar</h1>
          <p className="field-hint">
            Hiển thị khối lịch cố định, lịch tối ưu OR-Tools CP-SAT, khung giờ bảo vệ Habit và chế độ xem trước Plan Diff.
          </p>
        </div>

        <div className="planner-header-controls">
          <div className="planner-mode-tabs" role="tablist" aria-label="Chế độ xem lịch">
            <button
              type="button"
              role="tab"
              aria-selected={calendarMode === 'day'}
              onClick={() => startTransition(() => setCalendarMode('day'))}
            >
              Ngày
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={calendarMode === 'week'}
              onClick={() => startTransition(() => setCalendarMode('week'))}
            >
              7 ngày
            </button>
          </div>
          <label>
            Từ ngày
            <input type="date" value={selectedDate} onChange={e => setSelectedDate(e.target.value)} />
          </label>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={handleDynamicReplan}
            title="Chuyển toàn bộ việc dang dở hoặc trễ lịch sang Multi-Agent CP-SAT để tính lại lịch mới"
          >
            <StaticIcon name="sparkle" size={16} />
            <span>
              Re-plan khi trễ lịch{overdueBlocks.length > 0 ? ` (${overdueBlocks.length})` : ''}
            </span>
          </button>
        </div>
      </div>

      <ErrorMessage message={error} retry={load} />

      {lastAppliedId && (
        <div className="plan-diff-banner" role="status" aria-atomic="true">
          <span>Đã áp dụng lịch CP-SAT vào cơ sở dữ liệu thành công.</span>
          <button type="button" className="secondary" disabled={busy} onClick={() => void handleUndoApplied(lastAppliedId)}>
            <StaticIcon name="undo" size={16} />
            <span>Hoàn tác (Undo)</span>
          </button>
        </div>
      )}

      {pendingChangeSet && (
        <div className="plan-diff-banner">
          <div>
            <strong>Có gói Plan Diff chờ duyệt: "{pendingChangeSet.userPrompt.slice(0, 80)}"</strong>
            <p className="field-hint" style={{ margin: '4px 0 0' }}>
              Đề xuất {pendingChangeSet.plan.scheduleBlocksToReplace.length} khối lịch CP-SAT ({pendingChangeSet.plan.criticPassed ? 'Critic đã kiểm chứng 100%' : 'Có điều chỉnh'}).
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button
              type="button"
              className="secondary"
              aria-pressed={showDiffPreview}
              onClick={() => setShowDiffPreview(v => !v)}
            >
              {showDiffPreview ? 'Ẩn Plan Diff' : 'Xem trước Plan Diff'}
            </button>
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => void handleApprovePending(pendingChangeSet.id)}
            >
              <StaticIcon name="check" size={16} />
              <span>Duyệt áp dụng ngay</span>
            </button>
          </div>
        </div>
      )}

      <div className="planner-grid">
        <div className="planner-card">
          <h2 style={{ margin: 0 }}>Thêm Time-block mới</h2>
          <form className="planner-form" onSubmit={handleCreate}>
            <label>
              Tên việc / Khối lịch
              <input
                required
                maxLength={160}
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Ví dụ: Code module phân tích dữ liệu"
              />
            </label>
            <label>
              Ghi chú (tùy chọn)
              <textarea
                rows={2}
                maxLength={1000}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Mục tiêu cụ thể trong khối giờ này..."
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
              <span>Khóa cố định (CP-SAT không được dời)</span>
            </label>
            <button type="submit" className="primary" disabled={busy || !title.trim()}>
              {busy ? 'Đang lưu…' : 'Thêm vào lịch'}
            </button>
          </form>
        </div>

        <div className="planner-card">
          <div className="planner-toolbar">
            <h2 style={{ margin: 0 }}>
              {calendarMode === 'week' ? `Lịch tuần (${rangeStartDate} → ${rangeEndDate})` : `Lịch ngày ${selectedDate}`}
            </h2>
            <span className="field-hint">
              {blocks.length} khối Time-block · {doneCount}/{items.length} việc xong ({totalMinutes}p)
            </span>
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
                    Habit {slot.preferredStartTime ?? '--:--'} ({slot.durationMinutes}p ·{' '}
                    {slot.rigidity === 'hard' ? 'Cứng' : 'Linh hoạt'})
                  </span>
                </span>
              ))}
            </div>
          )}

          {loading ? (
            <p role="status">Đang tải lịch trình…</p>
          ) : (
            <>
              <div className={calendarMode === 'week' ? 'schedule-week-grid' : 'schedule-blocks-grid'}>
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
                        <span className="field-hint">Chưa có khối thời gian.</span>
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
                                      <AnimatedActionIcon name="lock" size={13} active /> Đã khóa
                                    </span>
                                  )}
                                  <span className="planner-badge">
                                    {blk.source === 'cpsat' ? 'OR-Tools CP-SAT' : 'Thủ công'}
                                  </span>
                                  {willBeReplaced && <span className="planner-badge">Sẽ thay thế</span>}
                                </div>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                  <button
                                    type="button"
                                    className="secondary"
                                    disabled={busy}
                                    onClick={() => void handleStartFocus(blk.title, durMins)}
                                  >
                                    <StaticIcon name="play" size={14} />
                                    <span>Focus</span>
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
                                Đề xuất mới (Plan Diff): {prop.rationale}
                              </p>
                            </article>
                          ))}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              <h3 style={{ margin: '10px 0 0', fontSize: '.98rem' }}>Đầu việc trong ngày ({items.length})</h3>
              {items.length === 0 ? (
                <div className="planner-empty">
                  <MartenMascot size="sm" pose="idle" />
                  <div>
                    <strong>Chưa có đầu việc thủ công nào cho khoảng thời gian này.</strong>
                    <p className="field-hint" style={{ margin: '4px 0 0' }}>
                      Thêm khối giờ bên trái hoặc nhờ Multi-Agent Studio tự xếp lịch theo Task DAG.
                    </p>
                  </div>
                </div>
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
                            <span>Bắt đầu Focus</span>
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
            </>
          )}
        </div>
      </div>
    </section>
  );
}
