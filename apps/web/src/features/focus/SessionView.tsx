import { MartenNote } from "../../shared/components/marten/MartenNote";
import "./session.css";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FocusSession, StudyStepInput, TaskCategory } from "@pyneath/contracts";
import { checkOut, getReturnState, getSession, recordStudyStep } from '../../shared/api/clients/focus';
import { recordTelemetry } from '../../shared/api/clients/projects';
import { getPact } from '../../shared/api/clients/pacts';
import { putSeed } from '../../shared/api/clients/seed';
import { useSessionRealtime } from "../../shared/realtime/useSessionRealtime";
import { Dialog, ErrorMessage } from "../../shared/components/ui";
import { ThemeSelect } from "../../shared/theme/ThemeSelect";
import { AnimatedActionIcon } from "../../shared/components/icons/AnimatedActionIcon";
import { canCheckOut, outcomes, remainingSeconds, seedPayload, shouldAcceptSnapshot, type Outcome } from "./sessionState";
import { draftOwner, restoreStoredPrivateDraft } from "../../shared/auth/privateDrafts";
import { usePrivateDraft } from "../../shared/auth/usePrivateDraft";
import { AssistanceCoach } from "../assistance/public-api";
import { StuckRecovery } from './StuckRecovery';
import { MartenMascot } from "../../shared/components/marten/MartenMascot";
import { SoloToolPanel } from "./SoloToolPanel";
import "./solo.css";
import { Soundscape } from './Soundscape';
import { StudyStepFields } from './StudyStepFields';

import { ForestArrival, usePersonalForest } from "../memory/public-api";

