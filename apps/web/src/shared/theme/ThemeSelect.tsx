import { Monitor, Moon, Sun } from 'lucide-react';
import { cn } from '../lib/cn';
import { useResolvedTheme, useTheme, type Theme } from './theme';

const MODE_OPTIONS: Array<{ value: Theme; label: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Sáng', icon: Sun },
  { value: 'dark', label: 'Tối', icon: Moon },
  { value: 'system', label: 'Hệ thống', icon: Monitor },
];

export function ThemeSettingsSection({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useTheme();

  return (
    <div className={cn('grid gap-2', compact ? 'gap-1.5' : 'gap-2.5')}>
      <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Chế độ hiển thị
      </span>
      <div
        role="radiogroup"
        aria-label="Chọn chế độ sáng tối"
        className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/60 p-1"
      >
        {MODE_OPTIONS.map(opt => {
          const Icon = opt.icon;
          const active = theme === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setTheme(opt.value)}
              className={cn(
                'inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'bg-card text-foreground shadow-xs border border-border/70'
                  : 'text-muted-foreground hover:text-foreground border border-transparent',
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useTheme();
  const resolved = useResolvedTheme();

  const toggle = () => {
    const next: Theme = resolved === 'dark' ? 'light' : 'dark';
    setTheme(next);
  };

  const label =
    resolved === 'dark'
      ? `Chuyển sang giao diện Sáng (đang: ${theme === 'system' ? 'Hệ thống / Tối' : 'Tối'})`
      : `Chuyển sang giao diện Tối (đang: ${theme === 'system' ? 'Hệ thống / Sáng' : 'Sáng'})`;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={resolved === 'dark' ? 'Chuyển sang chế độ Sáng' : 'Chuyển sang chế độ Tối'}
      data-testid="theme-toggle-btn"
      className={cn(
        'inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      {resolved === 'dark' ? (
        <Sun className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}
