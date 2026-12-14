import { useState } from 'react';
import type { FocusPreset, UpdatePreferences } from '@pyneath/contracts';
import { getPreferences, updatePreferences } from '../../shared/api/clients/preferences';
import { useResource } from '../../shared/api/useResource';
import { DurationPicker, ErrorMessage, type Duration } from '../../shared/components/ui';
import { ThemeSelect } from '../../shared/theme/ThemeSelect';

export function PreferencesSettings({ onNotice }: { onNotice?: (text: string) => void }) {
  const resource = useResource(getPreferences);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selectedDuration, setSelectedDuration] = useState<Duration | null>(null);
  const preferences = resource.data?.preferences;

  const save = async (patch: UpdatePreferences, success: string) => {
    if (!preferences || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await updatePreferences(patch);
      resource.setData(result);
      onNotice?.(success);
      window.dispatchEvent(new Event('pyneath:preferences-updated'));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const preset: FocusPreset = preferences?.focusPreset ?? { durationMinutes: 25, soundscapeId: null };
  const effectiveDuration: Duration = selectedDuration ?? preset.durationMinutes;

  return (
    <section className="feature-card">
      <div className="settings-preference-group">
        <h2>Giao diện</h2>
        <p>Chọn chế độ sáng/tối và bảng màu phù hợp với nhịp làm việc của bạn.</p>
        <ThemeSelect />
      </div>
      <div className="settings-preference-group">
        <h2>Thời lượng tập trung mặc định</h2>
        <p>Lưu thời lượng mặc định khi bắt đầu phiên tập trung cá nhân.</p>
        <ErrorMessage message={resource.error} retry={resource.reload} />
        <ErrorMessage message={error} />
        {resource.loading && <p role="status">Đang tải cấu hình cá nhân…</p>}
        {preferences && (
          <div style={{ display: 'grid', gap: '12px' }}>
            <DurationPicker value={effectiveDuration} onChange={setSelectedDuration} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <span className="field-hint">
                Đã lưu: {preferences.focusPreset ? `${preferences.focusPreset.durationMinutes} phút` : 'Chưa đặt mặc định'}
              </span>
              <button
                className="secondary"
                type="button"
                disabled={busy}
                onClick={() =>
                  void save(
                    { focusPreset: { durationMinutes: effectiveDuration, soundscapeId: null } },
                    `Đã lưu thời lượng mặc định ${effectiveDuration} phút.`,
                  )
                }
              >
                {busy ? 'Đang lưu…' : 'Lưu thời lượng mặc định'}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
