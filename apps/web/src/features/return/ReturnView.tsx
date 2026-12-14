import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { ScheduleBlock, TaskCategory, TaskNode } from '@pyneath/contracts';
import { getReturnState, startSolo } from '../../shared/api/clients/focus';
import { getProfile, updateProfile } from '../../shared/api/clients/profile';
import { listScheduleBlocks, listTasks } from '../../shared/api/clients/projects';
import { deleteSeed, putSeed } from '../../shared/api/clients/seed';
import { ApiRequestError } from '../../shared/api/transport';
import { newRequestKey, stableRequestKey } from '../../shared/api/requestKey';
import { useResource } from '../../shared/api/useResource';
import { draftOwner, writePrivateDraft } from '../../shared/auth/privateDrafts';
import { usePrivateDraft } from '../../shared/auth/usePrivateDraft';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DurationPicker,
  ErrorMessage,
  Input,
  Label,
  Textarea,
  type Duration,
} from '../../shared/components/ui';
import { clearActiveFocusSession, setActiveFocusSession } from '../../shared/focus/activeSessionStore';
import { deviceTimezone, validTimezone } from '../../shared/time';
import { setReplanHandoff } from '../assistance/public-api';
import { PresetFocus } from './PresetFocus';
import { StartHelp } from './StartHelp';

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
  const [editing, setEditing, clearEditing] = usePrivateDraft('return:editing', false, { persist: true });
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
  const input = useRef<HTMLTextAreaElement>(null);
  const seedEditTrigger = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const [todayTasks, setTodayTasks] = useState<TaskNode[]>([]);
  const [todayBlocks, setTodayBlocks] = useState<ScheduleBlock[]>([]);

  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('vi-VN', {
        weekday: 'long',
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
    void Promise.all([listTasks(), listScheduleBlocks(dayStart, dayEnd)])
      .then(([tRes, bRes]) => {
        if (!active) return;
        setTodayTasks(Array.isArray(tRes.tasks) ? tRes.tasks.filter(t => t.status !== 'done').slice(0, 7) : []);
        setTodayBlocks(Array.isArray(bRes.blocks) ? bRes.blocks.slice(0, 7) : []);
      })
      .catch(() => {
        // Optional workspace quick-launch feed; manual focus remains available.
      });
    return () => {
      active = false;
    };
  }, []);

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

  const beginEditing = (fromSeed: boolean) => {
    setEditingSeed(false);
    clearEditingSeed();
    setEditing(true);
    setError('');
    clearStartRequest();
    const text = fromSeed ? state?.openSeed?.text ?? '' : '';
    setIntention(text.length <= 280 ? text : '');
    if (text.length > 280) setError('Ghi chú tiếp nối dài hơn 280 ký tự. Hãy tóm gọn việc bạn muốn làm bên dưới.');
    requestAnimationFrame(() => input.current?.focus());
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
      <div className="grid gap-4 py-2">
        <h1 className="m-0 text-2xl font-bold tracking-tight">Hôm nay</h1>
        <ErrorMessage message={resource.error} retry={resource.reload} />
        {resource.loading && (
          <p role="status" className="text-sm text-muted-foreground">
            Đang tải không gian làm việc hôm nay…
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="grid w-full gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="m-0 text-2xl font-bold tracking-tight">Hôm nay</h1>
          <Badge variant="secondary" className="capitalize">
            {todayLabel}
          </Badge>
        </div>
        {(todayBlocks.length > 0 || todayTasks.length > 0) && (
          <Button variant="secondary" onClick={triggerDynamicReplan}>
            <StaticIcon name="sparkle" size={16} />
            <span>Sắp xếp lại lịch</span>
          </Button>
        )}
      </header>

      <ErrorMessage message={resource.error} retry={resource.reload} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-0">
        {/* Left Page */}
        <div className="grid min-w-0 gap-4 lg:pr-8">
          {state.activeSession ? (
            <Card className="grid gap-3 border-primary/40 bg-secondary/75 p-5 sm:p-6">
              <h2 className="m-0 text-lg font-bold">Bạn đang có một phiên tập trung chưa hoàn tất.</h2>
              <p className="m-0 text-sm text-muted-foreground">Bấm tiếp tục để quay lại bộ đếm giờ.</p>
              <div>
                <Button onClick={() => onSession(state.activeSession!.id)}>Tiếp tục phiên</Button>
              </div>
            </Card>
          ) : !state.profileReady ? (
            <Card className="p-5 sm:p-6">
              <form
                aria-busy={busy}
                className="grid gap-4"
                onSubmit={e => {
                  e.preventDefault();
                  void perform(async () => {
                    await updateProfile({ timezone });
                    await resource.reload();
                  });
                }}
              >
                <div className="grid gap-1">
                  <h2 className="m-0 text-lg font-bold">Xác nhận múi giờ của bạn</h2>
                  <p className="m-0 text-sm text-muted-foreground">
                    Dùng để tính nhịp tập trung theo giờ và sắp xếp lịch đúng với giờ địa phương.
                  </p>
                </div>
                {state.openSeed && (
                  <div className="rounded-r-xl border border-border border-l-3 border-l-chestnut bg-background p-3.5">
                    <strong className="text-sm font-semibold">Ghi chú tiếp nối</strong>
                    <blockquote className="mt-1.5 mb-0 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                      {state.openSeed.text}
                    </blockquote>
                  </div>
                )}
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
                <ErrorMessage message={error} />
                <Button type="submit" disabled={busy || !validTimezone(timezone)}>
                  {busy ? 'Đang lưu…' : 'Xác nhận múi giờ'}
                </Button>
              </form>
            </Card>
          ) : (
            <>
              {state.openSeed && (
                <section className="rounded-r-2xl border border-border border-l-3 border-l-chestnut bg-card p-4 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-sm font-semibold">Ghi chú tiếp nối từ phiên trước</strong>
                    <Button
                      variant="link"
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
                  {!editingSeed && (
                    <blockquote className="my-2.5 whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">
                      {state.openSeed.text}
                    </blockquote>
                  )}
                  {editingSeed ? (
                    <form
                      className="mt-2 grid max-w-2xl gap-2.5"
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
                      <Label htmlFor={seedEditId}>Cập nhật ghi chú tiếp nối</Label>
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
                      <ErrorMessage message={error} />
                      <div className="flex flex-wrap gap-2">
                        <Button type="submit" disabled={busy || !seedDraft.trim()}>
                          {busy ? 'Đang lưu…' : 'Lưu ghi chú'}
                        </Button>
                        <Button variant="ghost" disabled={busy} onClick={closeSeedEditor}>
                          Hủy
                        </Button>
                      </div>
                    </form>
                  ) : (
                    !editing && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button onClick={() => beginEditing(true)}>Tiếp tục từ ghi chú</Button>
                        <Button variant="secondary" onClick={() => beginEditing(false)}>
                          Làm việc khác
                        </Button>
                        <Button ref={seedEditTrigger} variant="ghost" onClick={beginSeedEditing}>
                          Chỉnh sửa
                        </Button>
                      </div>
                    )
                  )}
                </section>
              )}

              {(!state.openSeed || editing) && (
                <Card className="p-5 sm:p-6">
                  <form
                    className="return-composer grid gap-4"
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
                    <div className="flex items-center gap-3">
                      <MartenMascot size="sm" pose="idle" />
                      <p className="m-0 text-sm text-muted-foreground">
                        Chọn một việc nhỏ vừa sức và bắt đầu chặng tập trung ngay.
                      </p>
                    </div>
                    <fieldset className="m-0 grid gap-3 border-0 p-0" disabled={busy}>
                      <div className="grid gap-1.5">
                        <Label htmlFor={intentionId}>Bạn muốn hoàn thành việc gì ngay bây giờ?</Label>
                        <Textarea
                          id={intentionId}
                          ref={input}
                          placeholder="Ví dụ: viết xong phần mở đầu báo cáo tuần..."
                          value={intention}
                          required
                          maxLength={280}
                          onChange={e => {
                            clearStartRequest();
                            setIntention(e.target.value);
                          }}
                          aria-describedby="intention-count"
                        />
                        <p className="m-0 text-xs text-muted-foreground tabular-nums" id="intention-count">
                          {intention.length}/280 ký tự
                        </p>
                      </div>

                      <DurationPicker
                        value={duration}
                        onChange={value => {
                          clearStartRequest();
                          setDuration(value);
                        }}
                      />

                      <ErrorMessage message={confirm ? '' : error} />

                      <Button type="submit" size="lg" className="w-full" disabled={busy || !intention.trim()}>
                        {busy ? 'Đang mở phiên…' : 'Bắt đầu tập trung'}
                      </Button>

                      <details className="group mt-1">
                        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary/60 [&::-webkit-details-marker]:hidden">
                          <span>Thời lượng mặc định &amp; gợi ý chia nhỏ</span>
                          <ChevronDown className="h-4 w-4 text-chestnut transition-transform group-open:rotate-180" aria-hidden="true" />
                        </summary>
                        <div className="px-2 pt-2">
                          <PresetFocus duration={duration} setDuration={setDuration} onNotice={onNotice} />
                          <StartHelp
                            value={intention}
                            onChoose={value => {
                              clearStartRequest();
                              setIntention(value);
                              requestAnimationFrame(() => input.current?.focus());
                            }}
                          />
                        </div>
                      </details>
                    </fieldset>
                  </form>
                </Card>
              )}
            </>
          )}
        </div>

        {/* Right Page: Today's blocks / tasks */}
        <aside
          className="grid min-w-0 gap-3 border-t border-border pt-5 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0"
          aria-label="Việc hôm nay"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-base font-bold">
              {todayBlocks.length > 0 ? 'Khối lịch hôm nay' : 'Việc cần làm từ Sổ dự án'}
            </h2>
            <a
              href="#projects"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-chestnut transition-colors hover:bg-secondary hover:text-chestnut-hover"
            >
              <span>Mở Sổ dự án</span>
              <StaticIcon name="arrowRight" size={14} />
            </a>
          </div>

          {todayBlocks.length > 0 ? (
            <ul className="m-0 grid list-none gap-1.5 p-0">
              {todayBlocks.map(blk => (
                <li
                  key={blk.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-card/65 px-3.5 py-3 transition-all duration-150 hover:-translate-y-px hover:border-input hover:bg-card"
                >
                  <div className="min-w-0">
                    <strong className="block truncate text-sm font-semibold">{blk.title}</strong>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {blk.startAt.slice(11, 16)}–{blk.endAt.slice(11, 16)} ·{' '}
                      <span title={blk.source === 'cpsat' ? 'Lịch tối ưu tự động OR-Tools CP-SAT' : undefined}>
                        {blk.source === 'cpsat' ? 'Gợi ý lịch' : 'Tự thêm'}
                      </span>
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      launchTaskFocus(
                        blk.title,
                        Math.max(5, Math.round((Date.parse(blk.endAt) - Date.parse(blk.startAt)) / 60000)),
                        blk.taskId ?? null,
                        'deep_work',
                      )
                    }
                  >
                    <StaticIcon name="play" size={14} />
                    <span>Bắt đầu</span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : todayTasks.length > 0 ? (
            <ul className="m-0 grid list-none gap-1.5 p-0">
              {todayTasks.map(task => (
                <li
                  key={task.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-card/65 px-3.5 py-3 transition-all duration-150 hover:-translate-y-px hover:border-input hover:bg-card"
                >
                  <div className="min-w-0">
                    <strong className="block truncate text-sm font-semibold">{task.title}</strong>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {task.calibratedMinutes ?? task.estimatedMinutes} phút · Mức tập trung {task.cognitiveLoad}/3
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => launchTaskFocus(task.title, task.calibratedMinutes ?? task.estimatedMinutes, task.id, task.category)}
                  >
                    <StaticIcon name="play" size={14} />
                    <span>Bắt đầu</span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="grid gap-3 rounded-xl border border-dashed border-border bg-card p-4">
              <p className="m-0 text-sm text-muted-foreground">
                Chưa có lịch hay công việc nào cho hôm nay. Bạn có thể gõ trực tiếp mục tiêu bên trái hoặc thêm việc trong Sổ dự án.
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
          )}
        </aside>
      </div>

      {confirm && (
        <Dialog
          title="Xóa ghi chú tiếp nối?"
          onClose={() => {
            if (!busy) setConfirm(false);
          }}
        >
          <p className="m-0 text-sm text-muted-foreground">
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
