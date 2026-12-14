import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import type { HabitFrequency, HabitRigidity, HabitSlot, HabitWithStats } from '@pyneath/contracts';
import { createHabit, deleteHabit, listHabits, toggleHabitLog } from '../../shared/api/clients/habits';
import { listHabitSlots, upsertHabitSlot } from '../../shared/api/clients/projects';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { CalendarHeatmap, type HeatmapDatum, type HeatmapLevel } from '../../shared/components/heatmap/CalendarHeatmap';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import {
  AppSelect,
  Badge,
  Button,
  Card,
  Dialog,
  ErrorMessage,
  Input,
  Label,
  Textarea,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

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
  const habitTitleId = useId();
  const habitDescId = useId();
  const habitFreqId = useId();
  const habitTargetId = useId();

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
        preferredStartTime: slotStart,
        durationMinutes: slotDuration,
        rigidity: slotRigidity,
        daysOfWeek: slotDays,
      });
      setSlotsByHabit(prev => ({ ...prev, [habitId]: slot }));
      setEditingHabitId(null);
      onNotice?.('Đã lưu khung giờ bảo vệ thói quen.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được khung giờ thói quen.');
    } finally {
      setBusy(false);
    }
  }

  const completedTodayCount = useMemo(
    () => habits.filter(h => h.completedToday).length,
    [habits],
  );

  const selectedHeatmapHabit = useMemo(
    () => habits.find(h => h.id === selectedHeatmapHabitId) ?? null,
    [habits, selectedHeatmapHabitId],
  );

  const heatmapData = useMemo<HeatmapDatum[]>(() => {
    if (selectedHeatmapHabit) {
      return selectedHeatmapHabit.recentDates.map(date => ({
        date,
        value: 1,
        detail: `Đã hoàn thành "${selectedHeatmapHabit.title}"`,
      }));
    }
    const countsByDate = new Map<string, number>();
    for (const h of habits) {
      for (const date of h.recentDates) {
        countsByDate.set(date, (countsByDate.get(date) ?? 0) + 1);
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
    <section className="grid w-full min-w-0 gap-4" aria-labelledby="habits-heading">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex items-center gap-2.5">
          <h1 id="habits-heading" className="m-0 text-2xl font-bold tracking-tight">
            Thói quen
          </h1>
          <Badge variant="secondary">
            Đã xong {completedTodayCount}/{habits.length} hôm nay
          </Badge>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>+ Thói quen mới</Button>
      </header>

      <ErrorMessage message={error} retry={load} />

      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Đang tải thói quen…
        </p>
      ) : habits.length === 0 ? (
        <Card className="flex items-center gap-3.5 p-5">
          <MartenMascot size="sm" pose="happy" />
          <div>
            <strong className="text-sm font-semibold">Chưa có thói quen nào được theo dõi.</strong>
            <p className="mt-1 mb-0 text-xs text-muted-foreground">
              Bắt đầu với 1–2 thói quen nhỏ và đặt khung giờ cố định để lịch làm việc luôn chừa chỗ cho bạn nghỉ ngơi.
            </p>
          </div>
        </Card>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)] lg:gap-0">
          <div className="grid min-w-0 gap-3 lg:pr-8">
            <h2 className="m-0 text-lg font-bold">Check-in hôm nay</h2>
            <ul className="m-0 grid gap-2.5 list-none p-0">
              {habits.map(habit => {
                const slot = slotsByHabit[habit.id];
                const isEditingSlot = editingHabitId === habit.id;
                return (
                  <li
                    key={habit.id}
                    className="grid gap-3 rounded-2xl border border-border bg-card/65 p-4 transition-colors hover:bg-card"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="grid min-w-0 flex-1 basis-52 gap-1.5">
                        <strong className="text-sm font-semibold text-foreground">{habit.title}</strong>
                        {habit.description && <span className="text-xs text-muted-foreground">{habit.description}</span>}
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <Badge variant={habit.currentStreak > 0 ? 'chestnut' : 'secondary'}>
                            <StaticIcon name="flame" size={12} />
                            <span>Chuỗi: {habit.currentStreak} ngày</span>
                          </Badge>
                          <Badge variant="outline">Kỷ lục: {habit.bestStreak} ngày</Badge>
                          <span>Mục tiêu: {habit.targetPerWeek} ngày/tuần</span>
                          {slot?.preferredStartTime && (
                            <Badge variant="outline">
                              <StaticIcon name="shield" size={12} />
                              <span>
                                {slot.preferredStartTime} ({slot.durationMinutes}p ·{' '}
                                {slot.rigidity === 'hard' ? 'Cố định' : 'Linh hoạt'})
                              </span>
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant={habit.completedToday ? 'secondary' : 'default'}
                          size="sm"
                          aria-pressed={habit.completedToday}
                          disabled={busy}
                          onClick={() => void handleToggleToday(habit)}
                        >
                          <AnimatedActionIcon name="checkBox" size={16} active={habit.completedToday} />
                          <span>{habit.completedToday ? 'Đã hoàn thành' : 'Đánh dấu xong'}</span>
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-expanded={isEditingSlot}
                          onClick={() => openSlotEditor(habit.id)}
                        >
                          <StaticIcon name="clock" size={15} />
                          <span>Khung giờ</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={`Xóa thói quen ${habit.title}`}
                          disabled={busy}
                          onClick={() => setConfirmDelete(habit)}
                        >
                          <AnimatedActionIcon name="trash2" size={15} />
                        </Button>
                      </div>
                    </div>

                    {isEditingSlot && (
                      <form
                        className="grid gap-3 rounded-xl border border-border bg-background p-3.5"
                        onSubmit={e => void handleSaveSlot(e, habit.id)}
                      >
                        <div className="grid gap-3 sm:grid-cols-3">
                          <div className="grid gap-1.5">
                            <Label htmlFor={`slot-start-${habit.id}`}>Giờ ưu tiên</Label>
                            <Input
                              id={`slot-start-${habit.id}`}
                              type="time"
                              value={slotStart}
                              onChange={e => setSlotStart(e.target.value)}
                              required
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label htmlFor={`slot-dur-${habit.id}`}>Thời lượng (phút)</Label>
                            <Input
                              id={`slot-dur-${habit.id}`}
                              type="number"
                              min={5}
                              max={240}
                              step={5}
                              value={slotDuration}
                              onChange={e => setSlotDuration(Math.max(5, Number(e.target.value) || 30))}
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label htmlFor={`slot-rig-${habit.id}`}>Mức ưu tiên khung giờ</Label>
                            <AppSelect
                              id={`slot-rig-${habit.id}`}
                              value={slotRigidity}
                              onValueChange={val => setSlotRigidity(val as HabitRigidity)}
                              options={[
                                { value: 'hard', label: 'Khung giờ cố định' },
                                { value: 'soft', label: 'Linh hoạt' },
                              ]}
                            />
                          </div>
                        </div>

                        <div>
                          <span className="text-xs text-muted-foreground">Các ngày áp dụng:</span>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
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
                                  className={cn(
                                    'min-h-8 min-w-10 rounded-lg border px-2 text-xs font-semibold transition-colors cursor-pointer',
                                    active
                                      ? 'border-primary bg-primary text-primary-foreground'
                                      : 'border-border bg-card text-foreground hover:bg-secondary',
                                  )}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <Button type="submit" size="sm" disabled={busy || slotDays.length === 0}>
                            Lưu khung giờ
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => setEditingHabitId(null)}>
                            Hủy
                          </Button>
                        </div>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <aside
            className="grid min-w-0 gap-4 border-t border-border pt-5 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0"
            aria-label="Nhịp duy trì thói quen"
          >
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
                <AppSelect
                  ariaLabel="Lọc thói quen trên bản đồ nhiệt"
                  value={selectedHeatmapHabit ? selectedHeatmapHabit.id : 'all'}
                  onValueChange={setSelectedHeatmapHabitId}
                  className="h-8 min-w-[170px] text-xs"
                  options={[
                    { value: 'all', label: `Tất cả thói quen (${habits.length})` },
                    ...habits.map(h => ({ value: h.id, label: h.title })),
                  ]}
                />
              }
            />

            <div className="grid grid-cols-2 gap-3">
              <Card className="grid gap-1 p-4">
                <span className="text-xs text-muted-foreground">Kỷ lục dài nhất</span>
                <strong className="text-xl font-bold tabular-nums">{longestStreak} ngày</strong>
              </Card>
              <Card className="grid gap-1 p-4">
                <span className="text-xs text-muted-foreground">Tổng lượt duy trì</span>
                <strong className="text-xl font-bold tabular-nums">{totalLoggedDays} lượt</strong>
              </Card>
            </div>
          </aside>
        </div>
      )}

      {createDialogOpen && (
        <Dialog title="Thêm thói quen mới" onClose={() => !busy && setCreateDialogOpen(false)}>
          <form className="grid gap-3.5" onSubmit={handleCreate}>
            <div className="grid gap-1.5">
              <Label htmlFor={habitTitleId}>Tên thói quen</Label>
              <Input
                id={habitTitleId}
                autoFocus
                required
                maxLength={120}
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Ví dụ: Đọc 10 trang sách mỗi tối"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={habitDescId}>Mô tả ngắn (tùy chọn)</Label>
              <Textarea
                id={habitDescId}
                rows={2}
                maxLength={400}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Thời điểm hoặc ghi chú nhỏ..."
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor={habitFreqId}>Tần suất</Label>
                <AppSelect
                  id={habitFreqId}
                  value={frequency}
                  onValueChange={val => {
                    const next = val as HabitFrequency;
                    setFrequency(next);
                    setTargetPerWeek(next === 'daily' ? 7 : 3);
                  }}
                  options={[
                    { value: 'daily', label: 'Hằng ngày' },
                    { value: 'weekly', label: 'Theo tuần' },
                  ]}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={habitTargetId}>Mục tiêu (ngày/tuần)</Label>
                <Input
                  id={habitTargetId}
                  type="number"
                  min={1}
                  max={7}
                  value={targetPerWeek}
                  onChange={e => setTargetPerWeek(Math.max(1, Math.min(7, Number(e.target.value) || 1)))}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" disabled={busy} onClick={() => setCreateDialogOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={busy || !title.trim()}>
                {busy ? 'Đang lưu…' : 'Tạo thói quen'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {confirmDelete && (
        <Dialog title={`Xóa thói quen "${confirmDelete.title}"?`} onClose={() => !busy && setConfirmDelete(null)}>
          <p className="m-0 text-sm text-muted-foreground">
            Toàn bộ lịch sử chuỗi ngày và khung giờ gắn với thói quen này sẽ bị xóa.
          </p>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" disabled={busy} onClick={() => setConfirmDelete(null)}>
              Giữ lại
            </Button>
            <Button
              variant="destructive"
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
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
