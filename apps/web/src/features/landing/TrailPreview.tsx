import { useId, useReducer } from 'react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { ForestTotemAvatar } from '../../shared/components/botanical/ForestTotemAvatar';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { MartenMascot } from '../../shared/components/marten/MartenMascot';
import { Button } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { PixelCornerTicks } from './LandingVisuals';
import {
  getActiveScenario,
  initialSimulatorState,
  SIMULATOR_SCENARIOS,
  simulatorReducer,
} from './trailPreviewState';

export function TrailPreview() {
  const [state, dispatch] = useReducer(simulatorReducer, initialSimulatorState);
  const prefersReduced = useReducedMotion();
  const stageId = useId();
  const groupId = useId();

  const scenario = getActiveScenario(state);
  const isNightMode = scenario.mode === 'night';

  return (
    <div className="w-full" aria-label="Mô phỏng ván đấu Ma Sói AI Đêm/Ngày trực tiếp">
      <div className="ethereal-glass-pixel relative grid overflow-hidden rounded-[2px]">
        <PixelCornerTicks />

        {/* Square Pixel-Modern Window Chrome */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/35 px-4 py-2.5 text-[11px] font-medium text-muted-foreground sm:px-5">
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-none bg-primary" aria-hidden="true" />
            <span className="truncate font-mono text-[10.5px] tracking-wide uppercase">
              MÔ PHỎNG ĐÊM / NGÀY · QUẢN TRÒ CHỒN THÔNG
            </span>
          </span>
          <span className="shrink-0 rounded-[2px] border border-primary/45 bg-primary/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-foreground">
            {scenario.statusBadge}
          </span>
        </div>

        <div className="grid gap-3.5 p-4 sm:p-5">
          {/* 3 Interactive Scenarios */}
          <div className="grid gap-1.5">
            <span className="font-mono text-[10.5px] font-medium tracking-wider text-primary uppercase">
              Thử tương tác 3 tình huống ván đấu:
            </span>
            <div
              className="grid grid-cols-1 gap-2 sm:grid-cols-3"
              role="group"
              aria-label="Chọn kịch bản mô phỏng Ma Sói"
            >
              {SIMULATOR_SCENARIOS.map(item => {
                const selected = state.scenarioId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    aria-controls={stageId}
                    data-testid={`hero-sim-${item.id}`}
                    onClick={() => dispatch({ type: 'select', scenarioId: item.id })}
                    className={cn(
                      'relative cursor-pointer rounded-[2px] border px-2.5 py-2 text-center text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25',
                      selected
                        ? 'border-primary/60 bg-primary/15 text-foreground'
                        : 'border-border/90 bg-background/85 text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                    )}
                  >
                    {selected && (
                      <m.span
                        layoutId={`sim-tab-${groupId}`}
                        className="pointer-events-none absolute inset-0 rounded-[2px] ring-1 ring-primary/45"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 block truncate">{item.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Night/Day Adaptive Inner Stage (Explicit High-Contrast Surfaces) */}
          <div
            id={stageId}
            aria-live="polite"
            data-sim-mode={scenario.mode}
            className={cn(
              'grid gap-3 rounded-[2px] border p-3.5 transition-colors duration-300',
              isNightMode
                ? 'border-[#2d4a3a] bg-[#111e18] text-[#eef5f0]'
                : 'border-[#d4e1d7] bg-[#f8fbf9] text-[#0f1713]',
            )}
          >
            {/* Marten Narration + Avatar Trio */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <MartenMascot size="xs" pose={scenario.martenPose} className="mt-0.5 shrink-0" />
                <div className="min-w-0 grid gap-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        'rounded-[2px] px-1.5 py-0.5 font-mono text-[10px] font-semibold',
                        isNightMode ? 'bg-[#1f3d2e] text-[#9de0a8]' : 'bg-[#e3efe7] text-[#155739]',
                      )}
                    >
                      {isNightMode ? 'Chế độ Đêm Tối' : 'Chế độ Ban Ngày'}
                    </span>
                    {scenario.citationTag && scenario.targetMessageId && (
                      <button
                        type="button"
                        data-testid="hero-sim-cite-btn"
                        onClick={() => dispatch({ type: 'cite', messageId: scenario.targetMessageId! })}
                        className={cn(
                          'cursor-pointer rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors',
                          state.highlightedMsgId === scenario.targetMessageId
                            ? 'border-[#1d6b48] bg-[#1d6b48] text-[#ffffff]'
                            : 'border-[#1d6b48]/50 bg-[#1d6b48]/12 text-[#155739] hover:bg-[#1d6b48]/22',
                        )}
                      >
                        Bấm trích dẫn {scenario.citationTag}
                      </button>
                    )}
                  </div>
                  <p className="m-0 text-xs leading-relaxed sm:text-[13px]">{scenario.narration}</p>
                </div>
              </div>
              <div className="hidden shrink-0 items-center gap-1 sm:flex" aria-hidden="true">
                <ForestTotemAvatar seatIndex={3} size={26} />
                <ForestTotemAvatar seatIndex={2} size={26} />
              </div>
            </div>

            {/* Simulated Messages */}
            <AnimatePresence initial={false} mode="wait">
              <m.ul
                key={scenario.id}
                initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? undefined : { opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="m-0 grid list-none gap-2 p-0"
              >
                {scenario.messages.map(msg => {
                  const isHighlighted = state.highlightedMsgId === msg.id;
                  const isShield = msg.channel === 'shield';
                  return (
                    <li
                      key={msg.id}
                      data-highlighted={isHighlighted ? 'true' : 'false'}
                      className={cn(
                        'grid gap-1 rounded-[2px] border px-3 py-2 text-xs transition-all',
                        isNightMode
                          ? isShield
                            ? 'border-[#9a3b3b] bg-[#2a1518] text-[#ffdce0]'
                            : 'border-[#2b4738] bg-[#172820] text-[#e8f2eb]'
                          : isHighlighted
                            ? 'border-[#1d6b48] bg-[#e2f2e8] text-[#09120d] ring-1 ring-[#1d6b48]'
                            : 'border-[#d8e3db] bg-[#ffffff] text-[#111915]',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-[11.5px] font-semibold">{msg.sender}</strong>
                        <span
                          className={cn(
                            'rounded-[2px] px-1.5 py-0.5 font-mono text-[10px] font-medium',
                            isNightMode
                              ? isShield
                                ? 'bg-[#5c1e24] text-[#ffdce0]'
                                : 'bg-[#213a2d] text-[#a5deb0]'
                              : 'bg-[#edf4ef] text-[#165338]',
                          )}
                        >
                          {msg.badge}
                        </span>
                      </div>
                      <p className="m-0 text-[11.5px] leading-relaxed">{msg.text}</p>
                    </li>
                  );
                })}
              </m.ul>
            </AnimatePresence>

            {/* Bottom Verification Strip */}
            <div
              className={cn(
                'flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[11px]',
                isNightMode ? 'border-[#264032] text-[#a9c7b3]' : 'border-[#dde7df] text-[#354a3e]',
              )}
            >
              <span className="inline-flex items-center gap-1.5 font-medium">
                <StaticIcon name="shield" size={12} />
                <span>{scenario.aclNote}</span>
              </span>
              {scenario.id === 'day_citations' && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 rounded-[2px] px-2 text-[11px]"
                  onClick={() => dispatch({ type: 'cite', messageId: scenario.targetMessageId! })}
                >
                  {state.highlightedMsgId ? 'Bỏ chọn #msg' : 'Chiếu #msg-104'}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
