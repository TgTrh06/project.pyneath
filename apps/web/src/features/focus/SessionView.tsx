import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { StickyNote } from 'lucide-react';
import type { FocusSession, StudyStepInput, TaskCategory } from '@pyneath/contracts';
import { checkOut, getReturnState, getSession, recordStudyStep } from '../../shared/api/clients/focus';
import { recordTelemetry } from '../../shared/api/clients/projects';
import { putSeed } from '../../shared/api/clients/seed';
import { draftOwner, restoreStoredPrivateDraft } from '../../shared/auth/privateDrafts';
import { usePrivateDraft } from '../../shared/auth/usePrivateDraft';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import {
  MartenMeadowCluster,
  PixelCornerTicks,
  SanctuaryPineMeadow,
} from '../../shared/components/botanical/PineGrassAccents';
import { MartenMascot, type MartenMascotPose } from '../../shared/components/marten/MartenMascot';
import { MartenNote } from '../../shared/components/marten/MartenNote';
import { ToastViewport } from '../../shared/components/toast/ToastViewport';
import {
  AppSelect,
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  ErrorMessage,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Textarea,
} from '../../shared/components/ui';
import { clearActiveFocusSession, setActiveFocusSession } from '../../shared/focus/activeSessionStore';
import { ThemeSelect } from '../../shared/theme/ThemeSelect';
import { AssistanceCoach } from '../assistance/public-api';
import { OrbitalDial } from './OrbitalDial';
import { canCheckOut, outcomes, remainingSeconds, seedPayload, shouldAcceptSnapshot, type Outcome } from './sessionState';
import { SoloToolPanel } from './SoloToolPanel';
import { StuckRecovery } from './StuckRecovery';
import { StudyStepFields } from './StudyStepFields';

const HANDOVER_MODE_OPTIONS = [
  { value: 'keep', label: 'Giữ nguyên ghi chú đã có' },
  { value: 'replace', label: 'Viết ghi chú bàn giao mới' },
  { value: 'remove', label: 'Bỏ ghi chú đã có' },
] as const;

