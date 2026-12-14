import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { HabitFrequency, HabitRigidity, HabitSlot, HabitWithStats } from '@pyneath/contracts';
import { createHabit, deleteHabit, listHabits, toggleHabitLog } from '../../shared/api/clients/habits';
import { listHabitSlots, upsertHabitSlot } from '../../shared/api/clients/projects';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { CalendarHeatmap, type HeatmapDatum, type HeatmapLevel } from '../../shared/components/heatmap/CalendarHeatmap';
import { Dialog, ErrorMessage } from '../../shared/components/ui';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import './habits.css';

const todayKey = () => new Date().toISOString().slice(0, 10);

const DOW_LABELS: Array<{ day: number; label: string }> = [
  { day: 1, label: 'T2' },
  { day: 2, label: 'T3' },
  { day: 3, label: 'T4' },
  { day: 4, label: 'T5' },
  { day: 5, label: 'T6' },
  { day: 6, label: 'T7' },
  { day: 0, label: 'CN' },
];

export function HabitsView({ onNotice }: { onNotice?: (text: string) => void } = {}) {
  const today = todayKey();
  const [habits, setHabits] = useState<HabitWithStats[]>([]);
  const [slotsByHabit, setSlotsByHabit] = useState<Record<string, HabitSlot>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [selectedHeatmapHabitId, setSelectedHeatmapHabitId] = useState<string>('all');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [frequency, setFrequency] = useState<HabitFrequency>('daily');
  const [targetPerWeek, setTargetPerWeek] = useState(7);

  // Protected Slot editor state
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [slotStart, setSlotStart] = useState('07:00');
  const [slotDuration, setSlotDuration] = useState(30);
  const [slotRigidity, setSlotRigidity] = useState<HabitRigidity>('hard');
  const [slotDays, setSlotDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [confirmDelete, setConfirmDelete] = useState<HabitWithStats | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [habRes, slotRes] = await Promise.all([listHabits(today), listHabitSlots()]);
      setHabits(Array.isArray(habRes.habits) ? habRes.habits : []);
      const map: Record<string, HabitSlot> = {};
      for (const s of Array.isArray(slotRes.slots) ? slotRes.slots : []) map[s.habitId] = s;
      setSlotsByHabit(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa tải được danh sách thói quen.');
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const { habit } = await createHabit(
        {
          title: title.trim(),
          description: description.trim() || null,
          frequency,
          targetPerWeek,
        },
        today,
      );
      setHabits(prev => [...prev, habit]);
      setTitle('');
      setDescription('');
      setCreateDialogOpen(false);
      onNotice?.(`Đã tạo thói quen "${habit.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo thói quen mới.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleToday(habit: HabitWithStats) {
    setBusy(true);
    setError('');
    try {
      await toggleHabitLog(habit.id, { logDate: today, completed: !habit.completedToday });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleHeatmapDate(habit: HabitWithStats, logDate: string) {
    if (busy) return;
    const wasCompleted = habit.recentDates.includes(logDate);
    setBusy(true);
    setError('');
    try {
      await toggleHabitLog(habit.id, { logDate, completed: !wasCompleted });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật check-in cho ngày đã chọn.');
    } finally {
      setBusy(false);
    }
  }

  function openSlotEditor(habitId: string) {
    if (editingHabitId === habitId) {
      setEditingHabitId(null);
      return;
    }
    const existing = slotsByHabit[habitId];
    setSlotStart(existing?.preferredStartTime ?? '07:00');
    setSlotDuration(existing?.durationMinutes ?? 30);
    setSlotRigidity(existing?.rigidity ?? 'hard');
    setSlotDays(existing?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6]);
    setEditingHabitId(habitId);
  }

  async function handleSaveSlot(event: FormEvent, habitId: string) {
    event.preventDefault();
    if (busy || slotDays.length === 0) return;
    setBusy(true);
    setError('');
    try {
      const { slot } = await upsertHabitSlot({
        habitId,
        preferredStartTime: slotStart || null,
        durationMinutes: slotDuration,
        rigidity: slotRigidity,
        daysOfWeek: slotDays,
      });
      setSlotsByHabit(prev => ({ ...prev, [habitId]: slot }));
      setEditingHabitId(null);
      onNotice?.('Đã lưu khung giờ bảo vệ cho thói quen.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu khung giờ.');
    } finally {
      setBusy(false);
    }
  }

  const completedTodayCount = habits.filter(h => h.completedToday).length;

  const selectedHeatmapHabit = useMemo(
    () => (selectedHeatmapHabitId === 'all' ? null : habits.find(h => h.id === selectedHeatmapHabitId) ?? null),
    [habits, selectedHeatmapHabitId],
  );

  const heatmapData = useMemo<HeatmapDatum[]>(() => {
    if (selectedHeatmapHabit) {
      return selectedHeatmapHabit.recentDates.map(date => ({
        date,
        value: 1,
        detail: 'Đã hoàn thành · Nhấn để bỏ đánh dấu',
      }));
    }
    const countsByDate = new Map<string, number>();
    for (const h of habits) {
      for (const d of h.recentDates) {
        countsByDate.set(d, (countsByDate.get(d) ?? 0) + 1);
      }
    }
    const total = Math.max(1, habits.length);
    return Array.from(countsByDate.entries()).map(([date, count]) => ({
      date,
      value: count,
      detail: `Hoàn thành ${count}/${total} thói quen`,
    }));
  }, [habits, selectedHeatmapHabit]);

  const heatmapEmptyDetail = useCallback(
    () =>
      selectedHeatmapHabit
        ? 'Chưa thực hiện · Nhấn để đánh dấu bù'
        : `Hoàn thành 0/${Math.max(1, habits.length)} thói quen`,
    [selectedHeatmapHabit, habits.length],
  );

  const habitLevelForValue = useCallback(
    (val: number): HeatmapLevel => {
      if (selectedHeatmapHabit) return val > 0 ? 4 : 0;
      if (val <= 0) return 0;
      const ratio = val / Math.max(1, habits.length);
      if (ratio <= 0.34) return 1;
      if (ratio <= 0.67) return 2;
      if (ratio < 1) return 3;
      return 4;
    },
    [selectedHeatmapHabit, habits.length],
  );

  const totalLoggedDays = useMemo(
    () => habits.reduce((sum, h) => sum + h.recentDates.length, 0),
    [habits],
  );
  const longestStreak = useMemo(
    () => habits.reduce((max, h) => Math.max(max, h.bestStreak), 0),
    [habits],
  );

  return (
    <section className="habits-page" aria-labelledby="habits-heading">
      <header className="desk-header-bar">
        <div className="workspace-compact-title">
          <h1 id="habits-heading">Thói quen</h1>
          <span className="compact-metric-pill">
            Đã xong {completedTodayCount}/{habits.length} hôm nay
          </span>
        </div>
        <button type="button" className="primary" onClick={() => setCreateDialogOpen(true)}>
          + Thói quen mới
        </button>
      </header>

      <ErrorMessage message={error} retry={load} />

      {loading ? (
        <p role="status">Đang tải thói quen…</p>
      ) : habits.length === 0 ? (
        <div className="planner-empty">
          <MartenMascot size="sm" pose="happy" />
          <div>
            <strong>Chưa có thói quen nào được theo dõi.</strong>
            <p className="field-hint" style={{ margin: '4px 0 0' }}>
              Bắt đầu với 1–2 thói quen nhỏ và đặt khung giờ cố định để lịch làm việc luôn chừa chỗ cho bạn nghỉ ngơi.
            </p>
          </div>
        </div>
      ) : (
        <div className="desk-spread desk-spread--equal">
          <div className="desk-page-left">
            <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Check-in hôm nay</h2>
            <ul className="habits-list">
              {habits.map(habit => {
                const slot = slotsByHabit[habit.id];
                const isEditingSlot = editingHabitId === habit.id;
                return (
                  <li key={habit.id} className="habit-row">
                    <div className="habit-row__top">
                      <div className="habit-row__info">
                        <strong>{habit.title}</strong>
                        {habit.description && <span className="field-hint">{habit.description}</span>}
                        <div className="habit-row__meta">
                          <span className={`habit-streak-pill${habit.currentStreak > 0 ? ' is-lit' : ''}`}>
                            <StaticIcon name="flame" size={13} />
                            <span>Chuỗi: {habit.currentStreak} ngày</span>
                          </span>
                          <span className="habit-streak-pill">Kỷ lục: {habit.bestStreak} ngày</span>
                          <span>Mục tiêu: {habit.targetPerWeek} ngày/tuần</span>
                          {slot?.preferredStartTime && (
                            <span className="habit-streak-pill">
                              <StaticIcon name="shield" size={13} />{' '}
                              {slot.preferredStartTime} ({slot.durationMinutes}p · {slot.rigidity === 'hard' ? 'Cố định' : 'Linh hoạt'})
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="habit-row__actions">
                        <button
                          type="button"
                          className={habit.completedToday ? 'secondary' : 'primary'}
                          aria-pressed={habit.completedToday}
                          disabled={busy}
                          onClick={() => void handleToggleToday(habit)}
                        >
                          <AnimatedActionIcon name="checkBox" size={18} active={habit.completedToday} />
                          <span>{habit.completedToday ? 'Đã hoàn thành' : 'Đánh dấu xong'}</span>
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          aria-expanded={isEditingSlot}
                          onClick={() => openSlotEditor(habit.id)}
                        >
                          <StaticIcon name="clock" size={16} />
                          <span>Khung giờ</span>
                        </button>
                        <button
                          type="button"
                          className="text-action"
                          aria-label={`Xóa thói quen ${habit.title}`}
                          disabled={busy}
                          onClick={() => setConfirmDelete(habit)}
                        >
                          <AnimatedActionIcon name="trash2" size={16} />
                        </button>
                      </div>
                    </div>

                    {isEditingSlot && (
                      <form className="habit-slot-editor" onSubmit={e => void handleSaveSlot(e, habit.id)}>
                        <div className="habit-slot-grid">
                          <label>
                            Giờ ưu tiên
                            <input type="time" value={slotStart} onChange={e => setSlotStart(e.target.value)} required />
                          </label>
                          <label>
                            Thời lượng (phút)
                            <input
                              type="number"
                              min={5}
                              max={240}
                              step={5}
                              value={slotDuration}
                              onChange={e => setSlotDuration(Math.max(5, Number(e.target.value) || 30))}
                            />
                          </label>
                          <label>
                            Mức ưu tiên khung giờ
                            <select
                              value={slotRigidity}
                              onChange={e => setSlotRigidity(e.target.value as HabitRigidity)}
                            >
                              <option value="hard">Khung giờ cố định (không xếp việc đè lên)</option>
                              <option value="soft">Linh hoạt (ưu tiên giữ nếu đủ chỗ)</option>
                            </select>
                          </label>
                        </div>

                        <div>
                          <span className="field-hint">Các ngày áp dụng:</span>
                          <div className="habit-dow-pills" style={{ marginTop: '6px' }}>
                            {DOW_LABELS.map(({ day, label }) => {
                              const active = slotDays.includes(day);
                              return (
                                <button
                                  key={day}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() =>
                                    setSlotDays(prev =>
                                      active ? prev.filter(d => d !== day) : [...prev, day],
                                    )
                                  }
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button type="submit" className="primary" disabled={busy || slotDays.length === 0}>
                            Lưu khung giờ
                          </button>
                          <button type="button" className="secondary" onClick={() => setEditingHabitId(null)}>
                            Hủy
                          </button>
                        </div>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <aside className="desk-page-right" aria-label="Nhịp duy trì thói quen">
            <CalendarHeatmap
              title="Nhịp duy trì thói quen"
              subtitle={
                selectedHeatmapHabit
                  ? `Đang lọc "${selectedHeatmapHabit.title}" — nhấn ô ngày để đánh dấu bù`
                  : 'Chọn 1 thói quen để check-in bù trực tiếp trên từng ngày'
              }
              todayKey={today}
              data={heatmapData}
              defaultWeeks={16}
              levelForValue={habitLevelForValue}
              emptyDetailForDate={heatmapEmptyDetail}
              interactive={Boolean(selectedHeatmapHabit)}
              busy={busy}
              onToggleDate={
                selectedHeatmapHabit ? date => void handleToggleHeatmapDate(selectedHeatmapHabit, date) : undefined
              }
              headerExtra={
                <select
                  aria-label="Lọc thói quen trên bản đồ nhiệt"
                  value={selectedHeatmapHabit ? selectedHeatmapHabit.id : 'all'}
                  onChange={e => setSelectedHeatmapHabitId(e.target.value)}
                >
                  <option value="all">Tất cả thói quen ({habits.length})</option>
                  {habits.map(h => (
                    <option key={h.id} value={h.id}>
                      {h.title}
                    </option>
                  ))}
                </select>
              }
            />

            <div className="habits-streak-summary">
              <div>
                <span>Kỷ lục dài nhất</span>
                <strong>{longestStreak} ngày</strong>
              </div>
              <div>
                <span>Tổng lượt duy trì</span>
                <strong>{totalLoggedDays} lượt</strong>
              </div>
            </div>
          </aside>
        </div>
      )}

      {createDialogOpen && (
        <Dialog title="Thêm thói quen mới" onClose={() => !busy && setCreateDialogOpen(false)}>
          <form className="habits-form" onSubmit={handleCreate}>
            <label>
              Tên thói quen
              <input
                autoFocus
                required
                maxLength={120}
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Ví dụ: Đọc 10 trang sách mỗi tối"
              />
            </label>
            <label>
              Mô tả ngắn (tùy chọn)
              <textarea
                rows={2}
                maxLength={400}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Thời điểm hoặc ghi chú nhỏ..."
              />
            </label>
            <label>
              Tần suất
              <select
                value={frequency}
                onChange={e => {
                  const next = e.target.value as HabitFrequency;
                  setFrequency(next);
                  setTargetPerWeek(next === 'daily' ? 7 : 3);
                }}
              >
                <option value="daily">Hằng ngày</option>
                <option value="weekly">Theo tuần</option>
              </select>
            </label>
            <label>
              Mục tiêu (ngày/tuần)
              <input
                type="number"
                min={1}
                max={7}
                value={targetPerWeek}
                onChange={e => setTargetPerWeek(Math.max(1, Math.min(7, Number(e.target.value) || 1)))}
              />
            </label>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button type="button" className="secondary" disabled={busy} onClick={() => setCreateDialogOpen(false)}>
                Hủy
              </button>
              <button type="submit" className="primary" disabled={busy || !title.trim()}>
                {busy ? 'Đang lưu…' : 'Tạo thói quen'}
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {confirmDelete && (
        <Dialog title={`Xóa thói quen "${confirmDelete.title}"?`} onClose={() => !busy && setConfirmDelete(null)}>
          <p>Toàn bộ lịch sử chuỗi ngày và khung giờ gắn với thói quen này sẽ bị xóa.</p>
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() => {
                void (async () => {
                  setBusy(true);
                  try {
                    await deleteHabit(confirmDelete.id);
                    setHabits(prev => prev.filter(h => h.id !== confirmDelete.id));
                    onNotice?.(`Đã xóa thói quen "${confirmDelete.title}".`);
                    setConfirmDelete(null);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Không xóa được thói quen.');
                  } finally {
                    setBusy(false);
                  }
                })();
              }}
            >
              Xóa thói quen
            </button>
            <button type="button" className="secondary" disabled={busy} onClick={() => setConfirmDelete(null)}>
              Giữ lại
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
