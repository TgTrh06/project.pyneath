import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FocusSession, StudyStepInput, TaskCategory } from '@pyneath/contracts';
import { checkOut, getReturnState, getSession, recordStudyStep } from '../../shared/api/clients/focus';
import { recordTelemetry } from '../../shared/api/clients/projects';
import { putSeed } from '../../shared/api/clients/seed';
import { draftOwner, restoreStoredPrivateDraft } from '../../shared/auth/privateDrafts';
import { usePrivateDraft } from '../../shared/auth/usePrivateDraft';
import { AnimatedActionIcon } from '../../shared/components/icons/AnimatedActionIcon';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { SanctuaryPineMeadow } from '../../shared/components/botanical/PineGrassAccents';
import { MartenMascot, type MartenMascotPose } from '../../shared/components/marten/MartenMascot';
import { MartenNote } from '../../shared/components/marten/MartenNote';
import { ToastViewport } from '../../shared/components/toast/ToastViewport';
import { AppSelect, Button, Card, CardContent, Dialog, ErrorMessage, Label, Textarea } from '../../shared/components/ui';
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
    return {
      pose: 'focus',
      text: 'Mình đang giữ nhịp đồng hồ cùng bạn. Tập trung trọn vẹn vào một bước nhỏ ngay trước mắt.',
    };
  }, [active, breakUntil, recentInterruptCue, remaining]);

  const logInterruption = () => {
    setInterruptions(c => c + 1);
    setRecentInterruptCue(true);
    onNotice('Đã ghi nhận +1 lần gián đoạn.');
  };

  return (
    <div className="ethereal-sky relative flex min-h-dvh flex-col overflow-x-hidden bg-background text-foreground">
      <div aria-hidden="true" className="workspace-pixel-grid pointer-events-none absolute inset-0 z-0" />
      <header
        className="relative z-10 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border/50 bg-background/70 px-4 backdrop-blur-md sm:px-6"
        aria-label="Điều khiển phiên"
      >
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

        <ThemeSelect />
      </header>

      <main
        className="relative z-10 flex flex-1 flex-col items-center justify-center gap-6 px-4 pb-24 sm:px-6"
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
              <div className="flex w-full max-w-xl flex-col items-center gap-5">
                <OrbitalDial
                  remaining={remaining}
                  totalSeconds={totalSeconds}
                  onBreak={breakUntil !== null}
                  reconciling={remaining === 0}
                />

                <div className="flex max-w-md items-center justify-center gap-2.5 text-center">
                  <MartenMascot size="xs" pose={companion.pose} />
                  <p className="m-0 text-[13px] text-muted-foreground">{companion.text}</p>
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
                    size="lg"
                    aria-haspopup="dialog"
                    onClick={() => setTool('recovery')}
                  >
                    <StaticIcon name="sparkle" size={14} />
                    <span>Đang mắc kẹt?</span>
                  </Button>
                  <Button type="button" variant="outline" size="lg" onClick={logInterruption}>
                    <AnimatedActionIcon name="alertTriangle" size={15} />
                    <span className="tabular-nums">+1 Gián đoạn ({interruptions})</span>
                  </Button>
                  <Button type="button" size="lg" disabled={remaining === 0} onClick={() => setCheckout(true)}>
                    <StaticIcon name="check" size={14} />
                    <span>Khép lại chặng này</span>
                  </Button>
                </div>

                <p className="m-0 text-center text-xs text-muted-foreground">
                  Đồng hồ đồng bộ theo máy chủ · Quay lại tab khác sẽ giữ Mini-Timer ở góc.
                </p>

                <SanctuaryPineMeadow progress={sessionProgress} onBreak={breakUntil !== null} className="mt-2" />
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
      <SanctuaryPineMeadow progress={sessionProgress} className="pointer-events-none z-0" />
      <ToastViewport />
    </div>
  );
}
