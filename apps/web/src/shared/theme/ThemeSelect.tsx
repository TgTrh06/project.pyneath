import { useId, useRef, type RefObject } from 'react';
import { Check, Moon, Sun } from 'lucide-react';
import {
  PALETTES,
  resolveTheme,
  runThemeTransition,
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

export function PaletteSettingsSection({
  compact = false,
  transitionOriginRef,
}: {
  compact?: boolean;
  transitionOriginRef?: RefObject<HTMLElement | null>;
}) {
  const theme = useTheme();
  const palette = usePalette();
  const darkSystem =
    typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = resolveTheme(theme, darkSystem);

  const applyWithTransition = (mutate: () => void) => {
    if (transitionOriginRef) {
      runThemeTransition(transitionOriginRef.current, mutate);
    } else {
      mutate();
    }
  };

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
                onClick={() => applyWithTransition(() => setTheme(opt.value))}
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
                  onClick={() => applyWithTransition(() => setPalette(item.id))}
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
                  onClick={() => applyWithTransition(() => setPalette(item.id))}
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

function PixelSkyWindowIcon({
  resolved,
  accentSwatch,
}: {
  resolved: 'light' | 'dark';
  accentSwatch: string;
}) {
  const skyGradId = useId();
  const sunTransition =
    'transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none';

  return (
    <svg viewBox="0 0 18 18" className="block h-full w-full" aria-hidden="true" shapeRendering="crispEdges">
      <defs>
        <linearGradient id={skyGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={resolved === 'dark' ? '#0b1520' : '#d9edf7'} />
          <stop offset="100%" stopColor={resolved === 'dark' ? '#172838' : '#f5faf7'} />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width="18" height="18" fill={`url(#${skyGradId})`} />
      <rect x="0" y="0" width="18" height="12" fill={accentSwatch} opacity={resolved === 'dark' ? 0.16 : 0.11} />

      <g className={cn(sunTransition, resolved === 'dark' ? 'translate-y-[10px] opacity-0' : 'translate-y-0 opacity-100')}>
        <rect x="12" y="2" width="1" height="1" fill="#fbbf24" opacity="0.85" />
        <rect x="12" y="6" width="1" height="1" fill="#fbbf24" opacity="0.85" />
        <rect x="10" y="4" width="1" height="1" fill="#fbbf24" opacity="0.85" />
        <rect x="14" y="4" width="1" height="1" fill="#fbbf24" opacity="0.85" />
        <rect x="11" y="3" width="3" height="3" fill="#f59e0b" />
        <rect x="12" y="4" width="1" height="1" fill="#fef08a" />
        <rect x="4" y="4" width="2" height="1" fill="#ffffff" opacity="0.85" />
        <rect x="3" y="5" width="4" height="1" fill="#ffffff" opacity="0.85" />
      </g>

      <g className={cn(sunTransition, resolved === 'dark' ? 'translate-y-0 opacity-100' : 'translate-y-[10px] opacity-0')}>
        <rect x="12" y="2" width="2" height="1" fill="#fef3c7" />
        <rect x="11" y="3" width="1" height="2" fill="#fef3c7" />
        <rect x="12" y="5" width="2" height="1" fill="#fef3c7" />
        <rect x="3" y="3" width="1" height="1" fill="#e2e8f0" className="pixel-star-twinkle" />
        <rect x="7" y="5" width="1" height="1" fill="#fef3c7" className="pixel-star-twinkle-delay" />
      </g>

      <rect x="0" y="15" width="18" height="3" fill="var(--pine-deep)" opacity="0.85" />
      <g fill={accentSwatch}>
        <rect x="4" y="10" width="1" height="1" />
        <rect x="3" y="11" width="3" height="2" />
        <rect x="2" y="13" width="5" height="2" />
        <rect x="1" y="15" width="7" height="3" />
        <rect x="13" y="11" width="1" height="1" />
        <rect x="12" y="12" width="3" height="2" />
        <rect x="11" y="14" width="5" height="4" />
      </g>
      <rect x="0" y="17" width="18" height="1" fill="var(--pine-deep)" opacity="0.9" />
    </svg>
  );
}

export function ThemeSelect({
  compact = false,
  variant = 'default',
  side,
  align,
  className,
}: {
  compact?: boolean;
  variant?: 'default' | 'window';
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  className?: string;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const theme = useTheme();
  const palette = usePalette();
  const darkSystem =
    typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = resolveTheme(theme, darkSystem);
  const currentPalette = PALETTES.find(item => item.id === palette) ?? PALETTES[0];
  const accentSwatch = resolved === 'dark' ? currentPalette.accentDark : currentPalette.accentLight;
  const showTooltip = variant === 'window' || compact;

  const triggerButton =
    variant === 'window' ? (
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          aria-label={`Giao diện và bảng màu: ${currentPalette.name}`}
          className={cn(
            'inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[2px] border border-border/90 bg-background/80 p-0 shadow-2xs transition-all hover:border-primary/65 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/35 cursor-pointer',
            className,
          )}
        >
          <PixelSkyWindowIcon resolved={resolved} accentSwatch={accentSwatch} />
        </button>
      </PopoverTrigger>
    ) : compact ? (
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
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
          ref={triggerRef}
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
      {showTooltip ? (
        <Tooltip>
          <TooltipTrigger asChild>{triggerButton}</TooltipTrigger>
          <TooltipContent side={side ?? (variant === 'window' ? 'bottom' : 'right')}>
            Giao diện: {currentPalette.name} ({resolved === 'dark' ? 'Tối' : 'Sáng'})
          </TooltipContent>
        </Tooltip>
      ) : (
        triggerButton
      )}

      <PopoverContent
        side={side ?? (compact && variant !== 'window' ? 'right' : 'bottom')}
        align={align ?? 'end'}
        sideOffset={8}
        className="w-[min(312px,calc(100vw-24px))] overflow-hidden p-3.5"
        aria-label="Tùy chỉnh giao diện và bảng màu"
      >
        <PaletteSettingsSection transitionOriginRef={triggerRef} />
      </PopoverContent>
    </Popover>
  );
}
