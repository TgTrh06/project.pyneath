import { useId, useReducer } from 'react';
import { m } from 'motion/react';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { Button } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { previewReducer, trails } from './trailPreviewState';

export function TrailPreview() {
  const [state, dispatch] = useReducer(previewReducer, { selected: null, small: false });
  const resultId = useId();
  const groupId = useId();
  const trail = state.selected === null ? null : trails[state.selected];

  return (
    <div className="w-full">
      <figure className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-md sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          <span>MỘT KHOẢNH KHẮC BẮT ĐẦU</span>
          <span>Minh họa tương tác · Không lưu dữ liệu</span>
        </div>

        <div className="grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-stretch">
          <div className="grid gap-3 rounded-xl border border-border bg-background/80 p-3.5">
            <span className="text-[11px] font-semibold tracking-wider text-primary uppercase">
              01 / ĐANG TRONG ĐẦU
            </span>
            <p className="text-sm font-medium text-foreground">Chọn một việc đang vướng.</p>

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
                      'relative flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                      selected
                        ? 'border-primary/40 bg-primary/10 text-foreground'
                        : 'border-border bg-card text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                    )}
                  >
                    {selected && (
                      <m.span
                        layoutId={`trail-choice-${groupId}`}
                        className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-primary/40"
                        transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-2">
                      <span aria-hidden="true" className="inline-flex items-center text-primary">
                        {selected ? <StaticIcon name="check" size={14} /> : '○'}
                      </span>
                      <span>{item.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-muted-foreground">Một việc thôi. Những việc khác có thể chờ.</span>
          </div>

          <span className="hidden items-center justify-center text-muted-foreground md:flex" aria-hidden="true">
            <StaticIcon name="arrowRight" size={20} />
          </span>

          <div className="flex flex-col justify-between gap-4 rounded-xl border border-primary/25 bg-primary/5 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider text-primary uppercase">
              <span>02 / MỘT BƯỚC NHỎ</span>
              <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
            </div>

            <div id={resultId} aria-live="polite" aria-atomic="true" className="grid gap-2">
              <m.h2
                key={`${state.selected}-${state.small}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
                className="text-base font-bold leading-snug text-foreground"
              >
                {trail ? (state.small ? trail.smaller : trail.step) : 'Bắt đầu từ điều đang vướng.'}
              </m.h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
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
              className="w-fit"
              aria-disabled={!trail || state.small}
              onClick={() => dispatch({ type: 'shrink' })}
            >
              Nhỏ hơn một chút
            </Button>
          </div>
        </div>

        <figcaption className="text-center text-xs text-muted-foreground">
          Các gợi ý có sẵn để minh họa cách chia nhỏ công việc. Bạn luôn là người chọn.
        </figcaption>
      </figure>
    </div>
  );
}
