import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { m } from 'motion/react';
import type {
  HabitSlot,
  HabitWithStats,
  PomodoroTelemetry,
  ScheduleBlock,
  TaskCategory,
  TaskNode,
} from '@pyneath/contracts';
import { getReturnState, startSolo } from '../../shared/api/clients/focus';
import { listHabits, toggleHabitLog } from '../../shared/api/clients/habits';
import { getProfile, updateProfile } from '../../shared/api/clients/profile';
import {
  listHabitSlots,
  listProjects,
  listScheduleBlocks,
  listTasks,
  listTelemetry,
} from '../../shared/api/clients/projects';
import { deleteSeed, putSeed } from '../../shared/api/clients/seed';
import { ApiRequestError } from '../../shared/api/transport';
import { newRequestKey, stableRequestKey } from '../../shared/api/requestKey';
import { useResource } from '../../shared/api/useResource';
import { draftOwner, writePrivateDraft } from '../../shared/auth/privateDrafts';
import { usePrivateDraft } from '../../shared/auth/usePrivateDraft';
import {
  BotanicalGreetingStrip,
  PixelCornerTicks,
  PixelGrassCtaAccent,
} from '../../shared/components/botanical/PineGrassAccents';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DurationPicker,
  ErrorMessage,
  Input,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Textarea,
  type Duration,
} from '../../shared/components/ui';
import { clearActiveFocusSession, setActiveFocusSession } from '../../shared/focus/activeSessionStore';
import { cn } from '../../shared/lib/cn';
import { deviceTimezone, validTimezone } from '../../shared/time';
import { setReplanHandoff } from '../assistance/public-api';
import { MorningBriefingCard } from './MorningBriefingCard';
import { QuickStartCard } from './QuickStartCard';
import { PresetFocus } from './PresetFocus';
import { StartHelp } from './StartHelp';

const todayKey = () => new Date().toISOString().slice(0, 10);

const loadReturn = async () => {
  const [state, profile] = await Promise.all([getReturnState(), getProfile()]);
  return { ...state, timezone: profile.profile?.timezone ?? deviceTimezone() };
};

