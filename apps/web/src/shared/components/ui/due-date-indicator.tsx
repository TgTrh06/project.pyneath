import { CalendarClock } from 'lucide-react';
import { cn } from '../../lib/cn';
import { formatDateVi } from '../../lib/format';

export type DueDateUrgency = 'none' | 'completed' | 'overdue' | 'today' | 'soon' | 'normal';

export interface DueDateMeta {
  level: DueDateUrgency;
  daysRemaining: number | null;
  dateLabel: string;
  tooltip: string;
}

const MS_PER_DAY = 86_400_000;

function parseLocalMidnight(raw: string): Date | null {
  const isoDateMatch = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoDateMatch) {
    const year = Number.parseInt(isoDateMatch[1], 10);
    const month = Number.parseInt(isoDateMatch[2], 10) - 1;
    const day = Number.parseInt(isoDateMatch[3], 10);
    const dt = new Date(year, month, day);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

export function getDueDateMeta(
  dueDate: string | null | undefined,
  options?: { completed?: boolean; emptyLabel?: string; now?: Date },
): DueDateMeta {
  const emptyLabel = options?.emptyLabel ?? 'Chưa đặt hạn';
  if (!dueDate) {
    return { level: 'none', daysRemaining: null, dateLabel: emptyLabel, tooltip: emptyLabel };
  }

  const dueLocal = parseLocalMidnight(dueDate);
  const dateLabel = formatDateVi(dueDate);
  if (!dueLocal) {
    return { level: 'normal', daysRemaining: null, dateLabel, tooltip: dateLabel };
  }

  const ref = options?.now ?? new Date();
  const todayLocal = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const daysRemaining = Math.round((dueLocal.getTime() - todayLocal.getTime()) / MS_PER_DAY);

  if (options?.completed) {
    return {
      level: 'completed',
      daysRemaining,
      dateLabel,
      tooltip: `Đã hoàn tất phê duyệt · Hạn ${dateLabel}`,
    };
  }

  if (daysRemaining < 0) {
    return {
      level: 'overdue',
      daysRemaining,
      dateLabel,
      tooltip: `Quá hạn ${Math.abs(daysRemaining)} ngày (${dateLabel})`,
    };
  }

  if (daysRemaining === 0) {
    return {
      level: 'today',
      daysRemaining: 0,
      dateLabel,
      tooltip: `Đến hạn hôm nay (${dateLabel})`,
    };
  }

  if (daysRemaining <= 5) {
    return {
      level: 'soon',
      daysRemaining,
      dateLabel,
      tooltip: `Còn ${daysRemaining} ngày đến hạn (${dateLabel})`,
    };
  }

  return {
    level: 'normal',
    daysRemaining,
    dateLabel,
    tooltip: `Còn ${daysRemaining} ngày đến hạn (${dateLabel})`,
  };
}

const LEVEL_CLASS: Record<DueDateUrgency, string> = {
  none: 'text-muted-foreground/70',
  completed: 'text-muted-foreground',
  overdue: 'font-semibold text-rose',
  today: 'font-semibold text-rose',
  soon: 'font-medium text-amber',
  normal: 'text-muted-foreground',
};

export function DueDateIndicator({
  dueDate,
  completed = false,
  emptyLabel = 'Chưa đặt hạn',
  showIcon = true,
  now,
  className,
}: {
  dueDate: string | null | undefined;
  completed?: boolean;
  emptyLabel?: string;
  showIcon?: boolean;
  now?: Date;
  className?: string;
}) {
  const meta = getDueDateMeta(dueDate, { completed, emptyLabel, now });

  if (meta.level === 'none') {
    return (
      <span
        data-due-level="none"
        className={cn('whitespace-nowrap font-mono text-[12.5px] tabular-nums', LEVEL_CLASS.none, className)}
      >
        {meta.dateLabel}
      </span>
    );
  }

  return (
    <span
      title={meta.tooltip}
      aria-label={meta.tooltip}
      data-due-level={meta.level}
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap font-mono text-[12.5px] tabular-nums',
        LEVEL_CLASS[meta.level],
        className,
      )}
    >
      {showIcon && <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />}
      <span>{meta.dateLabel}</span>
    </span>
  );
}
