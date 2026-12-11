import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { HabitFrequency, HabitRigidity, HabitSlot, HabitWithStats } from '@pyneath/contracts';
import { createHabit, deleteHabit, listHabits, toggleHabitLog } from '../../shared/api/clients/habits';
import { listHabitSlots, upsertHabitSlot } from '../../shared/api/clients/projects';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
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

export function HabitsView() {
  const today = todayKey();
  const [habits, setHabits] = useState<HabitWithStats[]>([]);
  const [slotsByHabit, setSlotsByHabit] = useState<Record<string, HabitSlot>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
      setHabits(habRes.habits);
      const map: Record<string, HabitSlot> = {};
      for (const s of slotRes.slots) map[s.habitId] = s;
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
      setError(err instanceof Error ? err.message : 'Không thể cập nhật check-in.');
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu khung giờ bảo vệ CP-SAT.');
    } finally {
      setBusy(false);
    }
  }

  const completedTodayCount = habits.filter(h => h.completedToday).length;

  return (
    <section className="habits-page" aria-labelledby="habits-heading">
      <div>
        <p className="eyebrow">DUY TRÌ NHỊP ĐỘ &amp; KHUNG BẢO VỆ CP-SAT</p>
        <h1 id="habits-heading">Habit Tracker</h1>
        <p className="field-hint">
          Theo dõi thói quen hằng ngày và khóa khung giờ bảo vệ để bộ giải CP-SAT không xếp công việc đè lên · Hôm nay: {completedTodayCount}/{habits.length} hoàn thành.
        </p>
      </div>

      <ErrorMessage message={error} retry={load} />

      <div className="habits-grid">
        <div className="habits-card">
          <h2>Thêm thói quen</h2>
          <form className="habits-form" onSubmit={handleCreate}>
            <label>
              Tên thói quen
              <input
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
                placeholder="Điều kiện hoặc thời điểm thực hiện..."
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
            <button type="submit" className="primary" disabled={busy || !title.trim()}>
              {busy ? 'Đang lưu…' : 'Tạo thói quen'}
            </button>
          </form>
        </div>

        <div className="habits-card">
          <h2>Danh sách thói quen ({today})</h2>
          {loading ? (
            <p role="status">Đang tải thói quen…</p>
          ) : habits.length === 0 ? (
            <div className="planner-empty">
              <MartenMascot size="sm" pose="happy" />
              <div>
                <strong>Chưa có thói quen nào được theo dõi.</strong>
                <p className="field-hint" style={{ margin: '4px 0 0' }}>
                  Bắt đầu với 1–2 thói quen nhỏ và cấu hình khung bảo vệ cho bộ giải lịch.
                </p>
              </div>
            </div>
          ) : (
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
                          <span className="habit-streak-pill">Chuỗi: {habit.currentStreak} ngày</span>
                          <span className="habit-streak-pill">Kỷ lục: {habit.bestStreak} ngày</span>
                          <span>Mục tiêu: {habit.targetPerWeek} ngày/tuần</span>
                          {slot?.preferredStartTime && (
                            <span className="habit-streak-pill">
                              <StaticIcon name="shield" size={13} />{' '}
                              {slot.preferredStartTime} ({slot.durationMinutes}p · {slot.rigidity === 'hard' ? 'Cứng' : 'Linh hoạt'})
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
                          <span>{habit.completedToday ? 'Đã hoàn thành' : 'Check-in hôm nay'}</span>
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
                            Giờ ưu tiên (UTC/Địa phương)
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
                            Độ ưu tiên ràng buộc
                            <select
                              value={slotRigidity}
                              onChange={e => setSlotRigidity(e.target.value as HabitRigidity)}
                            >
                              <option value="hard">Cứng (CP-SAT cấm xếp đè)</option>
                              <option value="soft">Linh hoạt (Ưu tiên giữ nếu đủ chỗ)</option>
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
                            Lưu khung bảo vệ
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
          )}
        </div>
      </div>

      {confirmDelete && (
        <Dialog title={`Xóa thói quen "${confirmDelete.title}"?`} onClose={() => !busy && setConfirmDelete(null)}>
          <p>Toàn bộ lịch sử chuỗi ngày và khung giờ bảo vệ gắn với thói quen này sẽ bị xóa.</p>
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
