import { useState } from 'react';
import type { FocusPreset, UpdatePreferences } from '@pyneath/contracts';
import { getPreferences, updatePreferences } from '../../shared/api/clients/preferences';
import { useResource } from '../../shared/api/useResource';
import { ErrorMessage } from '../../shared/components/ui';
import { ThemeSelect } from '../../shared/theme/ThemeSelect';

export function PreferencesSettings() {
  const resource = useResource(getPreferences);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const preferences = resource.data?.preferences;

  const save = async (patch: UpdatePreferences, success: string) => {
    if (!preferences || busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await updatePreferences(patch);
      resource.setData(result);
      setMessage(success);
      window.dispatchEvent(new Event('pyneath:preferences-updated'));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const preset: FocusPreset = preferences?.focusPreset ?? { durationMinutes: 25, soundscapeId: 'rain' };

  return (
    <section className="feature-card">
      <div className="settings-preference-group">
        <h2>Giao diện</h2>
        <p>Chọn chế độ sáng/tối phù hợp với nhịp làm việc của bạn.</p>
        <ThemeSelect />
      </div>
      <div className="settings-preference-group">
        <h2>Thiết lập mặc định phiên Pomodoro</h2>
        <p>Lưu thời lượng và âm thanh nền mặc định khi mở phiên tập trung cá nhân.</p>
        <ErrorMessage message={resource.error} retry={resource.reload} />
        <ErrorMessage message={error} />
        {resource.loading && <p role="status">Đang tải cấu hình cá nhân…</p>}
        {preferences && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <span className="field-hint">
              Hiện tại: {preferences.focusPreset ? `${preferences.focusPreset.durationMinutes} phút` : 'Chưa đặt mặc định'}
            </span>
            <button
              className="secondary"
              type="button"
              disabled={busy}
              onClick={() =>
                void save(
                  { focusPreset: { durationMinutes: preset.durationMinutes, soundscapeId: preset.soundscapeId } },
                  'Đã lưu thiết lập phiên tập trung mặc định.',
                )
              }
            >
              {busy ? 'Đang lưu…' : 'Lưu preset hiện tại'}
            </button>
          </div>
        )}
        {message && <p className="notice" role="status">{message}</p>}
      </div>
    </section>
  );
}
