import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useI18n } from '../i18n';
import { cn } from '../lib/cn';
import { useResolvedTheme, useTheme, type Theme } from './theme';

export function ThemeSettingsSection({
  compact = false,
  variant = 'segmented',
}: {
  compact?: boolean;
  variant?: 'segmented' | 'cards';
}) {
  const [theme, setTheme] = useTheme();
  const { bi } = useI18n();

  const options: Array<{
    value: Theme;
    label: string;
    desc: string;
    icon: typeof Sun;
    previewBg: string;
    previewSidebar: string;
    previewCard: string;
    previewLine: string;
  }> = [
    {
      value: 'light',
      label: bi('Sáng', 'Light'),
      desc: bi('Ocean Teal & Ink sáng rõ cho làm việc ban ngày', 'Crisp Ocean Teal & Ink daylight surface'),
      icon: Sun,
      previewBg: 'bg-[#f8f7f2]',
      previewSidebar: 'bg-[#0c2b30]',
      previewCard: 'bg-white border-[#e2e1da]',
      previewLine: 'bg-[#0c6b78]/30',
    },
    {
      value: 'dark',
      label: bi('Tối', 'Dark'),
      desc: bi('Deep Teal Graphite dịu mắt trong môi trường tối', 'Low-glare Deep Teal Graphite dark canvas'),
      icon: Moon,
      previewBg: 'bg-[#0e1516]',
      previewSidebar: 'bg-[#081e22]',
      previewCard: 'bg-[#152224] border-[#24393d]',
      previewLine: 'bg-[#2ec4d6]/55',
    },
    {
      value: 'system',
      label: bi('Hệ thống', 'System'),
      desc: bi('Tự động đồng bộ theo cài đặt hệ điều hành', 'Follow your OS appearance automatically'),
      icon: Monitor,
      previewBg: 'bg-gradient-to-r from-[#f8f7f2] 50% to-[#0e1516] 50%',
      previewSidebar: 'bg-[#0c2b30]',
      previewCard: 'bg-[#172b2f]/80 border-[#28474e]',
      previewLine: 'bg-[#2ec4d6]/60',
    },
  ];

  if (variant === 'cards') {
    return (
      <div
        role="radiogroup"
        aria-label={bi('Chọn chế độ sáng tối', 'Select color theme')}
        className="grid gap-3 sm:grid-cols-3"
      >
        {options.map(opt => {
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
                'group relative flex cursor-pointer flex-col rounded-xl border p-3 text-left transition-[border-color,box-shadow,transform,background-color] duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'border-primary bg-primary/[0.06] ring-1 ring-primary/40 shadow-xs'
                  : 'border-border bg-background hover:border-foreground/25 hover:bg-muted/35',
              )}
            >
              {/* Mini UI Preview Thumbnail */}
              <div
                aria-hidden="true"
                className={cn(
                  'relative mb-3 flex h-16 w-full overflow-hidden rounded-lg border border-border/80',
                  opt.previewBg,
                )}
              >
                <div className={cn('h-full w-6 shrink-0 p-1.5', opt.previewSidebar)}>
                  <div className="size-2.5 rounded-sm bg-[#7ce4ee]/80" />
                  <div className="mt-2 h-1 w-full rounded bg-white/25" />
                  <div className="mt-1 h-1 w-2/3 rounded bg-white/15" />
                </div>
                <div className="flex flex-1 flex-col gap-1.5 p-2">
                  <div className="grid grid-cols-3 gap-1">
                    <div className="h-3.5 rounded bg-[#0c2b30]" />
                    <div className={cn('h-3.5 rounded border', opt.previewCard)} />
                    <div className={cn('h-3.5 rounded border', opt.previewCard)} />
                  </div>
                  <div className={cn('flex-1 rounded border p-1.5', opt.previewCard)}>
                    <div className={cn('h-1.5 w-1/2 rounded', opt.previewLine)} />
                    <div className={cn('mt-1 h-1 w-3/4 rounded opacity-60', opt.previewLine)} />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-foreground">
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{opt.label}</span>
                </span>
                <span
                  className={cn(
                    'grid size-5 shrink-0 place-items-center rounded-full border transition-colors',
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-transparent text-transparent',
                  )}
                >
                  <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />
                </span>
              </div>
              <p className="m-0 mt-1 text-[12px] leading-snug text-muted-foreground">{opt.desc}</p>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className={cn('grid gap-2', compact ? 'gap-1.5' : 'gap-2.5')}>
      <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {bi('Chế độ hiển thị', 'Appearance')}
      </span>
      <div
        role="radiogroup"
        aria-label={bi('Chọn chế độ sáng tối', 'Select color theme')}
        className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-muted/65 p-1"
      >
        {options.map(opt => {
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
                'inline-flex h-8.5 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-medium transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'bg-primary font-semibold text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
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
  const { bi } = useI18n();

  const toggle = () => {
    const next: Theme = resolved === 'dark' ? 'light' : 'dark';
    setTheme(next);
  };

  const label =
    resolved === 'dark'
      ? bi(
          `Chuyển sang giao diện Sáng (đang: ${theme === 'system' ? 'Hệ thống / Tối' : 'Tối'})`,
          `Switch to Light theme (current: ${theme === 'system' ? 'System / Dark' : 'Dark'})`,
        )
      : bi(
          `Chuyển sang giao diện Tối (đang: ${theme === 'system' ? 'Hệ thống / Sáng' : 'Sáng'})`,
          `Switch to Dark theme (current: ${theme === 'system' ? 'System / Light' : 'Light'})`,
        );

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={
        resolved === 'dark'
          ? bi('Chuyển sang chế độ Sáng', 'Switch to Light mode')
          : bi('Chuyển sang chế độ Tối', 'Switch to Dark mode')
      }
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
