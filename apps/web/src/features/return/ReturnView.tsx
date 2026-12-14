import { useEffect, useMemo, useRef, useState } from 'react';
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
import { Dialog, DurationPicker, ErrorMessage, type Duration } from '../../shared/components/ui';
import { clearActiveFocusSession, setActiveFocusSession } from '../../shared/focus/activeSessionStore';
import { deviceTimezone, validTimezone } from '../../shared/time';
import { setReplanHandoff } from '../assistance/public-api';
import { PresetFocus } from './PresetFocus';
import './return.css';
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
      <div className="return-page return-loading">
        <h1>Hôm nay</h1>
        <ErrorMessage message={resource.error} retry={resource.reload} />
        {resource.loading && <p role="status">Đang tải không gian làm việc hôm nay…</p>}
      </div>
    );
  }

  return (
    <div className="return-page">
      <header className="desk-header-bar">
        <div className="workspace-compact-title">
          <h1>Hôm nay</h1>
          <span className="compact-metric-pill" style={{ textTransform: 'capitalize' }}>
            {todayLabel}
          </span>
        </div>
        {(todayBlocks.length > 0 || todayTasks.length > 0) && (
          <button type="button" className="secondary" onClick={triggerDynamicReplan}>
            <StaticIcon name="sparkle" size={16} />
            <span>Sắp xếp lại lịch</span>
          </button>
        )}
      </header>

      <ErrorMessage message={resource.error} retry={resource.reload} />

      <div className="desk-spread">
        <div className="desk-page-left">
          {state.activeSession ? (
            <section className="return-panel return-resume">
              <h2 style={{ margin: '0 0 8px' }}>Bạn đang có một phiên tập trung chưa hoàn tất.</h2>
              <p className="field-hint">Bấm tiếp tục để quay lại bộ đếm giờ.</p>
              <button className="primary" onClick={() => onSession(state.activeSession!.id)}>
                Tiếp tục phiên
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
              <h2 style={{ margin: '0 0 6px' }}>Xác nhận múi giờ của bạn</h2>
              <p className="field-hint" style={{ marginTop: 0 }}>
                Dùng để tính nhịp tập trung theo giờ và sắp xếp lịch đúng với giờ địa phương.
              </p>
              {state.openSeed && (
                <div className="return-seed">
                  <strong>Ghi chú tiếp nối</strong>
                  <blockquote>{state.openSeed.text}</blockquote>
                </div>
              )}
              <label>
                Múi giờ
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
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <strong>Ghi chú tiếp nối từ phiên trước</strong>
                    <button
                      type="button"
                      className="text-action"
                      disabled={busy}
                      onClick={() => {
                        setError('');
                        setConfirm(true);
                      }}
                    >
                      Xóa
                    </button>
                  </div>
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
                        Cập nhật ghi chú tiếp nối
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
                        {seedDraft.length}/500 ký tự
                      </p>
                      <ErrorMessage message={error} />
                      <div className="button-row">
                        <button className="primary" disabled={busy || !seedDraft.trim()}>
                          {busy ? 'Đang lưu…' : 'Lưu ghi chú'}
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
                          Tiếp tục từ ghi chú
                        </button>
                        <button className="secondary" onClick={() => beginEditing(false)}>
                          Làm việc khác
                        </button>
                        <button ref={seedEditTrigger} className="text-action" onClick={beginSeedEditing}>
                          Chỉnh sửa
                        </button>
                      </div>
                    )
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
                  <div className="return-marten-note">
                    <MartenMascot size="sm" pose="idle" />
                    <p>Chọn một việc nhỏ vừa sức và bắt đầu chặng tập trung ngay.</p>
                  </div>
                  <fieldset className="return-fields" disabled={busy}>
                    <label>
                      Bạn muốn hoàn thành việc gì ngay bây giờ?
                      <textarea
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
                    </label>
                    <p className="field-hint" id="intention-count">
                      {intention.length}/280 ký tự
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
                      {busy ? 'Đang mở phiên…' : 'Bắt đầu tập trung'}
                    </button>

                    <details className="return-options">
                      <summary>Thời lượng mặc định &amp; gợi ý chia nhỏ</summary>
                      <PresetFocus duration={duration} setDuration={setDuration} onNotice={onNotice} />
                      <StartHelp
                        value={intention}
                        onChoose={value => {
                          clearStartRequest();
                          setIntention(value);
                          requestAnimationFrame(() => input.current?.focus());
                        }}
                      />
                    </details>
                  </fieldset>
                </form>
              )}
            </>
          )}
        </div>

        <aside className="desk-page-right" aria-label="Việc hôm nay">
          <div className="return-today-head">
            <h2 style={{ margin: 0, fontSize: '1.08rem' }}>
              {todayBlocks.length > 0 ? 'Khối lịch hôm nay' : 'Việc cần làm từ Sổ dự án'}
            </h2>
            <a href="#projects" className="text-action">
              Mở Sổ dự án <StaticIcon name="arrowRight" size={16} />
            </a>
          </div>

          {todayBlocks.length > 0 ? (
            <ul className="return-today-list">
              {todayBlocks.map(blk => (
                <li key={blk.id} className="return-today-item">
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ display: 'block' }}>{blk.title}</strong>
                    <span className="field-hint">
                      {blk.startAt.slice(11, 16)}–{blk.endAt.slice(11, 16)} ·{' '}
                      <span title={blk.source === 'cpsat' ? 'Lịch tối ưu tự động OR-Tools CP-SAT' : undefined}>
                        {blk.source === 'cpsat' ? 'Gợi ý lịch' : 'Tự thêm'}
                      </span>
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
                    <StaticIcon name="play" size={15} />
                    <span>Bắt đầu</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : todayTasks.length > 0 ? (
            <ul className="return-today-list">
              {todayTasks.map(task => (
                <li key={task.id} className="return-today-item">
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ display: 'block' }}>{task.title}</strong>
                    <span className="field-hint">
                      {task.calibratedMinutes ?? task.estimatedMinutes} phút · Mức tập trung {task.cognitiveLoad}/3
                    </span>
                  </div>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => launchTaskFocus(task.title, task.calibratedMinutes ?? task.estimatedMinutes, task.id, task.category)}
                  >
                    <StaticIcon name="play" size={15} />
                    <span>Bắt đầu</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="return-today-empty">
              <p className="field-hint" style={{ margin: 0 }}>
                Chưa có lịch hay công việc nào cho hôm nay. Bạn có thể gõ trực tiếp mục tiêu bên trái hoặc thêm việc trong Sổ dự án.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button type="button" className="secondary" onClick={() => onNavigate('projects')}>
                  Mở Sổ dự án
                </button>
                <button type="button" className="secondary" onClick={() => onNavigate('planner')}>
                  Mở Lịch ngày
                </button>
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
          <p>Bạn có thể viết ghi chú tiếp nối mới sau phiên tập trung tiếp theo.</p>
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