export function SessionView({ id, accountId, onReturn, onRepeatPact }: { id: string; accountId: string; onReturn: () => void; onRepeatPact: (campId: string, pactId: string) => void; onNotice: (text: string) => void }) {
  const { refresh: refreshForest } = usePersonalForest();
  const [session, setSession] = useState<FocusSession | null>(null); const [remaining, setRemaining] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState(""); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
  const persistDraft = session?.kind === "solo";
  const [stepText, setStepText, clearStepText] = usePrivateDraft(`session:${id}:study-step`, '', { persist: persistDraft });
  const [stepStatus, setStepStatus, clearStepStatus] = usePrivateDraft<StudyStepInput['stepStatus'] | ''>(`session:${id}:study-status`, '', { persist: persistDraft });
  const [stepNote, setStepNote, clearStepNote] = usePrivateDraft(`session:${id}:study-note`, '', { persist: persistDraft });
  const [checkout, setCheckout, clearCheckout] = usePrivateDraft(`session:${id}:checkout`, false, { persist:persistDraft });
  const [outcome, setOutcome, clearOutcome] = usePrivateDraft<Outcome | null>(`session:${id}:outcome`, null, { persist:persistDraft });
  const [seed, setSeed, clearSeed] = usePrivateDraft(`session:${id}:seed`, "", { persist:persistDraft });
  const [mode, setMode, clearMode] = usePrivateDraft<"keep" | "replace" | "remove">(`session:${id}:mode`, "keep", { persist:persistDraft });
  const [microstep, setMicrostep, clearMicrostep] = usePrivateDraft(`session:${id}:microstep`, '', { persist:true });
  const [recoverySeed, setRecoverySeed, clearRecoverySeed] = usePrivateDraft(`session:${id}:recovery-seed`, '', { persist:true });
  const [breakUntil, setBreakUntil, clearBreakUntil] = usePrivateDraft<number | null>(`session:${id}:break-until`, null, { persist:true });
  const [interruptions, setInterruptions, clearInterruptions] = usePrivateDraft<number>(`session:${id}:interruptions`, 0, { persist: true });
  const finish = (stay = false) => { clearCheckout(); clearOutcome(); clearSeed(); clearMode(); clearMicrostep(); clearRecoverySeed(); clearBreakUntil(); clearInterruptions(); clearStepText(); clearStepStatus(); clearStepNote(); setCheckout(false); if (!stay) onReturn(); };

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
  const clock = useRef({ received:0, snapshot:null as FocusSession | null }); const reconciled = useRef(false);
  const accept = useCallback((value: FocusSession) => {
    if (value.id !== id || !shouldAcceptSnapshot(clock.current.snapshot, value)) return;
    clock.current = { received:performance.now(), snapshot:value };
    setRemaining(remainingSeconds(value.endsAt,value.serverNow,0)); setSession(value); setLoadError(""); setLoading(false);
  }, [id]);
  const applyPresence = useCallback((change: { sessionId: string; accountId: string; presence: FocusSession['participants'][number]['presence'] }) => {
    const current = clock.current.snapshot;
    if (!current || current.id !== change.sessionId) return;
    const next = { ...current, participants: current.participants.map(person =>
      person.accountId === change.accountId ? { ...person, presence: change.presence } : person) };
    clock.current = { ...clock.current, snapshot: next };
    setSession(next);
  }, []);
  const load = useCallback(async () => { setLoading(true); setLoadError(""); try { accept((await getSession(id)).session); } catch (e) { setLoadError((e as Error).message); } finally { setLoading(false); } }, [id,accept]);
  useEffect(() => { void load(); }, [load]);
  const realtime = useSessionRealtime(id,accept,Boolean(session && session.status === "active"),applyPresence);
  useEffect(() => {
    const tick = () => {
      const value = clock.current.snapshot; if (!value) return;
      const left = remainingSeconds(value.endsAt,value.serverNow,performance.now()-clock.current.received); setRemaining(left);
      if (left === 0 && value.status === "active" && !reconciled.current) { reconciled.current = true; void load(); }
    };
    const timer = setInterval(tick,1000); return () => clearInterval(timer);
  }, [load]);
  const submitting = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const seedInput = useRef<HTMLTextAreaElement>(null);
  const wasActive = useRef(false);
  const [endedWhileEditing, setEndedWhileEditing] = useState(false);
  const act = async (action: () => Promise<unknown>) => { if (submitting.current) return; submitting.current = true; setBusy(true); setError(""); try { await action(); } catch(e) { setError((e as Error).message); } finally { submitting.current = false; setBusy(false); } };
  const active = session ? realtime.authorized && canCheckOut(session,accountId) : false;
  useEffect(() => {
    if (session && wasActive.current && !active) {
      if (checkout) { setEndedWhileEditing(true); setCheckout(false); }
      if (!seed && recoverySeed) setSeed(recoverySeed);
      requestAnimationFrame(() => heading.current?.focus());
    }
    if (session) wasActive.current = active;
  }, [active, session, checkout, setCheckout, seed, recoverySeed, setSeed]);
  useEffect(() => {
    if (session?.status === "completed" && realtime.authorized) void refreshForest(id);
  }, [session?.status, realtime.authorized, id, refreshForest]);
  const solo = session?.kind === "solo" && realtime.authorized;
  useEffect(() => { if (session?.intention) setStepText(previous => previous || session.intention || ''); }, [session?.intention]);
  const studyStep = stepStatus ? { stepText: stepText.trim(), stepStatus, note: stepNote.trim() || null } : undefined;
  const [tool, setTool] = useState<"sound" | "recovery" | null>(null);
  useEffect(() => { if (!active) setTool(null); }, [active]);
  const mine = session?.participants.find(person => person.accountId === accountId);
  const presence = { active:"Đang tập trung", break:"Đang nghỉ", disconnected:"Mất kết nối", checked_out:"Đã khép lại", hidden:"Đã tham gia" };
  const renderSession = (
    <main className={`focus-room${solo ? " solo-session" : " site-shell forest-shell forest-session"}`}>
      <div className="focus-room__body">
        <header className="session-toolbar" aria-label="Điều khiển phiên">
          <button className="text-action session-back" disabled={busy} onClick={onReturn}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m10 5-7 7 7 7M3 12h18" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
            <span>Quay lại</span>
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <MartenMascot size="xs" pose={active ? "focus" : "happy"} />
            <ThemeSelect/>
          </div>
        </header>
        <div className="session-load-error"><ErrorMessage message={loadError} retry={load}/></div>
    {!session ? <>{loading && <p role="status">Đang nối lại phiên…</p>}<button className="secondary" onClick={onReturn}>Về điểm tiếp tục</button></>
    : !realtime.authorized ? <section className="session-ending"><h1>Quyền truy cập phiên đã thay đổi.</h1><p>Hãy quay lại để tiếp tục từ nội dung riêng của bạn.</p><button className="primary" onClick={onReturn}>Về điểm tiếp tục</button></section>
    : <><div className="session-identity"><p className="eyebrow">{session.kind === "solo" ? "PHIÊN RIÊNG" : "FOCUS PACT"}</p><h1 ref={heading} tabIndex={-1}>{active ? session.intention ?? "Có mặt cùng nhau là đủ." : "Chặng này đã khép lại."}</h1></div>
      {active && <div className="session-workbench"><div className="session-clock"><div className="session-sync"><p role="status" className="field-hint">{({ connecting:"Đang đồng bộ phiên…", live:"Đã đồng bộ với máy chủ.", reconnecting:"Đang nối lại; đồng hồ hiển thị mốc máy chủ gần nhất.", offline:"Realtime mất kết nối; đang thử đồng bộ lại." })[realtime.connection]}</p><p className="field-hint">{realtime.error}{realtime.lastSyncedAt && realtime.connection !== "live" ? ` Trạng thái gần nhất lúc ${new Date(realtime.lastSyncedAt).toLocaleTimeString()}.` : ""}</p>{realtime.connection !== "live" && <button className="text-action" onClick={realtime.retrySync}>Đồng bộ lại</button>}{remaining === 0 && <p role="status">{loadError ? "Chưa xác nhận được kết thúc. Hãy thử tải lại." : "Đang xác nhận kết thúc…"}</p>}</div><div className="focus-room__timer" role="timer" aria-live="off" aria-label="Thời gian còn lại">{String(Math.floor(remaining/60)).padStart(2,"0")}:{String(remaining%60).padStart(2,"0")}</div></div><div className="session-bottom"><div className="button-row session-actions">{<><button className="secondary" aria-haspopup="dialog" onClick={() => setTool("sound")}>Âm thanh</button><button className="secondary" aria-haspopup="dialog" onClick={() => setTool("recovery")}>Đang mắc kẹt?</button><button type="button" className="secondary" onClick={() => setInterruptions(c => c + 1)}><AnimatedActionIcon name="alertTriangle" size={18} /> <span>+1 Gián đoạn ({interruptions})</span></button></>}<button className="primary" disabled={remaining === 0} onClick={() => setCheckout(true)}>Khép lại chặng này</button>{session.kind === "pact" && <button className="secondary" disabled={realtime.connection !== "live"} onClick={() => realtime.setPresence(mine?.presence === "break" ? "active" : "break")}>{mine?.presence === "break" ? "Trở lại tập trung" : "Báo đang nghỉ"}</button>}</div><p className="field-hint">{solo ? "Rời màn hình hoặc nghỉ ngắn không dừng đồng hồ." : "Rời màn hình hoặc báo đang nghỉ không dừng đồng hồ."}</p>{solo && breakUntil !== null && <p className="solo-break-note" role="status">Bạn đang nghỉ ngắn. Đồng hồ vẫn chạy.</p>}</div></div>}
      {active && <SoloToolPanel enabled={true} open={tool === "sound"} title="Âm thanh" onClose={() => setTool(null)}><Soundscape sessionId={id} active={active} solo={solo}/></SoloToolPanel>}

      {session.kind === "pact" && <details className="forest-row-details"><summary>Người cùng chặng · {session.participants.length}</summary><ul className="session-presence">{session.participants.map(person => <li key={person.accountId}>{person.displayName ?? "Wanderer"} · {presence[person.presence]}</li>)}</ul></details>}
      {active ? <><SoloToolPanel enabled={true} open={tool === "recovery"} title="Một bước tiếp theo" onClose={() => setTool(null)}><StuckRecovery embedded={true} microstep={microstep} setMicrostep={setMicrostep} seedDraft={recoverySeed} setSeedDraft={setRecoverySeed} breakUntil={breakUntil} setBreakUntil={setBreakUntil} pact={session.kind === 'pact'} connection={realtime.connection} onPresence={realtime.setPresence} onFinish={() => { setTool(null); setOutcome('stuck'); setCheckout(true); }}/></SoloToolPanel></>
      : <section className="session-ending session-ending--reflection">{endedWhileEditing && <p role="status">Chặng đã kết thúc. Ghi chú bàn giao của bạn vẫn ở đây.</p>}<ErrorMessage message={error}/>{solo && <StudyStepFields step={stepText} setStep={setStepText} status={stepStatus} setStatus={setStepStatus} note={stepNote} setNote={setStepNote}/>}<div className="session-seed-editor"><MartenNote pose="stretch">Ghi chú bàn giao ngữ cảnh — Lần sau mở từ đâu?</MartenNote><label>Ghi chú bàn giao ngữ cảnh (Context Handover Note)<textarea disabled={busy} aria-describedby="session-seed-count" maxLength={500} value={seed} onChange={e => setSeed(e.target.value)}/></label><p className="field-hint" id="session-seed-count">{seed.length}/500 ký tự · Chỉ riêng bạn.</p><AssistanceCoach capability="open_seed_draft" value={seed} disabled={busy} onChoose={setSeed}/></div><div className="button-row session-ending-actions"><button className="primary" disabled={busy || (!seed.trim() && !studyStep) || Boolean(studyStep && !studyStep.stepText)} onClick={() => void act(async () => { if (studyStep) await recordStudyStep(id, { ...studyStep, ...(seed.trim() ? { openSeed: seed.trim() } : {}) }); else await putSeed(seed.trim()); await submitTelemetrySafe(true, seed.trim() || null); finish(); })}>{busy ? "Đang lưu…" : "Lưu ghi nhận"}</button><button className="secondary" disabled={busy} onClick={onReturn}>Quay lại</button>{session.kind === 'pact' && session.pactId && <button className="secondary" disabled={busy} onClick={() => void act(async () => { const source = (await getPact(session.pactId!)).pact; onRepeatPact(source.campId, source.id); })}>Hẹn lại Pact</button>}</div><ForestArrival/></section>}
      {checkout && active && <Dialog title="Bạn muốn khép lại thế nào?" onClose={() => { if (!busy) setCheckout(false); }}><p>Mỗi cách dừng đều có chỗ ở đây.</p><fieldset className="session-checkout-fields checkout-layout" disabled={busy}><legend>Chặng này thế nào?</legend><div className="checkout-choice"><div className="session-outcomes">{(Object.keys(outcomes) as Outcome[]).map(value => <button className="choice" aria-pressed={outcome === value} key={value} onClick={() => setOutcome(value)}>{outcomes[value]}</button>)}</div><label>Ghi chú bàn giao ngữ cảnh cho lần sau?<select value={mode} onChange={e => setMode(e.target.value as typeof mode)}><option value="keep">Giữ nguyên điểm đã có</option><option value="replace">Viết ghi chú bàn giao mới</option><option value="remove">Bỏ ghi chú đã có</option></select></label>{mode === "replace" && <><label>Nội dung bàn giao ngữ cảnh<textarea ref={seedInput} value={seed} maxLength={500} onChange={e => setSeed(e.target.value)}/><span className="field-hint">{seed.length}/500 ký tự · Chỉ riêng bạn.</span></label><AssistanceCoach capability="open_seed_draft" value={seed} disabled={busy} onChoose={value => { setSeed(value); requestAnimationFrame(() => seedInput.current?.focus()); }}/></>}</div>{solo && <StudyStepFields step={stepText} setStep={setStepText} status={stepStatus} setStatus={setStepStatus} note={stepNote} setNote={setStepNote}/>}<ErrorMessage message={error}/><button className="primary" disabled={busy || !outcome || (mode === "replace" && !seed.trim()) || Boolean(studyStep && !studyStep.stepText)} onClick={() => void act(async () => { const fresh = (await getSession(id)).session; accept(fresh); if (!canCheckOut(fresh,accountId)) { setCheckout(false); return; } const result = await checkOut(id,{ outcome:outcome!, ...seedPayload(mode,seed), ...(solo && studyStep ? { studyStep } : {}) });
        if (mode !== "keep") {
          const state = await getReturnState();
          const saved = mode === "remove" ? state.openSeed === null : state.openSeed?.text === seed.trim();
          if (!saved) { accept(result.session); setCheckout(false); setError(mode === "replace" ? "Ghi chú bàn giao chưa được lưu. Nội dung vẫn ở bên dưới để bạn lưu lại." : "Ghi chú chưa thay đổi. Bạn có thể bỏ điểm này tại trang Quay lại."); return; }
        }
        await submitTelemetrySafe(outcome === 'completed', mode === 'replace' ? seed.trim() : null);
        if (result.session.status === "completed") void refreshForest(id);
        accept(result.session); finish(session.kind === 'pact'); })}>{busy ? "Đang lưu…" : "Xác nhận và quay lại"}</button></fieldset></Dialog>}
    </>}
  </div></main>);
  return renderSession;
}
