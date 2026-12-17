import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import { m } from 'motion/react';
import type { HabitFrequency, HabitRigidity, HabitSlot, HabitWithStats } from '@pyneath/contracts';
import { createHabit, deleteHabit, listHabits, toggleHabitLog } from '../../shared/api/clients/habits';
import { listHabitSlots, upsertHabitSlot } from '../../shared/api/clients/projects';
import { HabitMeadowStrip, MartenMeadowCluster } from '../../shared/components/botanical/PineGrassAccents';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { CalendarHeatmap, type HeatmapDatum, type HeatmapLevel } from '../../shared/components/heatmap/CalendarHeatmap';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import {
  AppSelect,
  Badge,
  Button,
  Card,
  Dialog,
  ErrorMessage,
  Input,
  Label,
  Sheet,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { UI_SPRING } from '../../shared/lib/motion';

const todayKey = () => new Date().toISOString().slice(0, 10);

function shiftIsoDate(dateStr: string, offsetDays: number): string {
  const base = new Date(`${dateStr}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + offsetDays);
  return base.toISOString().slice(0, 10);
}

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

  // Right Side-Drawer state for Habit Protection Slot & Delete
  const [inspectedHabitId, setInspectedHabitId] = useState<string | null>(null);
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

  const recent7Days = useMemo(() => {
    const weekdayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    return Array.from({ length: 7 }, (_, i) => {
      const dateStr = shiftIsoDate(today, i - 6);
      const dt = new Date(`${dateStr}T00:00:00.000Z`);
      return {
        dateStr,
        weekday: weekdayNames[dt.getUTCDay()],
        shortDate: `${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}`,
        isToday: dateStr === today,
      };
    });
  }, [today]);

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

  async function handleToggleDate(habit: HabitWithStats, logDate: string) {
    if (busy) return;
    const wasCompleted = logDate === today ? habit.completedToday : habit.recentDates.includes(logDate);
    setBusy(true);
    setError('');
    try {
      await toggleHabitLog(habit.id, { logDate, completed: !wasCompleted });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật check-in thói quen.');
    } finally {
      setBusy(false);
    }
  }

  function openHabitSheet(habitId: string) {
    const existing = slotsByHabit[habitId];
    setSlotStart(existing?.preferredStartTime ?? '07:00');
    setSlotDuration(existing?.durationMinutes ?? 30);
    setSlotRigidity(existing?.rigidity ?? 'hard');
    setSlotDays(existing?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6]);
    setInspectedHabitId(habitId);
  }

  async function handleSaveSlot(event: FormEvent) {
    event.preventDefault();
    if (!inspectedHabitId || busy || slotDays.length === 0) return;
    setBusy(true);
    setError('');
    try {
      const { slot } = await upsertHabitSlot({
        habitId: inspectedHabitId,
        preferredStartTime: slotStart,
        durationMinutes: slotDuration,
        rigidity: slotRigidity,
        daysOfWeek: slotDays,
      });
      setSlotsByHabit(prev => ({ ...prev, [inspectedHabitId]: slot }));
      setInspectedHabitId(null);
      onNotice?.('Đã lưu khung giờ bảo vệ thói quen.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được khung giờ thói quen.');
    } finally {
      setBusy(false);
    }
  }

  const completedTodayCount = useMemo(() => habits.filter(h => h.completedToday).length, [habits]);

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

  const totalLoggedDays = useMemo(() => habits.reduce((sum, h) => sum + h.recentDates.length, 0), [habits]);
  const longestStreak = useMemo(() => habits.reduce((max, h) => Math.max(max, h.bestStreak), 0), [habits]);
  const protectedCount = useMemo(() => Object.keys(slotsByHabit).length, [slotsByHabit]);
  const inspectedHabit = habits.find(h => h.id === inspectedHabitId) ?? null;

  const meadowDays = useMemo(
    () =>
      recent7Days.map(day => {
        const done = habits.filter(h => (day.isToday ? h.completedToday : h.recentDates.includes(day.dateStr))).length;
        return {
          dateStr: day.dateStr,
          label: day.weekday,
          ratio: habits.length > 0 ? done / habits.length : 0,
          isToday: day.isToday,
        };
      }),
    [habits, recent7Days],
  );

  return (
    <section className="flex flex-1 flex-col min-w-0" aria-labelledby="habits-heading">
      <WorkspaceHeader
        icon="habits"
        title="Thói quen"
        headingId="habits-heading"
        guide={{
          summary: 'Theo dõi nhịp duy trì thói quen hằng ngày qua bản đồ nhiệt và khóa khung giờ cố định để lịch làm việc không đè lên thời gian nghỉ.',
          steps: [
            'Bấm + Thói quen mới để tạo thói quen kèm giờ ưu tiên.',
            'Tick hoàn thành mỗi ngày hoặc bấm trực tiếp vào ô trên bản đồ nhiệt để bổ sung ngày cũ.',
            'Các khung giờ đã khóa sẽ luôn được Marten chừa trống khi sắp lịch.',
          ],
          tip: 'Mẹo: Dùng ô lọc trên bản đồ nhiệt để soi riêng từng thói quen trong 3 hoặc 6 tháng.',
        }}
        badge={
          <Badge variant="secondary">
            Đã xong {completedTodayCount}/{habits.length} hôm nay
          </Badge>
        }
        actions={
          <Button size="sm" onClick={() => setCreateDialogOpen(true)}>
            + Thói quen mới
          </Button>
        }
      />

      {error && (
        <div className="border-b border-border px-5 py-2.5">
          <ErrorMessage message={error} retry={load} />
        </div>
      )}

      {loading ? (
        <p role="status" className="p-5 text-[13px] text-muted-foreground">
          Đang tải thói quen…
        </p>
      ) : habits.length === 0 ? (
        <div className="mx-auto my-5 flex w-full max-w-[1360px] items-center gap-4 rounded-[2px] border border-dashed border-border p-6">
          <div className="flex flex-col items-center">
            <MartenMascot size="sm" pose="happy" />
            <MartenMeadowCluster className="-mt-1.5" />
          </div>
          <div>
            <strong className="text-sm font-semibold">Chưa có thói quen nào được theo dõi.</strong>
            <p className="mt-1 mb-0 text-[13px] text-muted-foreground">
              Bắt đầu với 1–2 thói quen nhỏ và đặt khung giờ cố định để lịch làm việc luôn chừa chỗ cho bạn nghỉ ngơi.
            </p>
          </div>
        </div>
      ) : (
        <div className="mx-auto grid w-full min-w-0 max-w-[1360px] gap-6 px-4 py-5 sm:px-6">
          {/* Top Section: Living 7-Day Meadow + Check-in Matrix */}
          <div className="grid gap-2.5">
            <HabitMeadowStrip days={meadowDays} />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="m-0 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Ma trận duy trì 7 ngày
              </h2>
              <span className="text-xs text-muted-foreground">
                Bấm vào tên thói quen để cấu hình khung giờ bảo vệ
              </span>
            </div>

            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Thói quen</TableHead>
                  <TableHead>Khung bảo vệ</TableHead>
                  <TableHead className="text-right">Chuỗi</TableHead>
                  {recent7Days.map(day => (
                    <TableHead key={day.dateStr} className="w-11 px-1.5 text-center">
                      <span className={cn('block text-[10px]', day.isToday && 'font-semibold text-primary')}>
                        {day.weekday}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums">{day.shortDate}</span>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {habits.map(habit => {
                  const slot = slotsByHabit[habit.id];
                  return (
                    <TableRow key={habit.id}>
                      <TableCell className="min-w-[180px]">
                        <button
                          type="button"
                          onClick={() => openHabitSheet(habit.id)}
                          className="grid text-left transition-colors hover:text-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 rounded"
                        >
                          <span className="text-sm font-medium text-foreground">{habit.title}</span>
                          {habit.description && (
                            <span className="truncate text-[11px] text-muted-foreground max-w-[260px]">
                              {habit.description}
                            </span>
                          )}
                        </button>
                      </TableCell>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => openHabitSheet(habit.id)}
                          className="inline-flex items-center gap-1 rounded-[2px] border border-border px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                        >
                          <StaticIcon name="shield" size={11} />
                          <span className="font-mono tabular-nums">
                            {slot?.preferredStartTime
                              ? `${slot.preferredStartTime} · ${slot.durationMinutes}p`
                              : 'Đặt khung giờ'}
                          </span>
                        </button>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        <span className="inline-flex items-center gap-1 font-medium text-foreground">
                          <StaticIcon name="flame" size={12} className="text-chestnut" />
                          {habit.currentStreak}
                        </span>
                      </TableCell>
                      {recent7Days.map(day => {
                        const checked = day.isToday
                          ? habit.completedToday
                          : habit.recentDates.includes(day.dateStr);
                        return (
                          <TableCell key={day.dateStr} className="px-1.5 text-center">
                            <m.button
                              type="button"
                              whileTap={{ scale: 0.88 }}
                              transition={UI_SPRING}
                              aria-label={`Đánh dấu ${habit.title} ngày ${day.shortDate}`}
                              aria-pressed={checked}
                              disabled={busy}
                              onClick={() => void handleToggleDate(habit, day.dateStr)}
                              className={cn(
                                'inline-flex h-6 w-6 items-center justify-center rounded-[2px] border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                                checked
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-border bg-background text-transparent hover:border-foreground/30',
                              )}
                            >
                              <m.span
                                initial={false}
                                animate={{ scale: checked ? 1 : 0.65, opacity: checked ? 1 : 0 }}
                                transition={UI_SPRING}
                                className="inline-flex items-center justify-center"
                              >
                                <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                              </m.span>
                            </m.button>
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Bottom Section: Summary Strip + Full-Width Habit Heatmap */}
          <div className="grid gap-4">
            <div className="grid grid-cols-3 divide-x divide-border rounded-[2px] border border-border bg-background">
              <div className="px-4 py-3">
                <span className="block text-xs text-muted-foreground">Hoàn thành hôm nay</span>
                <strong className="font-mono text-lg font-semibold tabular-nums">
                  {completedTodayCount}/{habits.length}
                </strong>
              </div>
              <div className="px-4 py-3">
                <span className="block text-xs text-muted-foreground">Kỷ lục dài nhất</span>
                <strong className="font-mono text-lg font-semibold tabular-nums">{longestStreak} ngày</strong>
              </div>
              <div className="px-4 py-3">
                <span className="block text-xs text-muted-foreground">Tổng lượt · Bảo vệ</span>
                <strong className="font-mono text-lg font-semibold tabular-nums">
                  {totalLoggedDays} · {protectedCount} khung
                </strong>
              </div>
            </div>

            <Card className="p-4">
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
                  selectedHeatmapHabit ? date => void handleToggleDate(selectedHeatmapHabit, date) : undefined
                }
                headerExtra={
                  <AppSelect
                    ariaLabel="Lọc thói quen trên bản đồ nhiệt"
                    value={selectedHeatmapHabit ? selectedHeatmapHabit.id : 'all'}
                    onValueChange={setSelectedHeatmapHabitId}
                    className="h-8 min-w-[180px] text-xs"
                    options={[
                      { value: 'all', label: `Tất cả thói quen (${habits.length})` },
                      ...habits.map(h => ({ value: h.id, label: h.title })),
                    ]}
                  />
                }
              />
            </Card>
          </div>
        </div>
      )}

      {/* Right Side-Drawer: Configure Habit Protection Slot or Delete */}
      <Sheet
        open={Boolean(inspectedHabit)}
        onClose={() => !busy && setInspectedHabitId(null)}
        title={inspectedHabit ? inspectedHabit.title : 'Cấu hình thói quen'}
        description="Thiết lập khung giờ bảo vệ để lịch tự động luôn chừa chỗ cố định cho thói quen này"
      >
        {inspectedHabit && (
          <form onSubmit={handleSaveSlot} className="grid gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="sheet-slot-start">Giờ ưu tiên</Label>
                <Input
                  id="sheet-slot-start"
                  type="time"
                  value={slotStart}
                  onChange={e => setSlotStart(e.target.value)}
                  required
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="sheet-slot-dur">Thời lượng (phút)</Label>
                <Input
                  id="sheet-slot-dur"
                  type="number"
                  min={5}
                  max={240}
                  step={5}
                  value={slotDuration}
                  onChange={e => setSlotDuration(Math.max(5, Number(e.target.value) || 30))}
                />
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="sheet-slot-rig">Mức ưu tiên khung giờ</Label>
              <AppSelect
                id="sheet-slot-rig"
                value={slotRigidity}
                onValueChange={val => setSlotRigidity(val as HabitRigidity)}
                options={[
                  { value: 'hard', label: 'Khung giờ cố định (không cho AI chèn việc)' },
                  { value: 'soft', label: 'Linh hoạt (ưu tiên giữ, có thể dời nhẹ)' },
                ]}
              />
            </div>

            <div className="grid gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">Các ngày áp dụng:</span>
              <div className="flex flex-wrap gap-1.5">
                {DOW_LABELS.map(({ day, label }) => {
                  const active = slotDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setSlotDays(prev => (active ? prev.filter(d => d !== day) : [...prev, day]))
                      }
                      className={cn(
                        'inline-flex h-8 min-w-9 items-center justify-center rounded-[2px] border px-2 text-xs font-medium transition-colors cursor-pointer',
                        active
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-background text-foreground hover:bg-muted',
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={busy}
                onClick={() => {
                  const target = inspectedHabit;
                  setInspectedHabitId(null);
                  setConfirmDelete(target);
                }}
              >
                Xóa thói quen
              </Button>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => setInspectedHabitId(null)}>
                  Hủy
                </Button>
                <Button type="submit" size="sm" disabled={busy || slotDays.length === 0}>
                  Lưu khung giờ
                </Button>
              </div>
            </div>
          </form>
        )}
      </Sheet>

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
          <p className="m-0 text-xs text-muted-foreground">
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
