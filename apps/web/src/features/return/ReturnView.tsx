import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ScheduleBlock, TaskCategory, TaskNode } from '@pyneath/contracts';
import { StartHelp } from "./StartHelp";
import "./return.css";
import { ApiRequestError } from '../../shared/api/transport';
import { deleteSeed, putSeed } from '../../shared/api/clients/seed';
import { getProfile, updateProfile } from '../../shared/api/clients/profile';
import { getReturnState, startSolo } from '../../shared/api/clients/focus';
import { listScheduleBlocks, listTasks } from '../../shared/api/clients/projects';
import { newRequestKey } from '../../shared/api/requestKey';
import { stableRequestKey } from "../../shared/api/requestKey";
import { useResource } from "../../shared/api/useResource";
import { Dialog, DurationPicker, ErrorMessage, type Duration } from "../../shared/components/ui";
import { deviceTimezone, formatTime, validTimezone } from "../../shared/time";
import { usePrivateDraft } from "../../shared/auth/usePrivateDraft";
import { AssistanceCoach } from "../assistance/public-api";
import { PresetFocus } from './PresetFocus';
import type { SoundId } from '../focus/controls-api';
import { draftOwner, writePrivateDraft } from '../../shared/auth/privateDrafts';
import { FirstTimeHint } from '../../shared/components/FirstTimeHint';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';

import { MartenMascot } from "../../shared/components/marten/MartenMascot";

function ReturnNote({ children }: { children: ReactNode }) {
  return <div className="return-marten-note"><MartenMascot size="sm" pose="idle" /><p>{children}</p></div>;
}

