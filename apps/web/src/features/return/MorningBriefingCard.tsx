import { useMemo, useState } from 'react';
import type { HabitSlot, HabitWithStats, PomodoroTelemetry, ScheduleBlock, TaskNode } from '@pyneath/contracts';
import { PixelCornerTicks } from '../../shared/components/botanical/PineGrassAccents';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { Badge, Button } from '../../shared/components/ui';

export interface MorningBriefingSummary {
  peakWindowLabel: string;
  protectedHabitCount: number;
  overdueCount: number;
  openTaskCount: number;
  plannedMinutes: number;
  isOverloaded: boolean;
}

export function computeMorningBriefing({
  blocks,
  tasks,
  habits,
  habitSlots,
  telemetry,
  nowMs = Date.now(),
}: {
  blocks: ScheduleBlock[];
  tasks: TaskNode[];
  habits: HabitWithStats[];
  habitSlots: HabitSlot[];
  telemetry: PomodoroTelemetry[];
  nowMs?: number;
}): MorningBriefingSummary {
  // Estimate user's strongest focus hour window from completed session history
  const hourScores = new Map<number, number>();
  for (const session of telemetry) {
    if (!session.completed || session.actualFocusSeconds < 300) continue;
    const parsed = new Date(session.startedAt);
    if (Number.isNaN(parsed.getTime())) continue;
    const h = parsed.getHours();
    const score = session.actualFocusSeconds / 60 - session.interruptionCount * 5;
    hourScores.set(h, (hourScores.get(h) ?? 0) + Math.max(5, score));
  }

  let bestHour = 9;
  let bestScore = -1;
  for (const [hour, score] of hourScores.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestHour = hour;
    }
  }
  const endHour = (bestHour + 2) % 24;
  const peakWindowLabel = `${String(bestHour).padStart(2, '0')}:00–${String(endHour).padStart(2, '0')}:00`;

  const hardHabitSlots = habitSlots.filter(s => s.rigidity === 'hard').length;
  const protectedHabitCount = hardHabitSlots > 0 ? hardHabitSlots : habits.filter(h => !h.archived).length;

  const overdueCount = blocks.filter(b => {
    const endAtMs = Date.parse(b.endAt);
    return Number.isFinite(endAtMs) && endAtMs < nowMs;
  }).length;

  const blockMinutes = blocks.reduce((sum, blk) => {
    const diff = (Date.parse(blk.endAt) - Date.parse(blk.startAt)) / 60000;
    return sum + (Number.isFinite(diff) && diff > 0 ? Math.round(diff) : 0);
  }, 0);
  const taskMinutes = tasks.reduce((sum, task) => sum + (task.calibratedMinutes ?? task.estimatedMinutes), 0);
  const plannedMinutes = blockMinutes > 0 ? blockMinutes : taskMinutes;
  const isOverloaded = overdueCount > 0 || plannedMinutes > 360 || tasks.length >= 6;

  return {
    peakWindowLabel,
    protectedHabitCount,
    overdueCount,
    openTaskCount: tasks.length,
    plannedMinutes,
    isOverloaded,
  };
}

function dismissKey(todayIso: string): string {
  return `pyneath:briefing-dismissed:${todayIso}`;
}

function readDismissed(todayIso: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(dismissKey(todayIso)) === '1';
  } catch {
    return false;
  }
}

export function MorningBriefingCard({
  todayIso,
  blocks,
  tasks,
  habits,
  habitSlots,
  telemetry,
  onQuickPrompt,
}: {
  todayIso: string;
  blocks: ScheduleBlock[];
  tasks: TaskNode[];
  habits: HabitWithStats[];
  habitSlots: HabitSlot[];
  telemetry: PomodoroTelemetry[];
  onQuickPrompt: (prompt: string, autoRun: boolean) => void;
}) {
  const [dismissed, setDismissed] = useState<boolean>(() => readDismissed(todayIso));

  const briefing = useMemo(
    () => computeMorningBriefing({ blocks, tasks, habits, habitSlots, telemetry }),
    [blocks, tasks, habits, habitSlots, telemetry],
  );

  if (dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(dismissKey(todayIso), '1');
    } catch {
      // Non-fatal in private browsing
    }
  };

  const replanPrompt =
    briefing.overdueCount > 0
      ? `Hôm nay có ${briefing.overdueCount} khung giờ đang trễ nhịp. Hãy sắp xếp lại các đầu việc còn mở theo giờ tỉnh táo nhất quanh ${briefing.peakWindowLabel} và giữ nguyên khung giờ thói quen cố định.`
      : `Hãy sắp xếp gọn ${briefing.openTaskCount || 'các'} đầu việc hôm nay ưu tiên khung giờ tỉnh táo ${briefing.peakWindowLabel} và giữ nguyên khung giờ thói quen cố định.`;

  return (
    <section
      aria-label="Bản tin đầu ngày từ Marten"
      className="relative grid gap-2.5 rounded-[2px] border border-border bg-card px-4 py-3"
    >
      <PixelCornerTicks />
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <MartenMascot
            size="xs"
            pose={briefing.overdueCount > 0 ? 'thinking' : 'happy'}
            className="shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-foreground">
                Bản tin đầu ngày · Trợ lý Marten
              </h2>
              <Badge variant={briefing.overdueCount > 0 ? 'chestnut' : 'secondary'}>
                {briefing.overdueCount > 0
                  ? `${briefing.overdueCount} khối trễ giờ`
                  : briefing.isOverloaded
                    ? 'Nhịp làm việc khá dày'
                    : 'Nhịp ngày cân bằng'}
              </Badge>
            </div>
            <p className="m-0 mt-0.5 text-xs leading-relaxed text-muted-foreground">
              Khung giờ tỉnh táo nhất quanh{' '}
              <strong className="font-medium text-foreground">{briefing.peakWindowLabel}</strong> · bảo vệ{' '}
              <strong className="font-medium text-foreground">{briefing.protectedHabitCount} thói quen cố định</strong>
              {briefing.overdueCount > 0
                ? ' — nên xếp lại nhẹ các khung đã trễ.'
                : briefing.openTaskCount > 0
                  ? ` · ${briefing.openTaskCount} đầu việc mở (~${briefing.plannedMinutes}p).`
                  : ' · chọn nhanh một thao tác bên phải khi cần Marten phụ sắp lịch.'}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Ẩn hôm nay · bản tin đầu ngày"
          className="h-7 shrink-0 px-2 text-xs text-muted-foreground"
          onClick={handleDismiss}
        >
          Ẩn hôm nay
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2">
        <Button size="sm" variant="secondary" onClick={() => onQuickPrompt(replanPrompt, true)}>
          <StaticIcon name="sparkle" size={13} />
          <span>{briefing.overdueCount > 0 ? 'Xếp lại lịch trễ' : 'Xếp lịch hôm nay'}</span>
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            onQuickPrompt(
              'Chèn việc gấp 30p xử lý đầu việc ưu tiên trước 17:00 mà vẫn giữ nguyên khung giờ thói quen.',
              false,
            )
          }
        >
          Chèn việc gấp 30p
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            onQuickPrompt(
              'Chiều nay hơi đuối sức, hãy giảm tải buổi chiều và dời bớt đầu việc nặng sang khung giờ tỉnh táo ngày mai.',
              true,
            )
          }
        >
          Giảm tải buổi chiều
        </Button>
      </div>
    </section>
  );
}
