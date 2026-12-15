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

export function PaletteSettingsSection({ compact = false }: { compact?: boolean }) {
  const theme = useTheme();
  const palette = usePalette();
  const darkSystem =
    typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = resolveTheme(theme, darkSystem);

  return (
    <div className="grid grid-cols-1 min-w-0 gap-3">
      <div>
        <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          Chế độ hiển thị
        </p>
        <div
          className="grid grid-cols-3 gap-1 rounded-md border border-border bg-muted/60 p-0.5"
          role="group"
          aria-label="Chế độ hiển thị"
        >
          {MODE_OPTIONS.map(opt => {
            const active = theme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => setTheme(opt.value)}
                className={cn(
                  'h-8 rounded-[5px] px-2 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                  active
                    ? 'border border-border bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-w-0">
        <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          Màu nhấn
        </p>
        {compact ? (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Chọn bảng màu cá nhân">
            {PALETTES.map(item => {
              const active = palette === item.id;
              const accentSwatch = resolved === 'dark' ? item.accentDark : item.accentLight;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.name}
                  aria-pressed={active}
                  title={item.name}
                  onClick={() => setPalette(item.id)}
                  className={cn(
                    'inline-flex h-7 w-7 items-center justify-center rounded-full border transition-transform hover:scale-105 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                    active ? 'border-foreground ring-2 ring-ring/25' : 'border-border',
                  )}
                >
                  <span
                    className="h-4.5 w-4.5 rounded-full"
                    style={{ backgroundColor: accentSwatch }}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 min-w-0 gap-1.5" role="group" aria-label="Chọn bảng màu cá nhân">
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
                    'grid h-12 w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_16px] items-center gap-2.5 rounded-lg border px-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                    active
                      ? 'border-primary/45 bg-primary/8 text-foreground'
                      : 'border-border bg-background hover:bg-muted/60',
                  )}
                >
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/15"
                    style={{ backgroundColor: accentSwatch }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold leading-tight text-foreground">
                      {item.name}
                    </span>
                    <span className="block truncate text-[11px] leading-tight text-muted-foreground">
                      {item.tagline}
                    </span>
                  </span>
                  <span className="inline-flex h-4 w-4 items-center justify-center" aria-hidden="true">
                    {active && <Check className="h-3.5 w-3.5 text-primary" strokeWidth={2.5} />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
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
          'inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 cursor-pointer',
          className,
        )}
      >
        <span
          className="h-3.5 w-3.5 rounded-full ring-1 ring-black/15 dark:ring-white/20"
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
          'inline-flex h-9 w-[156px] shrink-0 items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 text-[13px] font-medium text-foreground transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 cursor-pointer',
          className,
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: accentSwatch }}
            aria-hidden="true"
          />
          {resolved === 'dark' ? (
            <Moon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          ) : (
            <Sun className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          )}
          <span className="truncate">{currentPalette.name}</span>
        </span>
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
        side={side ?? (compact ? 'right' : 'bottom')}
        align={align ?? (compact ? 'end' : 'end')}
        sideOffset={8}
        className="w-[min(312px,calc(100vw-24px))] overflow-hidden p-3.5"
        aria-label="Tùy chỉnh giao diện và bảng màu"
      >
        <PaletteSettingsSection />
      </PopoverContent>
    </Popover>
  );
}
