import { Check, Moon, Sun } from 'lucide-react';
import {
  PALETTES,
  resolveTheme,
  setPalette,
  setTheme,
  usePalette,
  useTheme,
  type Theme,
} from './theme';
import { Popover, PopoverContent, PopoverTrigger, Tooltip, TooltipContent, TooltipTrigger } from '../components/ui';
import { cn } from '../lib/cn';

const MODE_OPTIONS: Array<{ value: Theme; label: string }> = [
  { value: 'system', label: 'Hệ thống' },
  { value: 'light', label: 'Sáng' },
  { value: 'dark', label: 'Tối' },
];

export function PaletteSettingsSection() {
  const theme = useTheme();
  const palette = usePalette();
  const darkSystem =
    typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = resolveTheme(theme, darkSystem);

  return (
    <div className="grid gap-3.5">
      <div>
        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          Chế độ hiển thị
        </p>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Chế độ hiển thị">
          {MODE_OPTIONS.map(opt => {
            const active = theme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => setTheme(opt.value)}
                className={cn(
                  'min-h-9 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-foreground hover:bg-secondary',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          Bảng màu thiên nhiên
        </p>
        <div className="grid gap-1.5" role="group" aria-label="Chọn bảng màu cá nhân">
          {PALETTES.map(item => {
            const active = palette === item.id;
            const accentSwatch = resolved === 'dark' ? item.accentDark : item.accentLight;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPalette(item.id)}
                className={cn(
                  'flex w-full min-h-11 items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  active
                    ? 'border-primary bg-secondary ring-1 ring-primary'
                    : 'border-border bg-background hover:bg-secondary/70 hover:border-input',
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-1.5 py-1"
                    aria-hidden="true"
                  >
                    <span className="h-3 w-3 rounded-full" style={{ background: item.outerSwatch }} />
                    <span className="h-3 w-3 rounded-full" style={{ background: accentSwatch }} />
                  </span>
                  <span className="grid min-w-0">
                    <strong className="truncate text-xs font-semibold text-foreground">{item.name}</strong>
                    <small className="truncate text-[11px] text-muted-foreground">{item.tagline}</small>
                  </span>
                </span>
                {active && <Check className="h-4 w-4 shrink-0 text-primary" strokeWidth={2.5} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ThemeSelect({
  compact = false,
  side,
  align,
  className,
}: {
  compact?: boolean;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  className?: string;
}) {
  const theme = useTheme();
  const palette = usePalette();
  const darkSystem =
    typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = resolveTheme(theme, darkSystem);
  const currentPalette = PALETTES.find(item => item.id === palette) ?? PALETTES[0];
  const accentSwatch = resolved === 'dark' ? currentPalette.accentDark : currentPalette.accentLight;

  const triggerButton = compact ? (
    <PopoverTrigger asChild>
      <button
        type="button"
        aria-label={`Giao diện và bảng màu: ${currentPalette.name}`}
        className={cn(
          'inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--sidebar-border)] bg-white/8 text-[var(--sidebar-fg)] transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 cursor-pointer',
          className,
        )}
      >
        <span
          className="h-4 w-4 rounded-full border-2 border-white/80 shadow-xs"
          style={{ backgroundColor: accentSwatch }}
          aria-hidden="true"
        />
      </button>
    </PopoverTrigger>
  ) : (
    <PopoverTrigger asChild>
      <button
        type="button"
        aria-label={`Giao diện và bảng màu: ${currentPalette.name}`}
        className={cn(
          'inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 cursor-pointer',
          className,
        )}
      >
        <span
          className="h-3 w-3 shrink-0 rounded-full border border-background shadow-xs ring-1 ring-input"
          style={{ backgroundColor: accentSwatch }}
          aria-hidden="true"
        />
        {resolved === 'dark' ? (
          <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span className="truncate">{currentPalette.name}</span>
      </button>
    </PopoverTrigger>
  );

  return (
    <Popover>
      {compact ? (
        <Tooltip>
          <TooltipTrigger asChild>{triggerButton}</TooltipTrigger>
          <TooltipContent side="right">
            Giao diện: {currentPalette.name} ({resolved === 'dark' ? 'Tối' : 'Sáng'})
          </TooltipContent>
        </Tooltip>
      ) : (
        triggerButton
      )}

      <PopoverContent
        side={side ?? (compact ? 'right' : 'top')}
        align={align ?? (compact ? 'end' : 'start')}
        sideOffset={compact ? 12 : 8}
        className="w-[min(316px,calc(100vw-24px))]"
        aria-label="Tùy chỉnh giao diện và bảng màu"
      >
        <PaletteSettingsSection />
      </PopoverContent>
    </Popover>
  );
}