export function SessionView({
  id,
  accountId,
  onReturn,
  onNotice,
}: {
  id: string;
  accountId: string;
  onReturn: () => void;
  onNotice: (text: string) => void;
}) {
  const [session, setSession] = useState<FocusSession | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [recentInterruptCue, setRecentInterruptCue] = useState(false);

  const [stepText, setStepText, clearStepText] = usePrivateDraft(`session:${id}:study-step`, '', { persist: true });
  const [stepStatus, setStepStatus, clearStepStatus] = usePrivateDraft<StudyStepInput['stepStatus'] | ''>(
    `session:${id}:study-status`,
    '',
    { persist: true },
  );
  const [stepNote, setStepNote, clearStepNote] = usePrivateDraft(`session:${id}:study-note`, '', { persist: true });
  const [checkout, setCheckout, clearCheckout] = usePrivateDraft(`session:${id}:checkout`, false, { persist: true });
  const [outcome, setOutcome, clearOutcome] = usePrivateDraft<Outcome | null>(`session:${id}:outcome`, null, { persist: true });
  const [seed, setSeed, clearSeed] = usePrivateDraft(`session:${id}:seed`, '', { persist: true });
  const [mode, setMode, clearMode] = usePrivateDraft<'keep' | 'replace' | 'remove'>(`session:${id}:mode`, 'keep', { persist: true });
  const [microstep, setMicrostep, clearMicrostep] = usePrivateDraft(`session:${id}:microstep`, '', { persist: true });
  const [recoverySeed, setRecoverySeed, clearRecoverySeed] = usePrivateDraft(`session:${id}:recovery-seed`, '', { persist: true });
  const [breakUntil, setBreakUntil, clearBreakUntil] = usePrivateDraft<number | null>(`session:${id}:break-until`, null, { persist: true });
  const [interruptions, setInterruptions, clearInterruptions] = usePrivateDraft<number>(`session:${id}:interruptions`, 0, { persist: true });

  const reflectionSeedId = useId();
  const checkoutModeId = useId();
  const checkoutSeedId = useId();

  const finish = () => {
    clearCheckout();
    clearOutcome();
    clearSeed();
    clearMode();
    clearMicrostep();
    clearRecoverySeed();
    clearBreakUntil();
    clearInterruptions();
    clearStepText();
    clearStepStatus();
    clearStepNote();
    clearActiveFocusSession(id);
    setCheckout(false);
    onReturn();
  };

  const submitTelemetrySafe = async (completed: boolean, handoverNote: string | null) => {
    if (!session) return;
    let taskId: string | null = null;
    let category: TaskCategory = 'deep_work';
    try {
      const restored = restoreStoredPrivateDraft<{ taskId?: string | null; category?: TaskCategory }>(
        draftOwner(),
        `session:${id}:telemetry-meta`,
      );
      if (restored.found && restored.value) {
        taskId = restored.value.taskId ?? null;
        category = restored.value.category ?? 'deep_work';
      }
    } catch {
      // Fallback to default telemetry metadata
    }
    const plannedMinutes = Math.max(
      5,
      Math.min(180, Math.round((Date.parse(session.endsAt) - Date.parse(session.startedAt)) / 60000)),
    );
    const elapsedSec = Math.max(60, Math.round(plannedMinutes * 60 - remaining));
    try {
      await recordTelemetry({
        sessionId: id,
        taskId,
        category,
        plannedMinutes,
        actualFocusSeconds: elapsedSec,
        interruptionCount: interruptions,
        completed,
        startedAt: session.startedAt,
        handoverNote,
      });
    } catch {
      // Non-blocking telemetry capture
    }
  };

  const clock = useRef({ received: 0, snapshot: null as FocusSession | null });
  const reconciled = useRef(false);

  const accept = useCallback(
    (value: FocusSession) => {
      if (value.id !== id || !shouldAcceptSnapshot(clock.current.snapshot, value)) return;
      clock.current = { received: performance.now(), snapshot: value };
      const secsLeft = remainingSeconds(value.endsAt, value.serverNow, 0);
      setRemaining(secsLeft);
      setSession(value);
      if (value.status === 'active' && secsLeft > 0) {
        setActiveFocusSession(value);
      } else {
        clearActiveFocusSession(value.id);
      }
      setLoadError('');
      setLoading(false);
    },
    [id],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      accept((await getSession(id)).session);
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id, accept]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const tick = () => {
      const value = clock.current.snapshot;
      if (!value) return;
      const left = remainingSeconds(value.endsAt, value.serverNow, performance.now() - clock.current.received);
      setRemaining(left);
      if (left === 0 && value.status === 'active' && !reconciled.current) {
        reconciled.current = true;
        void load();
      }
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!recentInterruptCue) return;
    const t = window.setTimeout(() => setRecentInterruptCue(false), 6000);
    return () => window.clearTimeout(t);
  }, [recentInterruptCue]);

  const submitting = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const seedInput = useRef<HTMLTextAreaElement>(null);
  const wasActive = useRef(false);
  const [endedWhileEditing, setEndedWhileEditing] = useState(false);

  const act = async (action: () => Promise<unknown>) => {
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

  const active = session ? canCheckOut(session, accountId) : false;

  useEffect(() => {
    if (session && wasActive.current && !active) {
      if (checkout) {
        setEndedWhileEditing(true);
        setCheckout(false);
      }
      if (!seed && recoverySeed) setSeed(recoverySeed);
      requestAnimationFrame(() => heading.current?.focus());
    }
    if (session) wasActive.current = active;
  }, [active, session, checkout, setCheckout, seed, recoverySeed, setSeed]);

  useEffect(() => {
    if (session?.intention) setStepText(previous => previous || session.intention || '');
  }, [session?.intention, setStepText]);

  const studyStep = stepStatus ? { stepText: stepText.trim(), stepStatus, note: stepNote.trim() || null } : undefined;
  const [tool, setTool] = useState<'recovery' | null>(null);
  const [scratchOpen, setScratchOpen] = useState(false);
  const [scratchNote, setScratchNote] = useState('');
  useEffect(() => {
    if (!active) setTool(null);
  }, [active]);

  const totalSeconds = useMemo(() => {
    if (!session) return 1500;
    const s = Date.parse(session.startedAt);
    const e = Date.parse(session.endsAt);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 1500;
    return Math.max(60, Math.round((e - s) / 1000));
  }, [session]);

  const sessionProgress = useMemo(() => {
    if (!active) return 1;
    return Math.max(0, Math.min(1, (totalSeconds - remaining) / Math.max(60, totalSeconds)));
  }, [active, remaining, totalSeconds]);

  const sessionTimeSpan = useMemo(() => {
    if (!session) return '';
    const fmt = (iso: string) => {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    };
    const s = fmt(session.startedAt);
    const e = fmt(session.endsAt);
    return s && e ? `${s} → ${e}` : '';
  }, [session]);

  const companion = useMemo<{ pose: MartenMascotPose; text: string }>(() => {
    if (!active) {
      return {
        pose: 'happy',
        text: 'Bạn vừa khép lại một chặng tập trung. Ghi lại vài dòng ngữ cảnh để lần sau mở lên là làm tiếp ngay.',
      };
    }
    if (breakUntil !== null) {
      return {
        pose: 'stretch',
        text: 'Đang nghỉ ngắn 2 phút — thả lỏng vai một chút, đồng hồ vẫn chạy ổn định.',
      };
    }
    if (recentInterruptCue) {
      return {
        pose: 'thinking',
        text: 'Đã ghi nhận 1 lần gián đoạn để hệ thống gợi ý thời lượng sát hơn.',
      };
    }
    if (remaining > 0 && remaining <= 120) {
      return {
        pose: 'happy',
        text: 'Chỉ còn chưa đầy 2 phút nữa thôi — chuẩn bị khép lại chặng thật gọn nhé.',
      };
    }
    if (sessionProgress >= 0.5) {
      return {
        pose: 'happy',
        text: 'Đã đi qua nửa chặng đường rồi! Cây thông nhỏ phía dưới cũng vừa vươn thêm một tầng.',
      };
    }
    if (sessionProgress >= 0.25) {
      return {
        pose: 'focus',
        text: 'Nhịp tập trung đang vào guồng rất êm. Cứ giữ trọn sự chú ý vào đúng bước hiện tại nhé.',
      };
    }
    return {
      pose: 'focus',
      text: 'Mình đang giữ nhịp đồng hồ cùng bạn. Bắt đầu từ một bước nhỏ ngay trước mắt nhé.',
    };
  }, [active, breakUntil, recentInterruptCue, remaining, sessionProgress]);

  const logInterruption = () => {
    setInterruptions(c => c + 1);
    setRecentInterruptCue(true);
    onNotice('Đã ghi nhận +1 lần gián đoạn.');
  };

  return (
    <div
      className={`ethereal-sky relative flex flex-col overflow-x-hidden bg-background text-foreground ${
        active ? 'min-h-dvh lg:h-dvh lg:overflow-hidden' : 'min-h-dvh'
      }`}
    >
      {/* Ambient square pixel fireflies floating softly in the sanctuary */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden motion-reduce:hidden">
        <span className="ethereal-mote-a absolute top-[18%] left-[12%] h-1.5 w-1.5 bg-[var(--pine-light)] opacity-45" />
        <span className="ethereal-mote-b absolute top-[28%] right-[16%] h-1 w-1 bg-primary opacity-55" />
        <span className="ethereal-mote-c absolute top-[54%] left-[22%] h-1 w-1 bg-[var(--grass-tip)] opacity-45" />
        <span className="ethereal-mote-a absolute top-[46%] right-[24%] h-1.5 w-1.5 bg-[var(--grass-tip)] opacity-40" />
        <span className="ethereal-mote-b absolute bottom-[22%] left-[42%] h-1 w-1 bg-primary opacity-45" />
      </div>

      <header
        className="relative z-10 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border/50 bg-background/70 px-4 backdrop-blur-md sm:px-6"
        aria-label="Điều khiển phiên"
      >
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={onReturn}
            title="Quay lại không gian làm việc (phiên vẫn tiếp tục chạy ở nền)"
          >
            <StaticIcon name="return" size={14} />
            <span>Về không gian làm việc</span>
          </Button>
          {session && sessionTimeSpan && (
            <Badge variant={breakUntil !== null ? 'chestnut' : 'secondary'} className="hidden font-mono tabular-nums sm:inline-flex">
              {sessionTimeSpan} · {breakUntil !== null ? 'Nghỉ ngắn' : active ? 'Tập trung' : 'Đã xong'}
            </Badge>
          )}
        </div>

        <ThemeSelect />
      </header>

      <main
        className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-3.5 px-4 py-3 sm:px-6"
        id="main-content"
        tabIndex={-1}
      >
        <div className="w-full max-w-xl">
          <ErrorMessage message={loadError} retry={load} />
        </div>

        {!session ? (
          <div className="grid justify-items-center gap-3 py-6 text-center">
            {loading && (
              <p role="status" className="text-[13px] text-muted-foreground">
                Đang tải phiên Pomodoro…
              </p>
            )}
            <Button type="button" variant="outline" size="sm" onClick={onReturn}>
              Về Hôm nay
            </Button>
          </div>
        ) : (
          <>
            <h1
              ref={heading}
              tabIndex={-1}
              className="max-w-xl text-center text-lg font-semibold tracking-tight text-foreground sm:text-xl focus:outline-none"
            >
              {active ? session.intention ?? 'Tập trung sâu theo chặng ngắn.' : 'Chặng Pomodoro đã khép lại.'}
            </h1>

            {active && (
              <div className="flex w-full max-w-2xl flex-col items-center gap-3.5">
                <OrbitalDial
                  remaining={remaining}
                  totalSeconds={totalSeconds}
                  onBreak={breakUntil !== null}
                  reconciling={remaining === 0}
                />

                <div className="ethereal-glass-pixel relative flex w-full max-w-md items-center gap-3 rounded-[2px] px-4 py-2">
                  <PixelCornerTicks />
                  <div className="flex shrink-0 flex-col items-center">
                    <MartenMascot size="xs" pose={companion.pose} />
                    <MartenMeadowCluster className="-mt-1.5 scale-75" />
                  </div>
                  <p className="m-0 text-left text-[13px] leading-relaxed text-foreground">{companion.text}</p>
                </div>

                {breakUntil !== null && (
                  <p className="m-0 text-xs font-medium text-amber-600 dark:text-amber-400" role="status">
                    Bạn đang nghỉ ngắn. Đồng hồ vẫn tiếp tục chạy.
                  </p>
                )}

                {remaining === 0 && (
                  <p role="status" className="m-0 text-xs text-muted-foreground">
                    {loadError ? 'Chưa xác nhận được kết thúc. Hãy thử tải lại.' : 'Đang xác nhận kết thúc với máy chủ…'}
                  </p>
                )}

                <div
                  className="flex flex-wrap items-center justify-center gap-2"
                  role="group"
                  aria-label="Thao tác trong phiên tập trung"
                >
                  <Button
                    type="button"
                    variant="outline"
                    aria-haspopup="dialog"
                    onClick={() => setTool('recovery')}
                  >
                    <StaticIcon name="sparkle" size={14} />
                    <span>Đang mắc kẹt?</span>
                  </Button>
                  <Button type="button" variant="outline" onClick={logInterruption}>
                    <AnimatedActionIcon name="alertTriangle" size={14} />
                    <span className="tabular-nums">+1 Gián đoạn ({interruptions})</span>
                  </Button>
                  <Popover open={scratchOpen} onOpenChange={setScratchOpen}>
                    <PopoverTrigger asChild>
                      <Button type="button" variant="outline">
                        <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ghi chú thoáng qua{scratchNote.trim() ? ' •' : ''}</span>
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="center" className="grid w-72 gap-2 p-3">
                      <div className="grid gap-0.5">
                        <strong className="text-xs font-semibold text-foreground">Ghi nhanh ý tưởng thoáng qua</strong>
                        <p className="m-0 text-[11px] text-muted-foreground">
                          Lưu tạm để bạn không bị phân tâm; sẽ gợi ý sẵn khi khép phiên.
                        </p>
                      </div>
                      <Textarea
                        rows={3}
                        maxLength={400}
                        aria-label="Nội dung ghi chú thoáng qua"
                        placeholder="Ví dụ: Nhớ kiểm tra lại API endpoint sau phiên này…"
                        value={scratchNote}
                        onChange={e => setScratchNote(e.target.value)}
                      />
                    </PopoverContent>
                  </Popover>
                  <Button
                    type="button"
                    disabled={remaining === 0}
                    onClick={() => {
                      if (scratchNote.trim() && !seed.trim()) {
                        setSeed(scratchNote.trim());
                      }
                      setCheckout(true);
                    }}
                  >
                    <StaticIcon name="check" size={14} />
                    <span>Khép lại chặng này</span>
                  </Button>
                </div>

                <p className="m-0 text-center text-xs text-muted-foreground">
                  Đồng hồ đồng bộ theo máy chủ · Quay lại tab khác sẽ giữ Mini-Timer ở góc.
                </p>
              </div>
            )}

            {active ? (
              <SoloToolPanel enabled={true} open={tool === 'recovery'} title="Một bước tiếp theo" onClose={() => setTool(null)}>
                <StuckRecovery
                  embedded={true}
                  microstep={microstep}
                  setMicrostep={setMicrostep}
                  seedDraft={recoverySeed}
                  setSeedDraft={setRecoverySeed}
                  breakUntil={breakUntil}
                  setBreakUntil={setBreakUntil}
                  onFinish={() => {
                    setTool(null);
                    setOutcome('stuck');
                    setCheckout(true);
                  }}
                />
              </SoloToolPanel>
            ) : (
              <Card className="w-full max-w-xl">
                <CardContent className="grid gap-4 pt-5">
                  {endedWhileEditing && (
                    <p
                      role="status"
                      className="rounded-[2px] border border-primary/25 bg-primary/8 px-3 py-2 text-xs font-medium text-foreground"
                    >
                      Chặng đã kết thúc. Ghi chú bàn giao ngữ cảnh của bạn vẫn ở đây.
                    </p>
                  )}
                  <ErrorMessage message={error} />
                  <StudyStepFields
                    step={stepText}
                    setStep={setStepText}
                    status={stepStatus}
                    setStatus={setStepStatus}
                    note={stepNote}
                    setNote={setStepNote}
                  />
                  <div className="grid gap-2">
                    <MartenNote pose="stretch">Ghi chú bàn giao ngữ cảnh — Lần sau mở từ đâu?</MartenNote>
                    <div className="grid gap-1.5">
                      <Label htmlFor={reflectionSeedId}>Ghi chú bàn giao ngữ cảnh</Label>
                      <Textarea
                        id={reflectionSeedId}
                        rows={3}
                        disabled={busy}
                        aria-describedby="session-seed-count"
                        maxLength={500}
                        value={seed}
                        onChange={e => setSeed(e.target.value)}
                      />
                    </div>
                    <p className="m-0 font-mono text-xs text-muted-foreground tabular-nums" id="session-seed-count">
                      {seed.length}/500 ký tự · Chỉ riêng bạn.
                    </p>
                    <AssistanceCoach capability="open_seed_draft" value={seed} disabled={busy} onChoose={setSeed} />
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      disabled={busy || (!seed.trim() && !studyStep) || Boolean(studyStep && !studyStep.stepText)}
                      onClick={() =>
                        void act(async () => {
                          if (studyStep) {
                            await recordStudyStep(id, { ...studyStep, ...(seed.trim() ? { openSeed: seed.trim() } : {}) });
                          } else {
                            await putSeed(seed.trim());
                          }
                          await submitTelemetrySafe(true, seed.trim() || null);
                          onNotice('Đã lưu ghi chú bàn giao và kết quả phiên tập trung.');
                          finish();
                        })
                      }
                    >
                      {busy ? 'Đang lưu…' : 'Lưu ghi nhận'}
                    </Button>
                    <Button type="button" variant="outline" disabled={busy} onClick={onReturn}>
                      Quay lại
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {checkout && active && (
              <Dialog
                title="Bạn muốn khép lại thế nào?"
                description="Mọi mức tiến độ và thời gian thực tế đều giúp Pyneath gợi ý lịch sát nhịp làm việc của bạn hơn."
                onClose={() => {
                  if (!busy) setCheckout(false);
                }}
              >
                <fieldset className="grid gap-3.5" disabled={busy}>
                  <legend className="text-xs font-medium text-muted-foreground">Chặng này thế nào?</legend>
                  <div className="grid gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(outcomes) as Outcome[]).map(value => {
                        const selected = outcome === value;
                        return (
                          <Button
                            type="button"
                            variant={selected ? 'default' : 'outline'}
                            size="sm"
                            aria-pressed={selected}
                            key={value}
                            onClick={() => setOutcome(value)}
                          >
                            {outcomes[value]}
                          </Button>
                        );
                      })}
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor={checkoutModeId}>Ghi chú bàn giao ngữ cảnh cho lần sau?</Label>
                      <AppSelect
                        id={checkoutModeId}
                        value={mode}
                        onValueChange={value => setMode(value as typeof mode)}
                        options={[...HANDOVER_MODE_OPTIONS]}
                        ariaLabel="Chế độ ghi chú bàn giao ngữ cảnh"
                      />
                    </div>
                    {mode === 'replace' && (
                      <>
                        <div className="grid gap-1.5">
                          <Label htmlFor={checkoutSeedId}>Nội dung bàn giao ngữ cảnh</Label>
                          <Textarea
                            id={checkoutSeedId}
                            ref={seedInput}
                            rows={3}
                            value={seed}
                            maxLength={500}
                            onChange={e => setSeed(e.target.value)}
                          />
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            {seed.length}/500 ký tự · Chỉ riêng bạn.
                          </span>
                        </div>
                        <AssistanceCoach
                          capability="open_seed_draft"
                          value={seed}
                          disabled={busy}
                          onChoose={value => {
                            setSeed(value);
                            requestAnimationFrame(() => seedInput.current?.focus());
                          }}
                        />
                      </>
                    )}
                  </div>
                  <StudyStepFields
                    step={stepText}
                    setStep={setStepText}
                    status={stepStatus}
                    setStatus={setStepStatus}
                    note={stepNote}
                    setNote={setStepNote}
                  />
                  <ErrorMessage message={error} />
                  <Button
                    type="button"
                    disabled={busy || !outcome || (mode === 'replace' && !seed.trim()) || Boolean(studyStep && !studyStep.stepText)}
                    onClick={() =>
                      void act(async () => {
                        const fresh = (await getSession(id)).session;
                        accept(fresh);
                        if (!canCheckOut(fresh, accountId)) {
                          setCheckout(false);
                          return;
                        }
                        const result = await checkOut(id, {
                          outcome: outcome!,
                          ...seedPayload(mode, seed),
                          ...(studyStep ? { studyStep } : {}),
                        });
                        if (mode !== 'keep') {
                          const state = await getReturnState();
                          const saved = mode === 'remove' ? state.openSeed === null : state.openSeed?.text === seed.trim();
                          if (!saved) {
                            accept(result.session);
                            setCheckout(false);
                            setError(
                              mode === 'replace'
                                ? 'Ghi chú bàn giao chưa được lưu. Nội dung vẫn ở bên dưới để bạn lưu lại.'
                                : 'Ghi chú chưa thay đổi. Bạn có thể bỏ ghi chú này tại trang Hôm nay.',
                            );
                            return;
                          }
                        }
                        await submitTelemetrySafe(outcome === 'completed', mode === 'replace' ? seed.trim() : null);
                        accept(result.session);
                        onNotice('Đã hoàn tất phiên tập trung và lưu tiến độ.');
                        finish();
                      })
                    }
                  >
                    {busy ? 'Đang lưu…' : 'Xác nhận và quay lại'}
                  </Button>
                </fieldset>
              </Dialog>
            )}
          </>
        )}
      </main>
      <SanctuaryPineMeadow progress={sessionProgress} onBreak={breakUntil !== null} className="pointer-events-none relative z-0 mt-auto w-full" />
      <ToastViewport />
    </div>
  );
}
