import { useState } from 'react';
import { Globe } from 'lucide-react';
import { updatePreferences } from '../api/clients/preferences';
import { cn } from '../lib/cn';
import { useI18n, type AppLocale } from './i18n';

export function LanguageControl({
  variant = 'segmented',
  persistServer = false,
  onChanged,
  className,
}: {
  variant?: 'segmented' | 'compact' | 'glass';
  persistServer?: boolean;
  onChanged?: (locale: AppLocale) => void;
  className?: string;
}) {
  const { locale, setLocale, bi } = useI18n();
  const [saving, setSaving] = useState(false);

  const handleSelect = (next: AppLocale) => {
    if (next === locale) return;
    setLocale(next);
    onChanged?.(next);
    if (persistServer) {
      setSaving(true);
      void updatePreferences({ locale: next })
        .catch(() => undefined)
        .finally(() => setSaving(false));
    }
  };

  if (variant === 'glass') {
    return (
      <div
        role="group"
        aria-label={bi('Chọn ngôn ngữ hiển thị', 'Select display language')}
        data-testid="language-switcher"
        className={cn(
          'inline-flex items-center gap-0.5 rounded-full border border-white/15 bg-white/[0.06] p-0.5 backdrop-blur-md',
          className,
        )}
      >
        {(['vi', 'en'] as const).map(code => {
          const active = locale === code;
          return (
            <button
              key={code}
              type="button"
              aria-pressed={active}
              onClick={() => handleSelect(code)}
              className={cn(
                'h-7 cursor-pointer rounded-full px-2.5 font-mono text-[11px] font-semibold uppercase transition-colors',
                active
                  ? 'bg-[#f6fafb] text-[#0c2b30] shadow-xs'
                  : 'text-[#a9c7cc] hover:text-[#f6fafb]',
              )}
            >
              {code}
            </button>
          );
        })}
      </div>
    );
  }

  const options: Array<{ value: AppLocale; label: string }> =
    variant === 'compact'
      ? [
          { value: 'vi', label: 'Tiếng Việt' },
          { value: 'en', label: 'English' },
        ]
      : [
          { value: 'vi', label: 'Tiếng Việt (VI)' },
          { value: 'en', label: 'English (EN)' },
        ];

  return (
    <div className={cn('grid gap-1.5', className)}>
      {variant === 'compact' && (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          <Globe className="size-3" aria-hidden="true" />
          <span>{bi('Ngôn ngữ', 'Language')}</span>
        </span>
      )}
      <div
        role="group"
        aria-label={bi('Chọn ngôn ngữ hiển thị', 'Select display language')}
        data-testid="language-switcher"
        className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted/65 p-1"
      >
        {options.map(opt => {
          const active = locale === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              disabled={saving}
              onClick={() => handleSelect(opt.value)}
              className={cn(
                'inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                variant === 'compact' ? 'h-8' : 'h-9 text-[13px]',
                active
                  ? 'bg-primary font-semibold text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
