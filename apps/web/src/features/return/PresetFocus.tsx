import { useState, type Dispatch, type SetStateAction } from 'react';
import type { FocusPreset } from '@pyneath/contracts';
import { getPreferences, updatePreferences } from '../../shared/api/clients/preferences';
import { useResource } from '../../shared/api/useResource';
import { ErrorMessage, type Duration } from '../../shared/components/ui';

export function PresetFocus({
  duration,
  setDuration,
  onNotice,
}: {
  duration: Duration;
  setDuration: Dispatch<SetStateAction<Duration>>;
  onNotice?: (text: string) => void;
}) {
  const resource = useResource(getPreferences);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const preset = resource.data?.preferences.focusPreset;

  const usePreset = (value: FocusPreset) => {
    setDuration(value.durationMinutes);
    onNotice?.(`Đã chọn thời lượng mặc định ${value.durationMinutes} phút.`);
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const result = await updatePreferences({ focusPreset: { durationMinutes: duration, soundscapeId: null } });
      resource.setData(result);
      onNotice?.(`Đã lưu thời lượng mặc định ${duration} phút.`);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="focus-preset">
      <ErrorMessage message={resource.error} retry={resource.reload} />
      {preset && (
        <button type="button" className="secondary" onClick={() => usePreset(preset)}>
          Dùng thời lượng mặc định: {preset.durationMinutes} phút
        </button>
      )}
      <button type="button" className="text-action" disabled={saving} onClick={() => void save()}>
        {saving ? 'Đang lưu…' : `Lưu ${duration} phút làm thời lượng mặc định`}
      </button>
      <ErrorMessage message={error} />
    </div>
  );
}
