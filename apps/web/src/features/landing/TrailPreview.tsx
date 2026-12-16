import { useEffect, useId, useReducer, useRef } from 'react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { Button } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { PixelCornerTicks } from './LandingVisuals';
import {
  getVisibleSlots,
  initialPreviewState,
  previewReducer,
  trails,
} from './trailPreviewState';

export function TrailPreview() {
  const [state, dispatch] = useReducer(previewReducer, initialPreviewState);
  const prefersReduced = useReducedMotion();
  const userInteractedRef = useRef(false);
  const resultId = useId();
  const groupId = useId();

  useEffect(() => {
    if (prefersReduced) return;
    const timer = window.setTimeout(() => {
      if (!userInteractedRef.current) {
        dispatch({ type: 'start', index: 0 });
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [prefersReduced]);

  useEffect(() => {
    if (state.phase !== 'analyzing') return;
    const timer = window.setTimeout(() => {
      dispatch({ type: 'ready' });
    }, prefersReduced ? 0 : 380);
    return () => window.clearTimeout(timer);
  }, [state.phase, state.selected, prefersReduced]);

  const scenario = state.selected === null ? null : trails[state.selected];
  const visibleSlots = getVisibleSlots(state);

  const statusLabel =
    state.phase === 'idle'
      ? 'Lịch gốc'
      : state.phase === 'analyzing'
        ? 'Đang phân tích…'
        : state.phase === 'preview'
          ? 'Xem trước đổi lịch'
          : 'Đã áp dụng';

  const martenPose =
    state.phase === 'idle'
      ? 'idle'
      : state.phase === 'applied'
        ? 'happy'
        : 'thinking';

  return (
    <div className="w-full">
      <figure className="ethereal-glass-pixel relative m-0 grid overflow-hidden rounded-[2px]">
        <PixelCornerTicks />

        {/* Square Pixel-Modern Window Chrome */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/35 px-4 py-2.5 text-[11px] font-medium text-muted-foreground">
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-none bg-primary" aria-hidden="true" />
            <span className="truncate font-mono text-[10.5px] tracking-wide uppercase">
              TRỢ LÝ MARTEN · ĐIỀU PHỐI BẰNG NGÔN NGỮ TỰ NHIÊN
            </span>
          </span>
          <span className="shrink-0 rounded-[2px] border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[10.5px] font-medium text-foreground">
            {statusLabel}
          </span>
        </div>

        <div className="grid gap-3 p-4">
          {/* Section 1: 3 Natural-Language 1-Tap Prompt Chips */}
          <div className="grid gap-1.5">
            <span className="font-mono text-[10.5px] font-medium tracking-wider text-primary uppercase">
              Nói thử với Marten:
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn câu nói với Marten">
              {trails.map((item, index) => {
                const selected = state.selected === index;
                return (
                  <button
                    key={item.shortLabel}
                    type="button"
                    aria-pressed={selected}
                    aria-controls={resultId}
                    onClick={() => {
                      userInteractedRef.current = true;
                      dispatch({ type: 'start', index });
                    }}
                    className={cn(
                      'relative cursor-pointer rounded-[2px] border px-2.5 py-1.5 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                      selected
                        ? 'border-primary/50 bg-primary/12 text-foreground'
                        : 'border-border/90 bg-background/80 text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                    )}
                  >
                    {selected && (
                      <m.span
                        layoutId={`nlp-prompt-${groupId}`}
                        className="pointer-events-none absolute inset-0 rounded-[2px] ring-1 ring-primary/40"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">“{item.shortLabel}”</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 2: Mini Conversation Bubble */}
          <div
            id={resultId}
            aria-live="polite"
            aria-atomic="true"
            className="grid min-h-[72px] content-center gap-1.5 rounded-[2px] border border-border/75 bg-muted/20 px-3 py-2.5"
          >
            <AnimatePresence initial={false} mode="wait">
              {scenario && (
                <m.div
                  key={`prompt-${state.selected}`}
                  initial={prefersReduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="flex justify-end"
                >
                  <span className="max-w-[92%] truncate rounded-[2px] border border-border/80 bg-muted/80 px-2.5 py-1 text-xs font-medium text-foreground">
                    “{scenario.prompt}”
                  </span>
                </m.div>
              )}
            </AnimatePresence>

            <div className="flex items-start gap-2.5">
              <MartenMascot size="xs" pose={martenPose} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <h2 className="m-0 text-xs font-semibold leading-snug text-foreground sm:text-[13px]">
                  {!scenario
                    ? 'Đây là lịch gốc hôm nay. Chọn 1 câu nói phía trên để xem mình tự chèn hoặc dời lịch ngay nhé!'
                    : state.phase === 'analyzing'
                      ? 'Marten đang đọc quỹ giờ hôm nay và kiểm tra khung Thói quen…'
                      : state.phase === 'applied'
                        ? scenario.appliedNote
                        : scenario.reply}
                </h2>
              </div>
            </div>
          </div>

          {/* Section 3: Live Animated Timeline */}
          <ul className="m-0 grid list-none gap-1.5 p-0">
            <AnimatePresence initial={false}>
              {visibleSlots.map(slot => {
                const isHabit = slot.kind === 'habit';
                const isInserted = slot.kind === 'inserted';
                const isMoved = slot.kind === 'moved';
                const habitProtectedActive =
                  isHabit && (state.phase === 'preview' || state.phase === 'applied');

                return (
                  <m.li
                    key={slot.id}
                    layout={!prefersReduced}
                    initial={prefersReduced ? false : { opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      prefersReduced
                        ? undefined
                        : { opacity: 0, scale: 0.96, transition: { duration: 0.16 } }
                    }
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className={cn(
                      'relative flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-[2px] border px-2.5 py-1.5',
                      isInserted
                        ? 'border-primary/60 bg-primary/12'
                        : isHabit
                          ? cn(
                              'border-primary/45 bg-primary/10',
                              habitProtectedActive && 'ring-1 ring-primary/35',
                            )
                          : isMoved
                            ? 'border-primary/40 bg-background/95'
                            : 'border-border/80 bg-background/85',
                    )}
                  >
                    {isInserted && (
                      <span
                        className="absolute inset-y-0 left-0 w-1 bg-primary"
                        aria-hidden="true"
                      />
                    )}
                    <div className={cn('flex min-w-0 items-center gap-2', isInserted && 'pl-1.5')}>
                      <span className="inline-flex min-w-[72px] shrink-0 items-center gap-1 font-mono text-[11px] font-medium tabular-nums">
                        {slot.previousTime && (
                          <span className="text-muted-foreground/75 line-through">
                            {slot.previousTime}
                          </span>
                        )}
                        <span className={isMoved || isInserted ? 'font-semibold text-primary' : 'text-muted-foreground'}>
                          {slot.time}
                        </span>
                      </span>
                      <span className="truncate text-xs font-medium text-foreground">
                        {slot.title}
                      </span>
                    </div>

                    {isHabit ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] bg-background/90 px-1.5 py-0.5 text-[11px] font-medium text-foreground">
                        <StaticIcon name="shield" size={11} className="text-primary" />
                        <span>{slot.note}</span>
                      </span>
                    ) : isInserted || isMoved ? (
                      <span className="shrink-0 rounded-[2px] bg-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground">
                        {slot.note}
                      </span>
                    ) : (
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {slot.note}
                      </span>
                    )}
                  </m.li>
                );
              })}
            </AnimatePresence>
          </ul>

          {/* Section 4: 1-Tap Approve / Undo Row */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="rounded-[2px]"
              disabled={state.phase !== 'preview'}
              onClick={() => {
                userInteractedRef.current = true;
                dispatch({ type: 'apply' });
              }}
            >
              {state.phase === 'applied' ? 'Đã áp dụng' : 'Thử áp dụng'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[2px]"
              disabled={state.phase !== 'preview' && state.phase !== 'applied'}
              onClick={() => {
                userInteractedRef.current = true;
                dispatch({ type: 'undo' });
              }}
            >
              <StaticIcon name="undo" size={13} />
              <span>Hoàn tác về lịch gốc</span>
            </Button>
          </div>
        </div>

        <figcaption className="border-t border-border/80 bg-muted/25 px-4 py-2 text-center text-[11px] text-muted-foreground">
          Trợ lý AI chỉ đề xuất dựa trên dữ liệu riêng của bạn — lịch thật chỉ đổi khi bạn bấm Áp dụng và luôn hoàn tác được 1 chạm.
        </figcaption>
      </figure>
    </div>
  );
}
