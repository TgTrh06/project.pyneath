import type { CSSProperties, ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type KpiTone = 'primary' | 'indigo' | 'amber' | 'rose';

const TONE_STYLES: Record<
  KpiTone,
  {
    card: string;
    overlay: string;
    label: string;
    value: string;
    subtext: string;
    iconBox: string;
  }
> = {
  primary: {
    card: 'border-[#1d4c40] bg-[#102f28] text-[#f8f7f2] shadow-sm hover:border-[#89ddb4]/55 dark:border-[#286353] dark:bg-[#163c32] dark:hover:border-[#89ddb4]/55',
    overlay: 'group-hover:bg-[#89ddb4]/[0.11]',
    label: 'text-[#c9dfd4]',
    value: 'text-[#f8f7f2]',
    subtext: 'text-[#b8d2c5]',
    iconBox: 'bg-white/10 text-[#89ddb4] ring-1 ring-[#89ddb4]/25',
  },
  indigo: {
    card: 'border-border bg-card text-foreground shadow-xs hover:border-[#4361ee]/45 dark:hover:border-[#8fa8ff]/45',
    overlay: 'group-hover:bg-[#4361ee]/[0.07] dark:group-hover:bg-[#8fa8ff]/[0.11]',
    label: 'text-muted-foreground',
    value: 'text-foreground',
    subtext: 'text-muted-foreground',
    iconBox: 'bg-[#4361ee]/10 text-[#3b54d4] dark:bg-[#8fa8ff]/15 dark:text-[#96afff]',
  },
  amber: {
    card: 'border-border bg-card text-foreground shadow-xs hover:border-[#c88418]/45 dark:hover:border-[#f2be6b]/45',
    overlay: 'group-hover:bg-[#c88418]/[0.08] dark:group-hover:bg-[#f2be6b]/[0.11]',
    label: 'text-muted-foreground',
    value: 'text-foreground',
    subtext: 'text-muted-foreground',
    iconBox: 'bg-[#c88418]/12 text-[#a86207] dark:bg-[#f2be6b]/15 dark:text-[#f5c77a]',
  },
  rose: {
    card: 'border-border bg-card text-foreground shadow-xs hover:border-[#c82d3e]/45 dark:hover:border-[#ff8590]/45',
    overlay: 'group-hover:bg-[#c82d3e]/[0.08] dark:group-hover:bg-[#ff8590]/[0.12]',
    label: 'text-muted-foreground',
    value: 'text-foreground',
    subtext: 'text-muted-foreground',
    iconBox: 'bg-[#c82d3e]/12 text-[#c42436] dark:bg-[#ff8590]/15 dark:text-[#ff8a95]',
  },
};

export interface KpiCardProps {
  tone: KpiTone;
  label: string;
  value: ReactNode;
  subtext?: ReactNode;
  icon: ReactNode;
  onClick?: () => void;
  style?: CSSProperties;
  className?: string;
  'data-testid'?: string;
}

export function KpiCard({
  tone,
  label,
  value,
  subtext,
  icon,
  onClick,
  style,
  className,
  'data-testid': testId,
}: KpiCardProps) {
  const styles = TONE_STYLES[tone];
  const baseClass = cn(
    'group relative flex w-full flex-col overflow-hidden rounded-xl border p-4 text-left transition-[transform,border-color,box-shadow,background-color] duration-200 ease-out',
    onClick && 'cursor-pointer hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    styles.card,
    className,
  );

  const inner = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 bg-transparent transition-colors duration-200',
          styles.overlay,
        )}
      />
      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className={cn('text-[13px] font-medium leading-snug', styles.label)}>{label}</span>
        <span
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-lg transition-transform duration-200 group-hover:scale-105',
            styles.iconBox,
          )}
          aria-hidden="true"
        >
          {icon}
        </span>
      </div>
      <div
        className={cn(
          'relative z-10 mt-2 font-mono text-[26px] leading-tight font-bold tracking-tight tabular-nums',
          styles.value,
        )}
      >
        {value}
      </div>
      {subtext && (
        <div className={cn('relative z-10 mt-1 text-[12.5px] leading-snug tabular-nums', styles.subtext)}>
          {subtext}
        </div>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        style={style}
        data-kpi-tone={tone}
        data-testid={testId}
        className={baseClass}
      >
        {inner}
      </button>
    );
  }

  return (
    <div style={style} data-kpi-tone={tone} data-testid={testId} className={baseClass}>
      {inner}
    </div>
  );
}