const loadReturn = async () => {
  const [state, profile] = await Promise.all([getReturnState(), getProfile()]);
  return { ...state, timezone: profile.profile?.timezone ?? deviceTimezone() };
};
function ReturnSchedule({ state, onPact }: { state: Awaited<ReturnType<typeof loadReturn>>; onPact: (id: string) => void }) {
  const [expanded, setExpanded] = useState(() => state.upcomingPacts.length > 0);
  return <aside className="return-schedule" aria-label="Cuộc hẹn sắp tới">
    <details className="forest-row-details" open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}>
      <summary><svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 5h14v16H5zM8 2v6m8-6v6M5 11h14m-10 4h2m3 0h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg><span>Cuộc hẹn sắp tới</span><span className="return-schedule-count">{state.upcomingPacts.length}</span><span className="return-schedule-chevron" aria-hidden="true"/></summary>
      {state.upcomingPacts.length > 0 ? <><p className="field-hint">Những cuộc hẹn đã nhận lời · {state.timezone}</p><ul className="return-appointments">{state.upcomingPacts.map(pact => <li key={pact.id}><button onClick={() => onPact(pact.id)}><span>{formatTime(pact.startsAt,state.timezone)}</span><span className="field-hint">{pact.durationMinutes} phút · Xem cuộc hẹn</span></button></li>)}</ul></> : <p className="muted">Chưa có cuộc hẹn nào đã nhận lời. Bạn có thể dành chặng này cho riêng mình.</p>}
    </details>
  </aside>;
}
export function ReturnView({ onSession, onPact }: { onSession: (id: string) => void; onPact: (id: string) => void; onNotice: (text: string) => void }) {
  const resource = useResource(loadReturn); const state = resource.data;
  const [intention, setIntention, clearIntention] = usePrivateDraft("return:intention", "", { persist:true });
  const [duration, setDuration, clearDuration] = usePrivateDraft<Duration>("return:duration", 10, { persist:true });
  const [sound, setSound] = usePrivateDraft<SoundId | null>('return:soundscape',null,{persist:true});
  const [editing, setEditing, clearEditing] = usePrivateDraft("return:editing", false, { persist:true });
  const [startRequest, setStartRequest, clearStartRequest] = usePrivateDraft<{ payload:string; key:string } | null>("return:start-request", null, { persist:true });
  const [seedDraft, setSeedDraft, clearSeedDraft] = usePrivateDraft("return:seed-replacement", "", { persist:true });
  const [editingSeed, setEditingSeed, clearEditingSeed] = usePrivateDraft("return:editing-seed", false, { persist:true });
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [confirm, setConfirm] = useState(false);
  const [timezone, setTimezone] = useState(deviceTimezone); const input = useRef<HTMLTextAreaElement>(null); const seedEditTrigger = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const [todayTasks, setTodayTasks] = useState<TaskNode[]>([]);
  const [todayBlocks, setTodayBlocks] = useState<ScheduleBlock[]>([]);

  useEffect(() => {
    let active = true;
    const now = new Date();
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0)).toISOString();
    const dayEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59)).toISOString();
    void Promise.all([listTasks(), listScheduleBlocks(dayStart, dayEnd)])
      .then(([tRes, bRes]) => {
        if (!active) return;
        setTodayTasks(tRes.tasks.filter(t => t.status !== 'done').slice(0, 6));
        setTodayBlocks(bRes.blocks.slice(0, 6));
      })
      .catch(() => {
        // Optional workspace quick-launch feed; manual focus remains available.
      });
    return () => {
      active = false;
    };
  }, []);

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
      writePrivateDraft(draftOwner(), `session:${value.session.id}:soundscape`, sound, true);
      writePrivateDraft(
        draftOwner(),
        `session:${value.session.id}:telemetry-meta`,
        JSON.stringify({ taskId, category }),
        true,
      );
      onSession(value.session.id);
    });
  };
  const beginEditing = (fromSeed: boolean) => {
    setEditingSeed(false); clearEditingSeed();
    setEditing(true); setError("");
    clearStartRequest();
    const text = fromSeed ? state?.openSeed?.text ?? "" : "";
    setIntention(text.length <= 280 ? text : "");
    if (text.length > 280) setError("Điểm tiếp tục dài hơn 280 ký tự. Hãy viết gọn việc bạn muốn bắt đầu bên dưới.");
    requestAnimationFrame(() => input.current?.focus());
  };
  const beginSeedEditing = () => {
    clearStartRequest(); clearEditing(); setEditingSeed(true); setError("");
    setSeedDraft(state?.openSeed?.text ?? "");
  };
  const closeSeedEditor = () => {
    setEditingSeed(false); clearSeedDraft(); clearEditingSeed(); setError("");
    requestAnimationFrame(() => seedEditTrigger.current?.focus());
  };
  const perform = async (action: () => Promise<unknown>) => {
    if (submitting.current) return; submitting.current = true; setBusy(true); setError("");
    try { await action(); } catch (e) { setError((e as Error).message); } finally { submitting.current = false; setBusy(false); }
  };
  if (!state) return <div className="return-page return-loading"><p className="eyebrow">QUAY LẠI</p><ErrorMessage message={resource.error} retry={resource.reload}/>{resource.loading && <p role="status">Đang tìm điểm bạn đã dừng…</p>}</div>;
  return <div className="return-page"><ErrorMessage message={resource.error} retry={resource.reload}/>{!state.activeSession && state.profileReady && <section className="page-intro"><p className="eyebrow">QUAY LẠI</p><h1>{state.openSeed ? "Lần trước bạn dừng ở đây." : "Một việc nhỏ, ngay lúc này."}</h1><ReturnNote>{state.openSeed ? "Bạn có thể tiếp tục từ đây, hoặc chọn việc khác." : "Chọn một việc đủ nhỏ để bắt đầu."}</ReturnNote></section>}<div className="return-grid"><div className="return-main">
    {state.activeSession ? <section className="return-panel return-resume"><p className="eyebrow">PHIÊN ĐANG MỞ</p><h1>Bạn đang có một chặng chưa khép lại.</h1><ReturnNote>Một chặng đang đợi bạn tiếp tục.</ReturnNote><button className="primary" onClick={() => onSession(state.activeSession!.id)}>Quay lại phiên</button></section>
    : !state.profileReady ? <form className="return-panel return-composer" aria-busy={busy} onSubmit={e => { e.preventDefault(); void perform(async () => { await updateProfile({ timezone }); await resource.reload(); }); }}><p className="eyebrow">BƯỚC ĐẦU TIÊN</p><h1>Giờ địa phương của bạn.</h1><p>Kiểm tra múi giờ để Pyneath hiển thị đúng lịch hẹn.</p>{state.openSeed && <div className="return-seed"><p className="eyebrow">ĐIỂM TIẾP TỤC ĐÃ LƯU</p><blockquote>{state.openSeed.text}</blockquote><p className="field-hint">Điểm này đã được lưu riêng cho bạn.</p></div>}<label>Múi giờ IANA<input value={timezone} onChange={e => setTimezone(e.target.value)} placeholder="Asia/Ho_Chi_Minh" required /></label><ErrorMessage message={error}/><button className="primary" disabled={busy || !validTimezone(timezone)}>{busy ? "Đang lưu…" : "Xác nhận múi giờ"}</button></form>
    : <>
      {state.openSeed && <section className="return-seed"><p className="eyebrow">ĐIỂM TIẾP TỤC · CONTEXT HANDOVER NOTE</p><FirstTimeHint compact topic="seed" title="Ghi chú bàn giao ngữ cảnh là gì?">Một câu riêng để biết lần sau bắt đầu từ đâu khi mở lại phiên Pomodoro. Bạn có thể tiếp tục, thay hoặc xóa; Camp không nhìn thấy.</FirstTimeHint>{!editingSeed && <blockquote>{state.openSeed.text}</blockquote>}{editingSeed ? <form className="return-seed-editor" aria-busy={busy} onSubmit={event => { event.preventDefault(); void perform(async () => {
        const saved = await putSeed(seedDraft.trim());
        resource.setData(current => current ? { ...current, openSeed:saved.openSeed } : current);
        closeSeedEditor();
      }); }}><label>Thay điểm tiếp tục<textarea autoFocus value={seedDraft} maxLength={500} required onChange={event => setSeedDraft(event.target.value)} aria-describedby="return-seed-count" /></label><p className="field-hint" id="return-seed-count">{seedDraft.length}/500 ký tự · Chỉ riêng bạn.</p><ErrorMessage message={error}/><div className="button-row"><button className="primary" disabled={busy || !seedDraft.trim()}>{busy ? "Đang lưu…" : "Lưu điểm mới"}</button><button type="button" className="text-action" disabled={busy} onClick={closeSeedEditor}>Hủy</button></div></form> : !editing && <div className="button-row"><button className="primary" onClick={() => beginEditing(true)}>Tiếp tục từ đây</button><button className="text-action" onClick={() => beginEditing(false)}>Bắt đầu việc khác</button><button ref={seedEditTrigger} className="text-action" onClick={beginSeedEditing}>Thay điểm này</button></div>}{!editingSeed && <button className="text-action" disabled={busy} onClick={() => { setError(""); setConfirm(true); }}>Bỏ điểm này</button>}</section>}
      {(!state.openSeed || editing) && <form className="return-panel return-composer" aria-busy={busy} onSubmit={e => { e.preventDefault(); void perform(async () => {
        const payload = { intention:intention.trim(), durationMinutes:duration };
        const request = stableRequestKey(startRequest, payload, newRequestKey);
        if (request !== startRequest) setStartRequest(request);
        try { const value = await startSolo(payload, request.key); writePrivateDraft(draftOwner(), `session:${value.session.id}:soundscape`, sound, true); writePrivateDraft(draftOwner(), `session:${value.session.id}:telemetry-meta`, JSON.stringify({ taskId: null, category: 'deep_work' }), true); clearStartRequest(); clearIntention(); clearDuration(); clearEditing(); onSession(value.session.id); }
        catch (failure) { if (failure instanceof ApiRequestError && failure.status === 409) await resource.reload(); throw failure; }
      }); }}><fieldset className="return-fields" disabled={busy}><label>Việc nhỏ bạn muốn bắt đầu<textarea ref={input} placeholder="Ví dụ: đọc một phần đề cương ôn tập" value={intention} required maxLength={280} onChange={e => { clearStartRequest(); setIntention(e.target.value); }} aria-describedby="intention-count" /></label><p className="field-hint" id="intention-count">{intention.length}/280 ký tự · Chỉ riêng bạn nhìn thấy.</p><DurationPicker value={duration} onChange={value => { clearStartRequest(); setDuration(value); }}/><ErrorMessage message={confirm ? "" : error}/><button className="primary" disabled={busy || !intention.trim()}>{busy ? "Đang mở phiên…" : "Bắt đầu phiên"}</button><StartHelp value={intention} onChoose={value => { clearStartRequest(); setIntention(value); requestAnimationFrame(() => input.current?.focus()); }}/><details className="return-options"><summary>Âm thanh và lựa chọn thường dùng</summary><PresetFocus duration={duration} setDuration={setDuration} sound={sound} setSound={setSound}/></details></fieldset></form>}
      {(todayBlocks.length > 0 || todayTasks.length > 0) && (
        <section className="return-panel" style={{ marginTop: '16px' }} aria-label="Việc và khối lịch hôm nay">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <div>
              <p className="eyebrow" style={{ margin: 0 }}>HÔM NAY &amp; POMODORO HUB</p>
              <h2 style={{ margin: '4px 0 0', fontSize: '1.15rem' }}>Vào nhanh từ Task DAG &amp; Lịch</h2>
            </div>
            <a href="#projects" className="text-action">Mở Dự án <StaticIcon name="arrowRight" size={16} /></a>
          </div>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '8px' }}>
            {todayBlocks.map(blk => (
              <li key={blk.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', padding: '10px 12px', border: '1px solid var(--line)', borderRadius: '10px', background: 'var(--surface)' }}>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ display: 'block' }}>{blk.title}</strong>
                  <span className="field-hint">
                    {blk.startAt.slice(11, 16)}–{blk.endAt.slice(11, 16)} · {blk.source === 'cpsat' ? 'CP-SAT' : 'Thủ công'}
                  </span>
                </div>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => launchTaskFocus(blk.title, Math.max(5, Math.round((Date.parse(blk.endAt) - Date.parse(blk.startAt)) / 60000)), blk.taskId ?? null, 'deep_work')}
                >
                  <StaticIcon name="play" size={16} />
                  <span>Focus</span>
                </button>
              </li>
            ))}
            {todayBlocks.length === 0 && todayTasks.map(task => (
              <li key={task.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', padding: '10px 12px', border: '1px solid var(--line)', borderRadius: '10px', background: 'var(--surface)' }}>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ display: 'block' }}>{task.title}</strong>
                  <span className="field-hint">
                    {task.calibratedMinutes ?? task.estimatedMinutes} phút · Tải {task.cognitiveLoad}/3
                  </span>
                </div>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => launchTaskFocus(task.title, task.calibratedMinutes ?? task.estimatedMinutes, task.id, task.category)}
                >
                  <StaticIcon name="play" size={16} />
                  <span>Focus</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <FirstTimeHint compact topic="focus" title="Focus hoạt động thế nào?">Viết một ý định nhỏ, chọn thời lượng rồi bấm Bắt đầu. Đồng hồ theo máy chủ; đóng tab không khép phiên.</FirstTimeHint>
    </>}
    </div><div className="return-context"><ReturnSchedule state={state} onPact={onPact}/><AssistanceCoach capability="assisted_start" value={intention} disabled={busy} onChoose={value => { clearStartRequest(); setIntention(value); requestAnimationFrame(() => input.current?.focus()); }}/><aside className="return-dashboard-shortcut"><h2>Nhìn lại chặng học</h2><p>Các bước và phiên đã qua được sắp theo ngày trong Dashboard.</p><a href="#dashboard" className="secondary">Xem Dashboard <span aria-hidden="true">↗</span></a></aside></div></div>
    {confirm && <Dialog title="Bỏ điểm tiếp tục này?" onClose={() => { if (!busy) setConfirm(false); }}><p>Bạn có thể viết điểm mới sau phiên tiếp theo.</p><button className="danger" disabled={busy} onClick={() => void perform(async () => { await deleteSeed(); setConfirm(false); await resource.reload(); })}>Bỏ điểm tiếp tục</button><ErrorMessage message={error}/></Dialog>}
  </div>;
}
