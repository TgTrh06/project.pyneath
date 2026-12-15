import { useId, useReducer } from 'react';
import { m } from 'motion/react';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { Button } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { PixelCornerTicks } from './LandingVisuals';
import { previewReducer, trails } from './trailPreviewState';

export function TrailPreview() {
  const [state, dispatch] = useReducer(previewReducer, { selected: null, small: false });
  const resultId = useId();
  const groupId = useId();
  const trail = state.selected === null ? null : trails[state.selected];

  return (
    <div className="mx-auto w-full max-w-4xl">
      <figure className="ethereal-glass-pixel relative m-0 grid overflow-hidden rounded-[2px]">
        <PixelCornerTicks />

        {/* Square Pixel-Modern Window Chrome */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/35 px-5 py-3 text-[11px] font-medium text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-none bg-primary" aria-hidden="true" />
            <span>MỘT KHOẢNH KHẮC BẮT ĐẦU</span>
          </span>
          <span>Minh họa tương tác · Không lưu dữ liệu</span>
        </div>

        <div className="grid divide-y divide-border/80 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="grid gap-3.5 p-5 sm:p-6">
            <span className="font-mono text-[11px] font-medium text-primary">01 / ĐANG TRONG ĐẦU</span>
            <p className="m-0 text-sm font-medium text-foreground">Chọn một việc đang vướng.</p>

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
                      'relative flex min-h-10 cursor-pointer items-center gap-2 rounded-[2px] border px-3 py-2 text-left text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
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
                    <span className="relative z-10 inline-flex items-center gap-2">
                      <span aria-hidden="true" className="inline-flex items-center font-mono text-primary">
                        {selected ? <StaticIcon name="check" size={13} /> : '□'}
                      </span>
                      <span>{item.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <span className="text-xs text-muted-foreground">Một việc thôi. Những việc khác có thể chờ.</span>
          </div>

          <div className="flex flex-col justify-between gap-4 bg-muted/20 p-5 sm:p-6">
            <div className="flex items-center justify-between font-mono text-[11px] font-medium text-primary">
              <span>02 / MỘT BƯỚC NHỎ</span>
              <span className="h-1.5 w-1.5 rounded-none bg-primary" aria-hidden="true" />
            </div>

            <div id={resultId} aria-live="polite" aria-atomic="true" className="grid gap-1.5">
              <m.h2
                key={`${state.selected}-${state.small}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16 }}
                className="m-0 text-sm font-semibold leading-snug text-foreground"
              >
                {trail ? (state.small ? trail.smaller : trail.step) : 'Bắt đầu từ điều đang vướng.'}
              </m.h2>
              <p className="m-0 text-xs leading-relaxed text-muted-foreground">
                {trail
                  ? state.small
                    ? 'Đến đây thôi cũng được. Bạn chọn khi nào bắt đầu.'
                    : 'Gợi ý: 5 phút. Chỉ bắt đầu, chưa cần hoàn hảo.'
                  : 'Chọn một tình huống để xem gợi ý bước đầu tiên.'}
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit rounded-[2px]"
              aria-disabled={!trail || state.small}
              onClick={() => dispatch({ type: 'shrink' })}
            >
              Nhỏ hơn một chút
            </Button>
          </div>
        </div>

        <figcaption className="border-t border-border/80 bg-muted/25 px-4 py-2.5 text-center text-[11px] text-muted-foreground">
          Các gợi ý có sẵn để minh họa cách chia nhỏ công việc. Bạn luôn là người chọn.
        </figcaption>
      </figure>
    </div>
  );
}
