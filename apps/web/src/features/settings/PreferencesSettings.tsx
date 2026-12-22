import { useEffect, useId, useState } from 'react';
import type { LocalePreference } from '@pyneath/contracts';
import { getPreferences, updatePreferences } from '../../shared/api/clients/preferences';
import { useResource } from '../../shared/api/useResource';
import { Button, ErrorMessage, Label } from '../../shared/components/ui';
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

  return (
    <div className="grid gap-3" data-testid="reconciliation-preferences-panel">
      <ErrorMessage message={prefsRes.error || error} retry={prefsRes.error ? prefsRes.reload : undefined} />

      <div className="grid gap-2 rounded-[2px] border border-border bg-card/85 px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={sliderId} className="text-xs font-semibold text-foreground">
            Ngưỡng nhắc rà soát cá nhân
          </Label>
          <span className="font-mono text-xs font-bold text-primary" data-testid="ocr-threshold-value">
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
          className="w-full cursor-pointer accent-[var(--primary)]"
        />
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Sàn doanh nghiệp: {floor}%</span>
          <span>Mặc định: 85%</span>
          <span>99% (nghiêm ngặt)</span>
        </div>
        <p className="text-xs text-muted-foreground">Ngưỡng cá nhân chỉ bổ sung gợi ý. Các trường bắt buộc theo chính sách doanh nghiệp vẫn cần được xác nhận.</p>
        <div className="pt-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={saving || prefsRes.loading}
            onClick={() => void save({ ocrConfidenceThreshold: threshold })}
          >
            {saving ? 'Đang lưu…' : 'Lưu ngưỡng OCR'}
          </Button>
        </div>
      </div>

      <div className="grid gap-1.5 rounded-[2px] border border-border bg-card/85 px-3.5 py-3">
        <strong className="text-xs font-semibold text-foreground">Ngôn ngữ giao diện &amp; đối chiếu</strong>
        <span className="text-[11px] text-muted-foreground">
          Áp dụng cho nhãn trường chứng từ và thông báo đối chiếu.
        </span>
        <div className="mt-1 grid grid-cols-2 gap-1.5" role="group" aria-label="Ngôn ngữ">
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
                  'h-8 cursor-pointer rounded-[2px] border px-2.5 text-xs font-medium transition-colors',
                  active
                    ? 'border-primary bg-primary/14 text-foreground'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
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
