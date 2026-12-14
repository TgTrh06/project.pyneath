import { useState } from 'react';
import type { FocusPreset, UpdatePreferences } from '@pyneath/contracts';
import { getPreferences, updatePreferences } from '../../shared/api/clients/preferences';
import { useResource } from '../../shared/api/useResource';
import { Button, DurationPicker, ErrorMessage, type Duration } from '../../shared/components/ui';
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
    <section className="grid gap-5">
      <div className="grid gap-2">
        <h3 className="text-sm font-semibold text-foreground">Giao diện</h3>
        <p className="text-xs text-muted-foreground">
          Chọn chế độ sáng/tối và bảng màu phù hợp với nhịp làm việc của bạn.
        </p>
        <div>
          <ThemeSelect />
        </div>
      </div>

      <div className="grid gap-2.5 border-t border-border pt-4">
        <h3 className="text-sm font-semibold text-foreground">Thời lượng tập trung mặc định</h3>
        <p className="text-xs text-muted-foreground">Lưu thời lượng mặc định khi bắt đầu phiên tập trung cá nhân.</p>
        <ErrorMessage message={resource.error} retry={resource.reload} />
        <ErrorMessage message={error} />
        {resource.loading && (
          <p role="status" className="text-xs text-muted-foreground">
            Đang tải cấu hình cá nhân…
          </p>
        )}
        {preferences && (
          <div className="grid gap-3">
            <DurationPicker value={effectiveDuration} onChange={setSelectedDuration} />
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-muted-foreground tabular-nums">
                Đã lưu: {preferences.focusPreset ? `${preferences.focusPreset.durationMinutes} phút` : 'Chưa đặt mặc định'}
              </span>
              <Button
                variant="outline"
                size="sm"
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
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
