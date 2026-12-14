import { useState, type Dispatch, type SetStateAction } from 'react';
import type { FocusPreset } from '@pyneath/contracts';
import { getPreferences, updatePreferences } from '../../shared/api/clients/preferences';
import { useResource } from '../../shared/api/useResource';
import { Button, ErrorMessage, type Duration } from '../../shared/components/ui';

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
    <div className="my-3 grid justify-items-start gap-2">
      <ErrorMessage message={resource.error} retry={resource.reload} />
      {preset && (
        <Button variant="secondary" size="sm" onClick={() => usePreset(preset)}>
          Dùng thời lượng mặc định: {preset.durationMinutes} phút
        </Button>
      )}
      <Button variant="link" size="sm" disabled={saving} onClick={() => void save()} className="px-0">
        {saving ? 'Đang lưu…' : `Lưu ${duration} phút làm thời lượng mặc định`}
      </Button>
      <ErrorMessage message={error} />
    </div>
  );
}