export function ReturnView({
  onSession,
  onNavigate,
  onNotice,
}: {
  onSession: (id: string) => void;
  onNavigate: (view: string) => void;
  onNotice: (text: string) => void;
}) {
  const resource = useResource(loadReturn);
  const state = resource.data;
  const intentionId = useId();
  const seedEditId = useId();
  const timezoneId = useId();

  const [intention, setIntention, clearIntention] = usePrivateDraft('return:intention', '', { persist: true });
  const [duration, setDuration, clearDuration] = usePrivateDraft<Duration>('return:duration', 25, { persist: true });
  const [, setEditing, clearEditing] = usePrivateDraft('return:editing', false, { persist: true });
  const [startRequest, setStartRequest, clearStartRequest] = usePrivateDraft<{ payload: string; key: string } | null>(
    'return:start-request',
    null,
    { persist: true },
  );
  const [seedDraft, setSeedDraft, clearSeedDraft] = usePrivateDraft('return:seed-replacement', '', { persist: true });
  const [editingSeed, setEditingSeed, clearEditingSeed] = usePrivateDraft('return:editing-seed', false, { persist: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [timezone, setTimezone] = useState(deviceTimezone);
  const input = useRef<HTMLInputElement>(null);
  const seedEditTrigger = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const [todayTasks, setTodayTasks] = useState<TaskNode[]>([]);
  const [hasProjects, setHasProjects] = useState(true);
  const [todayBlocks, setTodayBlocks] = useState<ScheduleBlock[]>([]);
  const [todayHabits, setTodayHabits] = useState<HabitWithStats[]>([]);
  const [todayHabitSlots, setTodayHabitSlots] = useState<HabitSlot[]>([]);
  const [recentTelemetry, setRecentTelemetry] = useState<PomodoroTelemetry[]>([]);
  const [feedVersion, setFeedVersion] = useState(0);

  const today = todayKey();
  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('vi-VN', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
      }).format(new Date()),
    [],
  );

  useEffect(() => {
    let active = true;
    const now = new Date();
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0)).toISOString();
    const dayEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59)).toISOString();
    void Promise.all([
      listTasks(),
      listScheduleBlocks(dayStart, dayEnd),
      listHabits(today).catch(() => ({ habits: [] as HabitWithStats[] })),
      listHabitSlots().catch(() => ({ slots: [] as HabitSlot[] })),
      listTelemetry(50).catch(() => ({ telemetry: [] as PomodoroTelemetry[] })),
      listProjects().catch(() => ({ projects: [] })),
    ])
      .then(([tRes, bRes, hRes, slotRes, telRes, projRes]) => {
        if (!active) return;
        setTodayTasks(Array.isArray(tRes.tasks) ? tRes.tasks.filter(t => t.status !== 'done').slice(0, 8) : []);
        setTodayBlocks(Array.isArray(bRes.blocks) ? bRes.blocks.slice(0, 8) : []);
        setTodayHabits(Array.isArray(hRes.habits) ? hRes.habits.filter(h => !h.archived) : []);
        setTodayHabitSlots(Array.isArray(slotRes.slots) ? slotRes.slots : []);
        setRecentTelemetry(Array.isArray(telRes.telemetry) ? telRes.telemetry : []);
        setHasProjects(Array.isArray(projRes.projects) && projRes.projects.length > 0);
      })
      .catch(() => {
        // Optional workspace quick-launch feed; manual focus remains available.
      });
    return () => {
      active = false;
    };
  }, [today, feedVersion]);

  useEffect(() => {
    if (!state) return;
    if (state.activeSession && state.activeSession.status === 'active') {
      setActiveFocusSession(state.activeSession);
    } else {
      clearActiveFocusSession();
    }
  }, [state]);

  const toFocusDuration = (mins: number): Duration => {
    if (mins <= 7) return 5;
    if (mins <= 17) return 10;
    if (mins <= 37) return 25;
    return 50;
  };

  const launchTaskFocus = (title: string, plannedMinutes: number, taskId: string | null, category: TaskCategory) => {
    void perform(async () => {
      const dur = toFocusDuration(plannedMinutes);
      const value = await startSolo({ intention: title.slice(0, 280), durationMinutes: dur }, newRequestKey());
      writePrivateDraft(
        draftOwner(),
        `session:${value.session.id}:telemetry-meta`,
        JSON.stringify({ taskId, category }),
        true,
      );
      onNotice(`Đã mở phiên tập trung "${title.slice(0, 48)}".`);
      setActiveFocusSession(value.session);
      onSession(value.session.id);
    });
  };

  const handleToggleHabit = async (habit: HabitWithStats) => {
    const next = !habit.completedToday;
    setTodayHabits(prev =>
      prev.map(h =>
        h.id === habit.id
          ? {
              ...h,
              completedToday: next,
              currentStreak: Math.max(0, h.currentStreak + (next ? 1 : -1)),
            }
          : h,
      ),
    );
    try {
      await toggleHabitLog(habit.id, { logDate: today, completed: next });
      onNotice(next ? `Đã đánh dấu "${habit.title}".` : `Đã bỏ đánh dấu "${habit.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được thói quen.');
    }
  };

  const triggerDynamicReplan = () => {
    const nowTime = new Date().toISOString().slice(11, 16);
    const pendingTitles = [
      ...todayBlocks.map(b => `${b.title} (${b.startAt.slice(11, 16)}-${b.endAt.slice(11, 16)})`),
      ...todayTasks.slice(0, 4).map(t => `${t.title} (~${t.calibratedMinutes ?? t.estimatedMinutes}p)`),
    ];
    const prompt = pendingTitles.length
      ? `Hiện tại đã ${nowTime} UTC và mình bị trễ lịch. Hãy sắp xếp lại lịch các đầu việc còn lại hôm nay sao cho vẫn giữ nguyên khung giờ thói quen cố định: ${pendingTitles.slice(0, 6).join(', ')}.`
      : `Hiện tại đã ${nowTime} UTC và mình bị trễ lịch. Hãy sắp xếp lại lịch các công việc còn dang dở trong hôm nay và giữ nguyên khung giờ thói quen cố định.`;
    setReplanHandoff({
      prompt,
      projectId: todayTasks[0]?.projectId ?? null,
      autoRun: true,
    });
    onNavigate('assistant');
  };

  const beginSeedEditing = () => {
    clearStartRequest();
    clearEditing();
    setEditingSeed(true);
    setError('');
    setSeedDraft(state?.openSeed?.text ?? '');
  };

  const closeSeedEditor = () => {
    setEditingSeed(false);
    clearSeedDraft();
    clearEditingSeed();
    setError('');
    requestAnimationFrame(() => seedEditTrigger.current?.focus());
  };

  const perform = async (action: () => Promise<unknown>) => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  if (!state) {
    return (
      <div className="flex flex-1 flex-col">
        <WorkspaceHeader icon="return" title="Hôm nay" badge={<Badge variant="outline">{todayLabel}</Badge>} />
        <div className="p-5 grid gap-3">
          <ErrorMessage message={resource.error} retry={resource.reload} />
          {resource.loading && (
            <p role="status" className="text-[13px] text-muted-foreground">
              Đang tải không gian làm việc hôm nay…
            </p>
          )}
        </div>
      </div>
    );
  }

  const completedHabits = todayHabits.filter(h => h.completedToday).length;
  const dailyBotanicalProgress =
    todayHabits.length > 0
      ? completedHabits / todayHabits.length
      : todayBlocks.length > 0 || todayTasks.length > 0
        ? 0.45
        : 0.25;

  return (
    <div className="flex flex-1 flex-col min-w-0">
      <WorkspaceHeader
        icon="return"
        title="Hôm nay"
        guide={{
          summary: 'Bảng điều khiển cho biết hôm nay bạn cần làm gì, lịch nào sắp diễn ra và thói quen cần giữ.',
          steps: [
            'Xem nhanh Bản tin đầu ngày của Marten hoặc bấm Tạo dự án mẫu nếu tài khoản còn trống.',
            'Gõ mục tiêu ở ô tập trung nhanh và nhấn Bắt đầu tập trung để mở đồng hồ Pomodoro.',
            'Tick hoàn thành thói quen ở cột phải ngay khi xong.',
          ],
          tip: 'Mẹo: Nhấn phím F bất kỳ lúc nào để bắt đầu tập trung nhanh.',
        }}
        badge={
          <Badge variant="secondary" className="capitalize">
            {todayLabel}
          </Badge>
        }
        actions={
          (todayBlocks.length > 0 || todayTasks.length > 0) && (
            <Button variant="outline" size="sm" onClick={triggerDynamicReplan}>
              <StaticIcon name="sparkle" size={14} />
              <span>Sắp xếp lại lịch</span>
            </Button>
          )
        }
      />

      {error && (
        <div className="border-b border-border px-5 py-2.5">
          <ErrorMessage message={resource.error || error} retry={resource.reload} />
        </div>
      )}

      {!state.profileReady ? (
        <div className="mx-auto my-8 w-full max-w-md px-4">
          <form
            aria-busy={busy}
            className="grid gap-3.5 rounded-lg border border-border bg-card p-5"
            onSubmit={e => {
              e.preventDefault();
              void perform(async () => {
                await updateProfile({ timezone });
                await resource.reload();
              });
            }}
          >
            <div className="grid gap-1">
              <h2 className="m-0 text-sm font-semibold">Xác nhận múi giờ của bạn</h2>
              <p className="m-0 text-xs text-muted-foreground">
                Dùng để tính nhịp tập trung theo giờ và sắp xếp lịch đúng giờ địa phương.
              </p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={timezoneId}>Múi giờ</Label>
              <Input
                id={timezoneId}
                value={timezone}
                onChange={e => setTimezone(e.target.value)}
                placeholder="Asia/Ho_Chi_Minh"
                required
              />
            </div>
            <Button type="submit" disabled={busy || !validTimezone(timezone)}>
              {busy ? 'Đang lưu…' : 'Xác nhận múi giờ'}
            </Button>
          </form>
        </div>
      ) : (
        <div className="mx-auto grid w-full max-w-[1360px] gap-5 px-4 py-5 sm:px-6">
          {/* Slim Context Handover Strip */}
          {state.openSeed && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-primary/25 bg-primary/[0.045] px-4 py-3 text-sm">
              <div className="flex min-w-0 flex-1 items-baseline gap-2">
                <span className="shrink-0 font-medium text-primary">Ghi chú tiếp nối:</span>
                <span className="truncate text-foreground">{state.openSeed.text}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  size="sm"
                  onClick={() => {
                    const text = state.openSeed!.text.slice(0, 280);
                    setIntention(text);
                    requestAnimationFrame(() => input.current?.focus());
                  }}
                >
                  Tiếp tục
                </Button>
                <Button ref={seedEditTrigger} variant="ghost" size="sm" onClick={beginSeedEditing}>
                  Sửa
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setError('');
                    setConfirm(true);
                  }}
                >
                  Xóa
                </Button>
              </div>
            </div>
          )}

          {/* Quick-Start 3-Step Guide for New Workspaces */}
          <QuickStartCard
            hasProjects={hasProjects}
            hasTasks={todayTasks.length > 0}
            hasBlocks={todayBlocks.length > 0}
            onOpenProjects={() => onNavigate('projects')}
            onOpenAssistant={() => onNavigate('assistant')}
            onFocusQuickInput={() => requestAnimationFrame(() => input.current?.focus())}
            onSeeded={async () => {
              await resource.reload();
              setFeedVersion(v => v + 1);
            }}
            onNotice={onNotice}
          />

          {/* Morning Briefing Card from Marten */}
          <MorningBriefingCard
            todayIso={today}
            blocks={todayBlocks}
            tasks={todayTasks}
            habits={todayHabits}
            habitSlots={todayHabitSlots}
            telemetry={recentTelemetry}
            onQuickPrompt={(promptText, autoRun) => {
              setReplanHandoff({
                prompt: promptText,
                projectId: todayTasks[0]?.projectId ?? null,
                autoRun,
              });
              onNavigate('assistant');
            }}
          />

          {/* Quick-Focus Hero Card (Greeting + Living Pine/Grass + Quick-Focus Launcher) */}
          <div className="botanical-mist relative grid gap-4 rounded-[2px] border border-border bg-card p-4 sm:p-5">
            <PixelCornerTicks />
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="m-0 text-sm font-semibold text-foreground">
                  {todayHabits.length > 0 && completedHabits === todayHabits.length
                    ? 'Thói quen hôm nay đã xanh trọn vẹn'
                    : 'Giữ một nhịp làm việc vừa sức dưới tán thông'}
                </p>
                <p className="mt-0.5 mb-0 text-xs text-muted-foreground tabular-nums">
                  {todayBlocks.length} khối lịch · {todayTasks.length} đầu việc ưu tiên · {completedHabits}/{todayHabits.length} thói quen
                </p>
              </div>
              <BotanicalGreetingStrip progress={dailyBotanicalProgress} className="hidden sm:block" />
            </div>

            {state.activeSession ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-primary/25 bg-primary/[0.06] px-4 py-3">
                <div className="grid gap-0.5">
                  <strong className="text-sm font-semibold text-foreground">
                    Bạn đang có một phiên tập trung đang chạy.
                  </strong>
                  <span className="text-xs text-muted-foreground">
                    {state.activeSession.intention ?? 'Bấm tiếp tục để quay lại bộ đếm giờ.'}
                  </span>
                </div>
                <Button size="sm" onClick={() => onSession(state.activeSession!.id)}>
                  Tiếp tục phiên
                </Button>
              </div>
            ) : (
              <form
                className="flex flex-wrap items-center gap-2.5"
                aria-busy={busy}
              onSubmit={e => {
                e.preventDefault();
                void perform(async () => {
                  const payload = { intention: intention.trim(), durationMinutes: duration };
                  const request = stableRequestKey(startRequest, payload, newRequestKey);
                  if (request !== startRequest) setStartRequest(request);
                  try {
                    const value = await startSolo(payload, request.key);
                    writePrivateDraft(
                      draftOwner(),
                      `session:${value.session.id}:telemetry-meta`,
                      JSON.stringify({ taskId: null, category: 'deep_work' }),
                      true,
                    );
                    clearStartRequest();
                    clearIntention();
                    clearDuration();
                    clearEditing();
                    setActiveFocusSession(value.session);
                    onSession(value.session.id);
                  } catch (failure) {
                    if (failure instanceof ApiRequestError && failure.status === 409) await resource.reload();
                    throw failure;
                  }
                });
              }}
            >
              <Label htmlFor={intentionId} className="sr-only">
                Bạn muốn hoàn thành việc gì ngay bây giờ?
              </Label>
              <div className="min-w-[220px] flex-1">
                <Input
                  id={intentionId}
                  data-quick-focus-input="true"
                  name="intention"
                  ref={input}
                  startIcon={<StaticIcon name="play" size={13} />}
                  placeholder="Bạn muốn hoàn thành việc gì ngay bây giờ? (F)"
                  value={intention}
                  required
                  maxLength={280}
                  onChange={e => {
                    clearStartRequest();
                    setIntention(e.target.value);
                  }}
                />
              </div>

              <DurationPicker
                compact
                value={duration}
                onChange={value => {
                  clearStartRequest();
                  setDuration(value);
                }}
              />

              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Thời lượng mặc định và gợi ý chia nhỏ"
                    title="Thời lượng mặc định & gợi ý chia nhỏ"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-80 grid gap-3">
                  <PresetFocus duration={duration} setDuration={setDuration} onNotice={onNotice} />
                  <StartHelp
                    value={intention}
                    onChoose={value => {
                      clearStartRequest();
                      setIntention(value);
                      requestAnimationFrame(() => input.current?.focus());
                    }}
                  />
                </PopoverContent>
              </Popover>

              <Button type="submit" disabled={busy || !intention.trim()} className="group relative overflow-visible">
                <PixelGrassCtaAccent />
                {busy ? 'Đang mở…' : 'Bắt đầu tập trung'}
              </Button>
            </form>
          )}
          </div>

          {/* Balanced 2-Column Rounded Cards */}
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,1fr)] lg:items-start">
            {/* Left Card: Today's Blocks + Tasks */}
            <section
              className="flex min-w-0 flex-col overflow-hidden rounded-[2px] border border-border bg-card"
              aria-label="Việc và lịch hôm nay"
            >
              {todayBlocks.length > 0 && (
                <div>
                  <div className="flex items-center justify-between border-b border-border bg-muted/30 px-5 py-2.5">
                    <h2 className="m-0 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Khối lịch hôm nay
                    </h2>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {todayBlocks.length}
                    </span>
                  </div>
                  <ul className="m-0 list-none p-0">
                    {todayBlocks.map(blk => {
                      const mins = Math.max(5, Math.round((Date.parse(blk.endAt) - Date.parse(blk.startAt)) / 60000));
                      return (
                        <li
                          key={blk.id}
                          className="group flex min-h-12 items-center justify-between gap-3 border-b border-border/60 px-5 py-2 transition-colors hover:bg-muted/40"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="w-[88px] shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                              {blk.startAt.slice(11, 16)}–{blk.endAt.slice(11, 16)}
                            </span>
                            <span className="truncate text-sm font-medium text-foreground">{blk.title}</span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <Badge variant="outline">
                              {blk.source === 'cpsat' ? 'Gợi ý lịch' : 'Tự thêm'}
                            </Badge>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busy}
                              onClick={() => launchTaskFocus(blk.title, mins, blk.taskId ?? null, 'deep_work')}
                            >
                              <StaticIcon name="play" size={12} />
                              <span>Bắt đầu</span>
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between border-b border-border bg-muted/30 px-5 py-2.5">
                  <h2 className="m-0 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Việc cần làm từ Sổ dự án
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('projects')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    <span>Mở Sổ dự án</span>
                    <StaticIcon name="arrowRight" size={12} />
                  </button>
                </div>

                {todayTasks.length > 0 ? (
                  <ul className="m-0 list-none p-0">
                    {todayTasks.map(task => (
                      <li
                        key={task.id}
                        className="group flex min-h-12 items-center justify-between gap-3 border-b border-border/60 px-5 py-2 transition-colors last:border-b-0 hover:bg-muted/40"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                          <span className="truncate text-sm font-medium text-foreground">{task.title}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2.5">
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            {task.calibratedMinutes ?? task.estimatedMinutes}p
                          </span>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              launchTaskFocus(
                                task.title,
                                task.calibratedMinutes ?? task.estimatedMinutes,
                                task.id,
                                task.category,
                              )
                            }
                          >
                            <StaticIcon name="play" size={12} />
                            <span>Bắt đầu</span>
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : todayBlocks.length === 0 ? (
                  <div className="m-5 grid gap-3 rounded-[2px] border border-dashed border-border p-5">
                    <p className="m-0 text-sm text-muted-foreground">
                      Chưa có lịch hay công việc nào cho hôm nay. Gõ trực tiếp mục tiêu ở thanh trên để bắt đầu ngay.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" size="sm" onClick={() => onNavigate('projects')}>
                        Mở Sổ dự án
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => onNavigate('planner')}>
                        Mở Lịch ngày
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            </section>

            {/* Right Card: Day Summary + Quick Habit Check-in */}
            <aside
              className="flex min-w-0 flex-col overflow-hidden rounded-[2px] border border-border bg-card"
              aria-label="Thói quen và nhịp hôm nay"
            >
              <div className="border-b border-border p-4 sm:p-5">
                <h2 className="m-0 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Nhịp trong ngày
                </h2>
                <div className="mt-3 grid grid-cols-3 divide-x divide-border rounded-[2px] border border-border bg-background">
                  <div className="px-3 py-2.5">
                    <span className="block text-xs text-muted-foreground">Khối lịch</span>
                    <strong className="font-mono text-lg font-semibold tabular-nums">{todayBlocks.length}</strong>
                  </div>
                  <div className="px-3 py-2.5">
                    <span className="block text-xs text-muted-foreground">Đầu việc</span>
                    <strong className="font-mono text-lg font-semibold tabular-nums">{todayTasks.length}</strong>
                  </div>
                  <div className="px-3 py-2.5">
                    <span className="block text-xs text-muted-foreground">Thói quen</span>
                    <strong className="font-mono text-lg font-semibold text-primary tabular-nums">
                      {completedHabits}/{todayHabits.length}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="flex-1 p-4 sm:p-5">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h2 className="m-0 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Check-in thói quen
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('habits')}
                    className="text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    Chi tiết →
                  </button>
                </div>

                {todayHabits.length === 0 ? (
                  <p className="m-0 text-xs text-muted-foreground">
                    Chưa có thói quen nào. Thêm thói quen để tick nhanh tại đây mỗi ngày.
                  </p>
                ) : (
                  <ul className="m-0 divide-y divide-border/60 rounded-[2px] border border-border bg-background list-none p-0">
                    {todayHabits.map(habit => (
                      <m.li
                        key={habit.id}
                        whileTap={{ scale: 0.99 }}
                        className="flex min-h-11 items-center justify-between gap-2 px-3.5 py-2 text-sm transition-colors hover:bg-muted/40"
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                          <Checkbox
                            checked={habit.completedToday}
                            onCheckedChange={() => void handleToggleHabit(habit)}
                            aria-label={`Đánh dấu ${habit.title}`}
                          />
                          <span
                            className={cn(
                              'truncate font-medium transition-colors duration-200',
                              habit.completedToday && 'line-through text-muted-foreground',
                            )}
                          >
                            {habit.title}
                          </span>
                        </label>
                        <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-muted-foreground tabular-nums">
                          <StaticIcon name="flame" size={12} className="text-chestnut" />
                          {habit.currentStreak}
                        </span>
                      </m.li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>
          </div>
        </div>
      )}

      {editingSeed && (
        <Dialog title="Chỉnh sửa ghi chú tiếp nối" onClose={closeSeedEditor}>
          <form
            className="grid gap-3"
            aria-busy={busy}
            onSubmit={event => {
              event.preventDefault();
              void perform(async () => {
                const saved = await putSeed(seedDraft.trim());
                resource.setData(current => (current ? { ...current, openSeed: saved.openSeed } : current));
                closeSeedEditor();
              });
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor={seedEditId}>Nội dung ghi chú</Label>
              <Textarea
                id={seedEditId}
                autoFocus
                value={seedDraft}
                maxLength={500}
                required
                onChange={event => setSeedDraft(event.target.value)}
                aria-describedby="return-seed-count"
              />
              <p className="m-0 text-xs text-muted-foreground tabular-nums" id="return-seed-count">
                {seedDraft.length}/500 ký tự
              </p>
            </div>
            <ErrorMessage message={error} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={busy} onClick={closeSeedEditor}>
                Hủy
              </Button>
              <Button type="submit" disabled={busy || !seedDraft.trim()}>
                {busy ? 'Đang lưu…' : 'Lưu ghi chú'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {confirm && (
        <Dialog
          title="Xóa ghi chú tiếp nối?"
          onClose={() => {
            if (!busy) setConfirm(false);
          }}
        >
          <p className="m-0 text-xs text-muted-foreground">
            Bạn có thể viết ghi chú tiếp nối mới sau phiên tập trung tiếp theo.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>
              Hủy
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() =>
                void perform(async () => {
                  await deleteSeed();
                  setConfirm(false);
                  await resource.reload();
                })
              }
            >
              Xóa ghi chú này
            </Button>
          </div>
          <ErrorMessage message={error} />
        </Dialog>
      )}
    </div>
  );
}
