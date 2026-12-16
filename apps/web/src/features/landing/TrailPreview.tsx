import { useId, useReducer } from 'react';
import { m } from 'motion/react';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { Button } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { PixelCornerTicks } from './LandingVisuals';
import { initialPreviewState, previewReducer, trails } from './trailPreviewState';

export function TrailPreview() {
  const [state, dispatch] = useReducer(previewReducer, initialPreviewState);
  const resultId = useId();
  const groupId = useId();
  const trail = trails[state.selected] ?? trails[0];

  return (
    <div className="mx-auto w-full max-w-4xl">
      <figure className="ethereal-glass-pixel relative m-0 grid overflow-hidden rounded-[2px]">
        <PixelCornerTicks />

        {/* Square Pixel-Modern Window Chrome */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/35 px-5 py-3 text-[11px] font-medium text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-none bg-primary" aria-hidden="true" />
            <span>TRỢ LÝ MARTEN · MÔ PHỎNG ĐIỀU PHỐI NGÀY</span>
          </span>
          <span>Minh họa trực quan · Không lưu dữ liệu</span>
        </div>

        <div className="grid divide-y divide-border/80 md:grid-cols-[0.88fr_1.12fr] md:divide-x md:divide-y-0">
          <div className="grid min-w-0 content-start gap-3.5 p-5 sm:p-6">
            <span className="font-mono text-[11px] font-medium text-primary">
              01 / CHỌN BIẾN CỐ GIỮA NGÀY
            </span>
            <p className="m-0 text-sm font-medium text-foreground">
              Thử chọn một tình huống dễ làm vỡ kế hoạch:
            </p>

            <div className="grid gap-2" role="group" aria-label="Chọn tình huống minh họa">
              {trails.map((item, index) => {
                const selected = state.selected === index;
                return (
                  <button
                    key={item.label}
                    type="button"
                    aria-pressed={selected}
                    aria-controls={resultId}
                    onClick={() => dispatch({ type: 'select', index })}
                    className={cn(
                      'relative flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-[2px] border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                      selected
                        ? 'border-primary/45 bg-primary/10 text-foreground'
                        : 'border-border/90 bg-background/80 text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                    )}
                  >
                    {selected && (
                      <m.span
                        layoutId={`trail-choice-${groupId}`}
                        className="pointer-events-none absolute inset-0 rounded-[2px] ring-1 ring-primary/40"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 flex min-w-0 items-center gap-2.5">
                      <span aria-hidden="true" className="inline-flex shrink-0 items-center font-mono text-primary">
                        {selected ? <StaticIcon name="check" size={13} /> : '□'}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-medium text-foreground">
                          {item.label}
                        </span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {item.hint}
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <span className="text-xs text-muted-foreground">
              Marten luôn xem trước lịch đổi — không tự ý sửa lịch của bạn.
            </span>
          </div>

          <div className="flex min-w-0 flex-col justify-between gap-4 bg-muted/20 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-medium text-primary">
                02 / CHẨN ĐOÁN &amp; PHƯƠNG ÁN
              </span>
              <span className="rounded-[2px] border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-medium text-foreground">
                {state.applied ? 'Đã áp dụng' : 'Xem trước lịch'}
              </span>
            </div>

            <div className="grid gap-3.5">
              {/* Block 1: Friendly Marten Diagnosis */}
              <div className="flex items-start gap-3">
                <MartenMascot
                  size="xs"
                  pose={state.applied ? 'happy' : 'thinking'}
                  className="mt-0.5 shrink-0"
                />
                <div id={resultId} aria-live="polite" aria-atomic="true" className="min-w-0 flex-1">
                  <h2 className="m-0 text-sm font-semibold leading-snug text-foreground">
                    {state.applied ? trail.appliedNote : trail.diagnosis}
                  </h2>
                </div>
              </div>

              {/* Block 2: Visual Mini Timeline */}
              <ul className="m-0 grid list-none gap-1.5 p-0">
                {trail.slots.map(slot => {
                  const isHabit = slot.kind === 'habit';
                  const isChanged = slot.kind === 'moved' || slot.kind === 'inserted';
                  return (
                    <li
                      key={`${slot.time}-${slot.title}`}
                      className={cn(
                        'flex min-w-0 items-center justify-between gap-2 rounded-[2px] border px-2.5 py-2',
                        isHabit
                          ? 'border-primary/45 bg-primary/10'
                          : 'border-border/80 bg-background/85',
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-[66px] shrink-0 font-mono text-[11px] font-medium text-muted-foreground tabular-nums">
                          {slot.time}
                        </span>
                        <span className="truncate text-xs font-medium text-foreground">
                          {slot.title}
                        </span>
                      </div>

                      {isHabit ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] bg-background/85 px-1.5 py-0.5 text-[11px] font-medium text-foreground">
                          <StaticIcon name="shield" size={12} className="text-primary" />
                          <span>{slot.note}</span>
                        </span>
                      ) : isChanged ? (
                        <span className="shrink-0 rounded-[2px] bg-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground">
                          {slot.note}
                        </span>
                      ) : (
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {slot.note}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Block 3: 1-Tap Action Row */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <Button
                type="button"
                size="sm"
                className="rounded-[2px]"
                disabled={state.applied}
                onClick={() => dispatch({ type: 'apply' })}
              >
                {state.applied ? 'Đã áp dụng' : 'Thử áp dụng'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-[2px]"
                disabled={!state.applied}
                onClick={() => dispatch({ type: 'undo' })}
              >
                <StaticIcon name="undo" size={13} />
                <span>Hoàn tác</span>
              </Button>
            </div>
          </div>
        </div>

        <figcaption className="border-t border-border/80 bg-muted/25 px-4 py-2.5 text-center text-[11px] text-muted-foreground">
          Trợ lý AI chỉ đề xuất dựa trên dữ liệu riêng của bạn — lịch thật chỉ đổi khi bạn bấm Áp dụng và luôn hoàn tác được 1 chạm.
        </figcaption>
      </figure>
    </div>
  );
}
