import { useEffect, useRef, useState, type ReactNode } from 'react';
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
import { FirstTimeHint } from '../../shared/components/FirstTimeHint';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { Dialog, DurationPicker, ErrorMessage, type Duration } from '../../shared/components/ui';
import { deviceTimezone, validTimezone } from '../../shared/time';
import { AssistanceCoach, setReplanHandoff } from '../assistance/public-api';
import type { SoundId } from '../focus/controls-api';
import { PresetFocus } from './PresetFocus';
import './return.css';
import { StartHelp } from './StartHelp';

function ReturnNote({ children }: { children: ReactNode }) {
  return (
    <div className="return-marten-note">
      <MartenMascot size="sm" pose="idle" />
      <p>{children}</p>
    </div>
  );
}

const loadReturn = async () => {
  const [state, profile] = await Promise.all([getReturnState(), getProfile()]);
  return { ...state, timezone: profile.profile?.timezone ?? deviceTimezone() };
};

export function ReturnView({
  onSession,
  onNavigate,
}: {
  onSession: (id: string) => void;
  onNavigate: (view: string) => void;
  onNotice: (text: string) => void;
}) {
  const resource = useResource(loadReturn);
  const state = resource.data;
  const [intention, setIntention, clearIntention] = usePrivateDraft('return:intention', '', { persist: true });
  const [duration, setDuration, clearDuration] = usePrivateDraft<Duration>('return:duration', 10, { persist: true });
  const [sound, setSound] = usePrivateDraft<SoundId | null>('return:soundscape', null, { persist: true });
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

  const triggerDynamicReplan = () => {
    const nowTime = new Date().toISOString().slice(11, 16);
    const pendingTitles = [
      ...todayBlocks.map(b => `${b.title} (${b.startAt.slice(11, 16)}-${b.endAt.slice(11, 16)})`),
      ...todayTasks.slice(0, 4).map(t => `${t.title} (~${t.calibratedMinutes ?? t.estimatedMinutes}p)`),
    ];
    const prompt = pendingTitles.length
      ? `Hiện tại đã ${nowTime} UTC và mình bị trễ lịch. Hãy giúp mình tái lập lịch (Dynamic Re-plan) các đầu việc còn lại hôm nay bằng OR-Tools CP-SAT sao cho vẫn bảo vệ cứng các khung giờ Thói quen: ${pendingTitles.slice(0, 6).join(', ')}.`
      : `Hiện tại đã ${nowTime} UTC và mình bị trễ lịch. Hãy sắp xếp lại lịch các công việc còn dang dở trong hôm nay bằng CP-SAT và giữ nguyên các khung giờ Thói quen cố định.`;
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
    if (text.length > 280) setError('Ghi chú bàn giao dài hơn 280 ký tự. Hãy viết gọn việc bạn muốn bắt đầu bên dưới.');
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
      <div className="return-page return-loading">
        <p className="eyebrow">HÔM NAY &amp; POMODORO</p>
        <ErrorMessage message={resource.error} retry={resource.reload} />
        {resource.loading && <p role="status">Đang tải không gian làm việc hôm nay…</p>}
      </div>
    );
  }

  return (
    <div className="return-page">
      <ErrorMessage message={resource.error} retry={resource.reload} />
      {!state.activeSession && state.profileReady && (
        <section className="page-intro">
          <p className="eyebrow">HÔM NAY &amp; POMODORO</p>
          <h1>{state.openSeed ? 'Tiếp nối ngay từ bàn giao trước.' : 'Một việc nhỏ, ngay lúc này.'}</h1>
          <ReturnNote>
            {state.openSeed
              ? 'Bạn có thể tiếp tục từ ghi chú bàn giao ngữ cảnh bên dưới, hoặc chọn khối việc hôm nay.'
              : 'Chọn một việc đủ nhỏ hoặc một khối CP-SAT trong ngày để bắt đầu Pomodoro.'}
          </ReturnNote>
        </section>
      )}
      <div className="return-grid">
        <div className="return-main">
          {state.activeSession ? (
            <section className="return-panel return-resume">
              <p className="eyebrow">PHIÊN ĐANG MỞ</p>
              <h1>Bạn đang có một chặng Pomodoro chưa khép lại.</h1>
              <ReturnNote>Một chặng tập trung đang đợi bạn tiếp tục.</ReturnNote>
              <button className="primary" onClick={() => onSession(state.activeSession!.id)}>
                Quay lại phiên
              </button>
            </section>
          ) : !state.profileReady ? (
            <form
              className="return-panel return-composer"
              aria-busy={busy}
              onSubmit={e => {
                e.preventDefault();
                void perform(async () => {
                  await updateProfile({ timezone });
                  await resource.reload();
                });
              }}
            >
              <p className="eyebrow">BƯỚC ĐẦU TIÊN</p>
              <h1>Giờ địa phương của bạn.</h1>
              <p>Xác nhận múi giờ IANA để Pyneath tính đường cong năng lượng E(h) và xếp lịch CP-SAT chính xác.</p>
              {state.openSeed && (
                <div className="return-seed">
                  <p className="eyebrow">GHI CHÚ BÀN GIAO NGỮ CẢNH</p>
                  <blockquote>{state.openSeed.text}</blockquote>
                  <p className="field-hint">Bản ghi này chỉ riêng bạn nhìn thấy.</p>
                </div>
              )}
              <label>
                Múi giờ IANA
                <input value={timezone} onChange={e => setTimezone(e.target.value)} placeholder="Asia/Ho_Chi_Minh" required />
              </label>
              <ErrorMessage message={error} />
              <button className="primary" disabled={busy || !validTimezone(timezone)}>
                {busy ? 'Đang lưu…' : 'Xác nhận múi giờ'}
              </button>
            </form>
          ) : (
            <>
              {state.openSeed && (
                <section className="return-seed">
                  <p className="eyebrow">GHI CHÚ BÀN GIAO NGỮ CẢNH · CONTEXT HANDOVER</p>
                  <FirstTimeHint compact topic="seed" title="Ghi chú bàn giao ngữ cảnh là gì?">
                    Một câu nhắn ngắn do bạn để lại sau phiên Pomodoro trước để lần sau quay lại làm việc không mất đà.
                  </FirstTimeHint>
                  {!editingSeed && <blockquote>{state.openSeed.text}</blockquote>}
                  {editingSeed ? (
                    <form
                      className="return-seed-editor"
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
                      <label>
                        Cập nhật ghi chú bàn giao
                        <textarea
                          autoFocus
                          value={seedDraft}
                          maxLength={500}
                          required
                          onChange={event => setSeedDraft(event.target.value)}
                          aria-describedby="return-seed-count"
                        />
                      </label>
                      <p className="field-hint" id="return-seed-count">
                        {seedDraft.length}/500 ký tự · Chỉ riêng bạn.
                      </p>
                      <ErrorMessage message={error} />
                      <div className="button-row">
                        <button className="primary" disabled={busy || !seedDraft.trim()}>
                          {busy ? 'Đang lưu…' : 'Lưu ghi chú mới'}
                        </button>
                        <button type="button" className="text-action" disabled={busy} onClick={closeSeedEditor}>
                          Hủy
                        </button>
                      </div>
                    </form>
                  ) : (
                    !editing && (
                      <div className="button-row">
                        <button className="primary" onClick={() => beginEditing(true)}>
                          Tiếp tục từ bàn giao
                        </button>
                        <button className="text-action" onClick={() => beginEditing(false)}>
                          Bắt đầu việc khác
                        </button>
                        <button ref={seedEditTrigger} className="text-action" onClick={beginSeedEditing}>
                          Sửa ghi chú
                        </button>
                      </div>
                    )
                  )}
                  {!editingSeed && (
                    <button
                      className="text-action"
                      disabled={busy}
                      onClick={() => {
                        setError('');
                        setConfirm(true);
                      }}
                    >
                      Xóa ghi chú này
                    </button>
                  )}
                </section>
              )}

              {(!state.openSeed || editing) && (
                <form
                  className="return-panel return-composer"
                  aria-busy={busy}
                  onSubmit={e => {
                    e.preventDefault();
                    void perform(async () => {
                      const payload = { intention: intention.trim(), durationMinutes: duration };
                      const request = stableRequestKey(startRequest, payload, newRequestKey);
                      if (request !== startRequest) setStartRequest(request);
                      try {
                        const value = await startSolo(payload, request.key);
                        writePrivateDraft(draftOwner(), `session:${value.session.id}:soundscape`, sound, true);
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
                        onSession(value.session.id);
                      } catch (failure) {
                        if (failure instanceof ApiRequestError && failure.status === 409) await resource.reload();
                        throw failure;
                      }
                    });
                  }}
                >
                  <fieldset className="return-fields" disabled={busy}>
                    <label>
                      Mục tiêu phiên tập trung này
                      <textarea
                        ref={input}
                        placeholder="Ví dụ: viết xong phần thiết kế bộ giải CP-SAT trong Chương 3"
                        value={intention}
                        required
                        maxLength={280}
                        onChange={e => {
                          clearStartRequest();
                          setIntention(e.target.value);
                        }}
                        aria-describedby="intention-count"
                      />
                    </label>
                    <p className="field-hint" id="intention-count">
                      {intention.length}/280 ký tự · Chỉ riêng bạn nhìn thấy.
                    </p>
                    <DurationPicker
                      value={duration}
                      onChange={value => {
                        clearStartRequest();
                        setDuration(value);
                      }}
                    />
                    <ErrorMessage message={confirm ? '' : error} />
                    <button className="primary" disabled={busy || !intention.trim()}>
                      {busy ? 'Đang mở phiên…' : 'Bắt đầu Pomodoro'}
                    </button>
                    <StartHelp
                      value={intention}
                      onChoose={value => {
                        clearStartRequest();
                        setIntention(value);
                        requestAnimationFrame(() => input.current?.focus());
                      }}
                    />
                    <details className="return-options">
                      <summary>Âm thanh và thời lượng mặc định</summary>
                      <PresetFocus duration={duration} setDuration={setDuration} sound={sound} setSound={setSound} />
                    </details>
                  </fieldset>
                </form>
              )}

              {(todayBlocks.length > 0 || todayTasks.length > 0) && (
                <section className="return-panel" style={{ marginTop: '16px' }} aria-label="Việc và khối lịch hôm nay">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                    <div>
                      <p className="eyebrow" style={{ margin: 0 }}>
                        HÔM NAY &amp; POMODORO HUB
                      </p>
                      <h2 style={{ margin: '4px 0 0', fontSize: '1.15rem' }}>Vào nhanh từ Task DAG &amp; Lịch</h2>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <button type="button" className="secondary" onClick={triggerDynamicReplan}>
                        <StaticIcon name="sparkle" size={16} />
                        <span>Trễ lịch? Re-plan ngay</span>
                      </button>
                      <a href="#projects" className="text-action">
                        Mở Dự án <StaticIcon name="arrowRight" size={16} />
                      </a>
                    </div>
                  </div>
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '8px' }}>
                    {todayBlocks.map(blk => (
                      <li
                        key={blk.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '10px 12px',
                          border: '1px solid var(--line)',
                          borderRadius: '10px',
                          background: 'var(--surface)',
                        }}
                      >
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
                          onClick={() =>
                            launchTaskFocus(
                              blk.title,
                              Math.max(5, Math.round((Date.parse(blk.endAt) - Date.parse(blk.startAt)) / 60000)),
                              blk.taskId ?? null,
                              'deep_work',
                            )
                          }
                        >
                          <StaticIcon name="play" size={16} />
                          <span>Focus</span>
                        </button>
                      </li>
                    ))}
                    {todayBlocks.length === 0 &&
                      todayTasks.map(task => (
                        <li
                          key={task.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '10px 12px',
                            border: '1px solid var(--line)',
                            borderRadius: '10px',
                            background: 'var(--surface)',
                          }}
                        >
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

              <FirstTimeHint compact topic="focus" title="Pomodoro cá nhân hoạt động thế nào?">
                Chọn 1 việc nhỏ hoặc bấm Focus trên khối CP-SAT. Thời lượng thực tế và gián đoạn được lưu vào Telemetry để bộ giải lập lịch chính xác hơn.
              </FirstTimeHint>
            </>
          )}
        </div>
        <div className="return-context">
          <AssistanceCoach
            capability="assisted_start"
            value={intention}
            disabled={busy}
            onChoose={value => {
              clearStartRequest();
              setIntention(value);
              requestAnimationFrame(() => input.current?.focus());
            }}
          />
          <aside className="return-dashboard-shortcut">
            <h2>Phân tích &amp; Hiệu chỉnh</h2>
            <p>Xem sai số ước lượng Empirical Bayes, đường cong năng lượng E(h) và nhật ký các phiên đã qua.</p>
            <a href="#dashboard" className="secondary">
              Mở Phân tích Hiệu chỉnh <span aria-hidden="true">↗</span>
            </a>
          </aside>
        </div>
      </div>

      {confirm && (
        <Dialog
          title="Xóa ghi chú bàn giao ngữ cảnh?"
          onClose={() => {
            if (!busy) setConfirm(false);
          }}
        >
          <p>Bạn có thể viết ghi chú bàn giao mới sau phiên Pomodoro tiếp theo.</p>
          <button
            className="danger"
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
          </button>
          <ErrorMessage message={error} />
        </Dialog>
      )}
    </div>
  );
}
