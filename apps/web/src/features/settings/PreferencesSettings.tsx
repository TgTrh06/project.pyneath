import { useEffect, useId, useState } from 'react';
import { getPreferences, updatePreferences } from '../../shared/api/clients/preferences';
import { useResource } from '../../shared/api/useResource';
import { Button, ErrorMessage, Label, Skeleton } from '../../shared/components/ui';
import { useI18n } from '../../shared/i18n';

export function PreferencesSettings({ onNotice }: { onNotice?: (text: string) => void }) {
  const { bi } = useI18n();
  const prefsRes = useResource(getPreferences);
  const floor = prefsRes.data?.reviewPolicy?.ocrRequiredThreshold ?? 85;
  const [threshold, setThreshold] = useState(85);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const sliderId = useId();

  useEffect(() => {
    if (prefsRes.data?.preferences) {
      setThreshold(prefsRes.data.preferences.ocrConfidenceThreshold);
    }
  }, [prefsRes.data]);

  const saveThreshold = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const res = await updatePreferences({ ocrConfidenceThreshold: threshold });
      setThreshold(res.preferences.ocrConfidenceThreshold);
      onNotice?.(bi('Đã lưu ngưỡng tin cậy OCR.', 'Saved OCR confidence threshold.'));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : bi('Chưa thể lưu ngưỡng OCR.', 'Could not save OCR threshold.'),
      );
    } finally {
      setSaving(false);
    }
  };

  if (prefsRes.loading && !prefsRes.data) {
    return (
      <div className="space-y-2.5 rounded-xl border border-border bg-background p-4" aria-busy="true">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-8 w-32 rounded-lg" />
      </div>
    );
  }

  return (
    <div className="grid gap-3" data-testid="ocr-preferences-panel">
      <ErrorMessage message={prefsRes.error || error} retry={prefsRes.error ? prefsRes.reload : undefined} />

      <div className="grid gap-3 rounded-xl border border-border bg-background p-4">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={sliderId} className="text-[13.5px] font-semibold text-foreground">
            {bi('Ngưỡng tin cậy OCR cá nhân', 'Personal OCR confidence threshold')}
          </Label>
          <span
            className="rounded-md bg-emerald/12 px-2 py-0.5 font-mono text-[13px] font-bold tabular-nums text-emerald"
            data-testid="ocr-threshold-value"
          >
            {threshold}%
          </span>
        </div>
        <input
          id={sliderId}
          type="range"
          min={floor}
          max={99}
          step={1}
          value={threshold}
          onChange={e => setThreshold(Number(e.target.value))}
          className="w-full cursor-pointer accent-[var(--emerald)]"
        />
        <div className="flex items-center justify-between text-[11.5px] text-muted-foreground">
          <span>
            {bi('Sàn doanh nghiệp:', 'Company floor:')} {floor}%
          </span>
          <span>{bi('Mặc định: 85%', 'Default: 85%')}</span>
          <span>{bi('99% (nghiêm ngặt)', '99% (strict)')}</span>
        </div>
        <p className="m-0 text-[12.5px] leading-relaxed text-muted-foreground">
          {bi(
            'Các trường hóa đơn có độ tin cậy trích xuất thấp hơn ngưỡng này sẽ được tô nổi bật để kế toán rà soát thủ công.',
            'Extracted invoice fields scoring below this threshold are highlighted for manual accounting review.',
          )}
        </p>
        <div className="flex justify-end pt-1">
          <Button type="button" size="sm" loading={saving} onClick={() => void saveThreshold()}>
            {saving ? bi('Đang lưu…', 'Saving…') : bi('Lưu ngưỡng OCR', 'Save OCR threshold')}
          </Button>
        </div>
      </div>
    </div>
  );
}
