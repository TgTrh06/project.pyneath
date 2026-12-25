import { useEffect, useId, useState } from 'react';
import type { LocalePreference } from '@verune/contracts';
import { getPreferences, updatePreferences } from '../../shared/api/clients/preferences';
import { useResource } from '../../shared/api/useResource';
import { Button, ErrorMessage, Label, Skeleton } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

export function PreferencesSettings({ onNotice }: { onNotice?: (text: string) => void }) {
  const prefsRes = useResource(getPreferences);
  const floor = prefsRes.data?.reviewPolicy?.ocrRequiredThreshold ?? 85;
  const [threshold, setThreshold] = useState(85);
  const [locale, setLocale] = useState<LocalePreference>('vi');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const sliderId = useId();

  useEffect(() => {
    if (prefsRes.data?.preferences) {
      setThreshold(prefsRes.data.preferences.ocrConfidenceThreshold);
      setLocale(prefsRes.data.preferences.locale);
    }
  }, [prefsRes.data]);

  const save = async (patch: { ocrConfidenceThreshold?: number; locale?: LocalePreference }) => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const res = await updatePreferences(patch);
      setThreshold(res.preferences.ocrConfidenceThreshold);
      setLocale(res.preferences.locale);
      onNotice?.('Đã lưu tùy chọn OCR & ngôn ngữ.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa thể lưu tùy chọn.');
    } finally {
      setSaving(false);
    }
  };

  if (prefsRes.loading && !prefsRes.data) {
    return (
      <div className="grid gap-4" aria-busy="true">
        <div className="space-y-2.5 rounded-lg border border-border bg-background p-4">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-8 w-32 rounded-lg" />
        </div>
        <div className="space-y-2.5 rounded-lg border border-border bg-background p-4">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4" data-testid="ocr-preferences-panel">
      <ErrorMessage message={prefsRes.error || error} retry={prefsRes.error ? prefsRes.reload : undefined} />

      <div className="grid gap-2.5 rounded-lg border border-border bg-background p-4">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={sliderId} className="text-xs font-semibold text-foreground">
            Ngưỡng tin cậy OCR cá nhân
          </Label>
          <span className="font-mono text-xs font-semibold tabular-nums text-emerald" data-testid="ocr-threshold-value">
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
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Sàn doanh nghiệp: {floor}%</span>
          <span>Mặc định: 85%</span>
          <span>99% (nghiêm ngặt)</span>
        </div>
        <p className="m-0 text-xs text-muted-foreground">
          Các trường có độ tin cậy OCR thấp hơn ngưỡng này sẽ được đánh dấu nổi bật để kế toán rà soát.
        </p>
        <div className="pt-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            loading={saving}
            onClick={() => void save({ ocrConfidenceThreshold: threshold })}
          >
            {saving ? 'Đang lưu…' : 'Lưu ngưỡng OCR'}
          </Button>
        </div>
      </div>

      <div className="grid gap-2 rounded-lg border border-border bg-background p-4">
        <strong className="text-xs font-semibold text-foreground">Ngôn ngữ hiển thị</strong>
        <span className="text-xs text-muted-foreground">
          Áp dụng cho nhãn trường hóa đơn và thông báo đối chiếu.
        </span>
        <div className="mt-1 grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-muted/60 p-1" role="group" aria-label="Ngôn ngữ">
          {[
            { value: 'vi' as const, label: 'Tiếng Việt (VI)' },
            { value: 'en' as const, label: 'English (EN)' },
          ].map(opt => {
            const active = locale === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                disabled={saving}
                onClick={() => {
                  setLocale(opt.value);
                  void save({ locale: opt.value });
                }}
                className={cn(
                  'h-8 cursor-pointer rounded-md border px-2.5 text-xs font-medium transition-colors',
                  active
                    ? 'border-border/70 bg-card text-foreground shadow-xs'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
