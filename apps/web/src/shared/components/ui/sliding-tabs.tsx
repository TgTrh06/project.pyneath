import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { m, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/cn';
import { FOLDER_TAB_SPRING } from '../../lib/motion';

export interface SlidingTabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  icon?: ReactNode;
  description?: string;
  group?: string;
}

interface TabGeometry {
  left: number;
  width: number;
}

interface VerticalTabGeometry {
  top: number;
  height: number;
}

/**
 * Exact 12x13 inverted concave fillet SVG that seamlessly bridges the 1px vertical
 * active-tab border into the 1px horizontal card top border, with a 1px bottom
 * card-fill apron to eliminate subpixel hairline cracks on 125%/150% DPI displays.
 */
function ConcaveFillet({ side }: { side: 'left' | 'right' }) {
  return (
    <svg
      width="12"
      height="13"
      viewBox="0 0 12 13"
      fill="none"
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute bottom-0 select-none',
        side === 'left' ? '-left-[12px]' : '-right-[12px] -scale-x-100',
      )}
    >
      <path
        d="M11.5 0 L12 0 L12 13 L0 13 L0 11.5 L0.5 11.5 A11 11 0 0 0 11.5 0.5 Z"
        fill="var(--card)"
      />
      <path
        d="M11.5 0 L11.5 0.5 A11 11 0 0 1 0.5 11.5 L0 11.5"
        stroke="var(--border)"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/**
 * Exact 13x12 inverted concave fillet SVG for Vertical Connected Folder-Tabs.
 * Bridges the active folder ear's horizontal top/bottom border smoothly into
 * the right-hand card's 1px vertical left border, with a 1px right apron inside
 * the card fill to prevent subpixel gaps on 125%/150% DPI displays.
 */
function VerticalConcaveFillet({ side }: { side: 'top' | 'bottom' }) {
  return (
    <svg
      width="13"
      height="12"
      viewBox="0 0 13 12"
      fill="none"
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute right-0 select-none',
        side === 'top' ? '-top-[12px]' : '-bottom-[12px] -scale-y-100',
      )}
    >
      <path
        d="M0 11.5 L0 12 L13 12 L13 0 L11.5 0 L11.5 0.5 A11 11 0 0 1 0.5 11.5 Z"
        fill="var(--card)"
      />
      <path
        d="M11.5 0 L11.5 0.5 A11 11 0 0 1 0.5 11.5 L0 11.5"
        stroke="var(--border)"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/**
 * Connected Folder-Tab strip inspired by the reference video:
 * - Active tab fuses seamlessly into the card below with 2 crisp inverted concave fillets
 * - First tab runs flush down the card's left border; subsequent tabs reveal the left fillet + card top-left corner
 * - Independent soft hover pill slides smoothly behind inactive tabs
 * - Accent Jade Emerald / Vero Mint top rim, icon, label & count badge for clear contrast in Light & Dark modes
 * - Full keyboard navigation (ArrowLeft / ArrowRight / Home / End) and prefers-reduced-motion support
 */
export function FolderTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel = 'Bộ lọc',
  tabTestIdPrefix,
  className,
}: {
  items: ReadonlyArray<SlidingTabOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  tabTestIdPrefix?: string;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeRect, setActiveRect] = useState<TabGeometry | null>(null);
  const [hoverRect, setHoverRect] = useState<TabGeometry | null>(null);
  const [hoveredValue, setHoveredValue] = useState<T | null>(null);

  const activeIndex = Math.max(
    0,
    items.findIndex(item => item.value === value),
  );
  const isFirstActive = activeIndex === 0;

  const measureTab = useCallback((index: number): TabGeometry | null => {
    const el = buttonRefs.current[index];
    if (!el) return null;
    return {
      left: el.offsetLeft,
      width: el.offsetWidth,
    };
  }, []);

  const syncMeasurements = useCallback(() => {
    const nextActive = measureTab(activeIndex);
    if (nextActive) setActiveRect(nextActive);
    if (hoveredValue !== null) {
      const hIdx = items.findIndex(item => item.value === hoveredValue);
      if (hIdx >= 0 && hIdx !== activeIndex) {
        setHoverRect(measureTab(hIdx));
      } else {
        setHoverRect(null);
      }
    }
  }, [activeIndex, hoveredValue, items, measureTab]);

  useLayoutEffect(() => {
    syncMeasurements();
  }, [syncMeasurements]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => syncMeasurements());
    ro.observe(track);
    buttonRefs.current.forEach(btn => {
      if (btn) ro.observe(btn);
    });
    return () => ro.disconnect();
  }, [items.length, syncMeasurements]);

  // Keep active tab visible when scrolling horizontally on compact viewports.
  useEffect(() => {
    const el = buttonRefs.current[activeIndex];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest' });
    }
  }, [activeIndex, prefersReducedMotion]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (items.length <= 1) return;
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % items.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + items.length) % items.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = items.length - 1;
    else return;

    e.preventDefault();
    const target = items[nextIdx];
    if (target) {
      onChange(target.value);
      buttonRefs.current[nextIdx]?.focus();
    }
  };

  const showHoverPill = Boolean(hoverRect && hoveredValue !== null && hoveredValue !== value);

  return (
    <div
      className={cn(
        'no-scrollbar relative z-20 -mb-[2px] flex min-w-0 max-w-full items-end overflow-x-auto',
        className,
      )}
    >
      <div
        ref={trackRef}
        role="tablist"
        aria-label={ariaLabel}
        onMouseLeave={() => {
          setHoveredValue(null);
          setHoverRect(null);
        }}
        className="relative inline-flex shrink-0 items-end pr-4"
      >
        {/* Independent gliding hover pill peeking smoothly behind the active folder tab */}
        {hoverRect && (
          <m.span
            aria-hidden="true"
            initial={false}
            animate={{
              x: hoverRect.left + 3,
              width: Math.max(0, hoverRect.width - 6),
              opacity: showHoverPill ? 1 : 0,
            }}
            transition={prefersReducedMotion ? { duration: 0.01 } : FOLDER_TAB_SPRING}
            className="pointer-events-none absolute top-[5px] bottom-[7px] left-0 z-10 rounded-[10px] bg-foreground/[0.065] dark:bg-white/[0.08]"
          />
        )}

        {/* Spring-gliding connected folder ear with crisp non-distorting 12x12 concave fillets */}
        {activeRect && (
          <m.span
            aria-hidden="true"
            data-folder-ear="true"
            initial={false}
            animate={{
              x: activeRect.left,
              width: activeRect.width,
            }}
            transition={prefersReducedMotion ? { duration: 0.01 } : FOLDER_TAB_SPRING}
            className="pointer-events-none absolute top-0 bottom-0 left-0 z-20 rounded-t-[13px] border-t border-r border-l border-border bg-card"
          >
            {/* Subtle Accent top highlight bar in Jade Emerald / Vero Mint */}
            <span className="absolute inset-x-3 top-0 h-[2.5px] rounded-b-full bg-primary" />

            {/* Left concave fillet: hidden smoothly on tab 0 so left edge runs straight into card */}
            <m.span
              initial={false}
              animate={{ opacity: isFirstActive ? 0 : 1 }}
              transition={{ duration: prefersReducedMotion ? 0.01 : 0.16 }}
              className="pointer-events-none absolute inset-y-0 left-0"
            >
              <ConcaveFillet side="left" />
            </m.span>

            {/* Right concave fillet: always bridges seamlessly into the card's top border */}
            <ConcaveFillet side="right" />
          </m.span>
        )}

        {items.map((item, idx) => {
          const active = item.value === value;
          const isStaticFallback = active && !activeRect;

          return (
            <button
              key={item.value}
              ref={el => {
                buttonRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              tabIndex={active ? 0 : -1}
              aria-selected={active}
              data-testid={tabTestIdPrefix ? `${tabTestIdPrefix}-${item.value}` : undefined}
              onClick={() => onChange(item.value)}
              onKeyDown={e => handleKeyDown(e, idx)}
              onMouseEnter={() => {
                setHoveredValue(item.value);
                if (!active) {
                  setHoverRect(measureTab(idx));
                } else {
                  setHoverRect(null);
                }
              }}
              onFocus={() => {
                if (!active) {
                  setHoveredValue(item.value);
                  setHoverRect(measureTab(idx));
                }
              }}
              onBlur={() => {
                setHoveredValue(null);
                setHoverRect(null);
              }}
              className={cn(
                'relative z-30 inline-flex h-[45px] shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap px-4 pb-[1px] text-[13.5px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                active
                  ? 'font-semibold text-primary'
                  : 'font-medium text-muted-foreground hover:text-foreground',
                isStaticFallback &&
                  'rounded-t-[13px] border-t border-r border-l border-border bg-card',
              )}
            >
              {isStaticFallback && (
                <>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-3 top-0 h-[2.5px] rounded-b-full bg-primary"
                  />
                  {idx > 0 && <ConcaveFillet side="left" />}
                  <ConcaveFillet side="right" />
                </>
              )}
              {item.icon && (
                <span
                  className={cn(
                    'inline-flex shrink-0 items-center transition-colors duration-150',
                    active ? 'text-primary' : 'text-muted-foreground',
                  )}
                >
                  {item.icon}
                </span>
              )}
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span
                  className={cn(
                    'inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none font-semibold tabular-nums transition-colors duration-150',
                    active
                      ? 'bg-primary/14 text-primary'
                      : 'bg-foreground/[0.06] text-muted-foreground dark:bg-white/[0.08]',
                  )}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Connected Folder-Tab + unified Card wrapper.
 * Automatically flattens the Card's top-left corner when tab 0 is selected so the left border
 * runs uninterrupted from the folder ear straight down the card edge.
 */
export function FolderTabsCard<T extends string>({
  items,
  value,
  onChange,
  ariaLabel = 'Bộ lọc',
  headerRight,
  toolbar,
  className,
  cardClassName,
  style,
  tabTestIdPrefix,
  children,
}: {
  items: ReadonlyArray<SlidingTabOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  headerRight?: ReactNode;
  toolbar?: ReactNode;
  className?: string;
  cardClassName?: string;
  style?: CSSProperties;
  tabTestIdPrefix?: string;
  children: ReactNode;
}) {
  const isFirstActive = items.findIndex(item => item.value === value) <= 0;

  return (
    <div style={style} className={cn('min-w-0', className)} data-folder-tabs-card="true">
      <div className="flex items-end justify-between gap-3">
        <FolderTabs
          items={items}
          value={value}
          onChange={onChange}
          ariaLabel={ariaLabel}
          tabTestIdPrefix={tabTestIdPrefix}
        />
        {headerRight && (
          <div className="hidden shrink-0 items-center gap-2 pb-2 sm:flex">{headerRight}</div>
        )}
      </div>

      <div
        className={cn(
          'relative z-10 overflow-hidden rounded-xl border border-border bg-card shadow-panel transition-[border-top-left-radius] duration-200',
          isFirstActive && 'rounded-tl-none',
          cardClassName,
        )}
      >
        {toolbar && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-3 sm:px-5">
            {toolbar}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

/**
 * Vertical Connected Folder-Tab rail for Settings & multi-section workspaces:
 * - Active folder ear glides smoothly vertically (FOLDER_TAB_SPRING) and fuses seamlessly
 *   into the right-hand card's left border using 13x12 concave fillets
 * - Crisp Vero Aqua (--primary) vertical accent bar along the outer left rim
 * - Independent soft hover pill slides smoothly behind inactive tabs
 * - Supports optional subtle section group headers ("Cá nhân" / "Doanh nghiệp")
 * - Full keyboard navigation (ArrowUp / ArrowDown / Home / End) & prefers-reduced-motion
 */
export function VerticalFolderTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel = 'Danh mục',
  tabTestIdPrefix,
  className,
}: {
  items: ReadonlyArray<SlidingTabOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  tabTestIdPrefix?: string;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeRect, setActiveRect] = useState<VerticalTabGeometry | null>(null);
  const [hoverRect, setHoverRect] = useState<VerticalTabGeometry | null>(null);
  const [hoveredValue, setHoveredValue] = useState<T | null>(null);

  const activeIndex = Math.max(
    0,
    items.findIndex(item => item.value === value),
  );
  const hasTopGroupHeader = Boolean(items[0]?.group);
  const isFlushTop = activeIndex === 0 && !hasTopGroupHeader;

  const measureTab = useCallback((index: number): VerticalTabGeometry | null => {
    const el = buttonRefs.current[index];
    if (!el) return null;
    return {
      top: el.offsetTop,
      height: el.offsetHeight,
    };
  }, []);

  const syncMeasurements = useCallback(() => {
    const nextActive = measureTab(activeIndex);
    if (nextActive) setActiveRect(nextActive);
    if (hoveredValue !== null) {
      const hIdx = items.findIndex(item => item.value === hoveredValue);
      if (hIdx >= 0 && hIdx !== activeIndex) {
        setHoverRect(measureTab(hIdx));
      } else {
        setHoverRect(null);
      }
    }
  }, [activeIndex, hoveredValue, items, measureTab]);

  useLayoutEffect(() => {
    syncMeasurements();
  }, [syncMeasurements]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => syncMeasurements());
    ro.observe(track);
    buttonRefs.current.forEach(btn => {
      if (btn) ro.observe(btn);
    });
    return () => ro.disconnect();
  }, [items.length, syncMeasurements]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (items.length <= 1) return;
    let nextIdx = idx;
    if (e.key === 'ArrowDown') nextIdx = (idx + 1) % items.length;
    else if (e.key === 'ArrowUp') nextIdx = (idx - 1 + items.length) % items.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = items.length - 1;
    else return;

    e.preventDefault();
    const target = items[nextIdx];
    if (target) {
      onChange(target.value);
      buttonRefs.current[nextIdx]?.focus();
    }
  };

  const showHoverPill = Boolean(hoverRect && hoveredValue !== null && hoveredValue !== value);

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-orientation="vertical"
      aria-label={ariaLabel}
      onMouseLeave={() => {
        setHoveredValue(null);
        setHoverRect(null);
      }}
      className={cn(
        'relative z-20 -mr-[1px] flex w-[252px] shrink-0 flex-col pb-4',
        hasTopGroupHeader && 'pt-3',
        className,
      )}
    >
      {/* Independent gliding hover pill peeking behind inactive items */}
      {hoverRect && (
        <m.span
          aria-hidden="true"
          initial={false}
          animate={{
            y: hoverRect.top + 3,
            height: Math.max(0, hoverRect.height - 6),
            opacity: showHoverPill ? 1 : 0,
          }}
          transition={prefersReducedMotion ? { duration: 0.01 } : FOLDER_TAB_SPRING}
          className="pointer-events-none absolute top-0 right-2 left-1 z-10 rounded-[10px] bg-foreground/[0.065] dark:bg-white/[0.08]"
        />
      )}

      {/* Spring-gliding vertical connected folder ear with crisp 13x12 concave fillets */}
      {activeRect && (
        <m.span
          aria-hidden="true"
          data-vertical-folder-ear="true"
          initial={false}
          animate={{
            y: activeRect.top,
            height: activeRect.height,
          }}
          transition={prefersReducedMotion ? { duration: 0.01 } : FOLDER_TAB_SPRING}
          className="pointer-events-none absolute top-0 right-0 left-0 z-20 rounded-l-[13px] border-t border-b border-l border-border bg-card"
        >
          {/* Left Vero Aqua accent highlight bar */}
          <span className="absolute inset-y-2.5 left-0 w-[3px] rounded-r-full bg-primary" />

          {/* Top concave fillet: hidden only when ear 0 runs flush with card top-left */}
          <m.span
            initial={false}
            animate={{ opacity: isFlushTop ? 0 : 1 }}
            transition={{ duration: prefersReducedMotion ? 0.01 : 0.16 }}
            className="pointer-events-none absolute inset-x-0 top-0"
          >
            <VerticalConcaveFillet side="top" />
          </m.span>

          {/* Bottom concave fillet: bridges smoothly into the card's left vertical border */}
          <VerticalConcaveFillet side="bottom" />
        </m.span>
      )}

      {items.map((item, idx) => {
        const active = item.value === value;
        const isStaticFallback = active && !activeRect;
        const prevGroup = idx > 0 ? items[idx - 1]?.group : undefined;
        const showGroupHeader = Boolean(item.group && item.group !== prevGroup);

        return (
          <div key={item.value} className="flex flex-col">
            {showGroupHeader && (
              <div
                className={cn(
                  'px-3.5 pb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground/85 uppercase select-none',
                  idx > 0 ? 'mt-4 border-t border-border/60 pt-3.5 mr-3' : 'pt-0.5',
                )}
              >
                {item.group}
              </div>
            )}
            <button
              ref={el => {
                buttonRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              tabIndex={active ? 0 : -1}
              aria-selected={active}
              data-testid={tabTestIdPrefix ? `${tabTestIdPrefix}-${item.value}` : undefined}
              onClick={() => onChange(item.value)}
              onKeyDown={e => handleKeyDown(e, idx)}
              onMouseEnter={() => {
                setHoveredValue(item.value);
                if (!active) setHoverRect(measureTab(idx));
                else setHoverRect(null);
              }}
              onFocus={() => {
                if (!active) {
                  setHoveredValue(item.value);
                  setHoverRect(measureTab(idx));
                }
              }}
              onBlur={() => {
                setHoveredValue(null);
                setHoverRect(null);
              }}
              className={cn(
                'relative z-30 flex h-[44px] w-full cursor-pointer items-center gap-2.5 px-4 text-left text-[13.5px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                active
                  ? 'font-semibold text-primary'
                  : 'font-medium text-muted-foreground hover:text-foreground',
                isStaticFallback &&
                  'rounded-l-[13px] border-t border-b border-l border-border bg-card',
              )}
            >
              {isStaticFallback && (
                <>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-2.5 left-0 w-[3px] rounded-r-full bg-primary"
                  />
                  {!isFlushTop && <VerticalConcaveFillet side="top" />}
                  <VerticalConcaveFillet side="bottom" />
                </>
              )}
              {item.icon && (
                <span
                  className={cn(
                    'inline-flex shrink-0 items-center transition-colors duration-150',
                    active ? 'text-primary' : 'text-muted-foreground',
                  )}
                >
                  {item.icon}
                </span>
              )}
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {typeof item.count === 'number' && (
                <span
                  className={cn(
                    'inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none font-semibold tabular-nums transition-colors duration-150',
                    active
                      ? 'bg-primary/14 text-primary'
                      : 'bg-foreground/[0.06] text-muted-foreground dark:bg-white/[0.08]',
                  )}
                >
                  {item.count}
                </span>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Responsive Vertical Connected Folder-Tabs + Card layout:
 * - Desktop (>= lg): vertical connected folder tabs seamlessly fused to the card's left edge
 * - Compact (< lg): automatically collapses into horizontal scrollable FolderTabs on top
 */
export function VerticalFolderTabsCard<T extends string>({
  items,
  value,
  onChange,
  ariaLabel = 'Danh mục',
  className,
  cardClassName,
  style,
  tabTestIdPrefix,
  children,
}: {
  items: ReadonlyArray<SlidingTabOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  className?: string;
  cardClassName?: string;
  style?: CSSProperties;
  tabTestIdPrefix?: string;
  children: ReactNode;
}) {
  const activeIdx = items.findIndex(item => item.value === value);
  const hasTopGroupHeader = Boolean(items[0]?.group);
  const isFirstDesktopFlush = activeIdx <= 0 && !hasTopGroupHeader;
  const isFirstMobileFlush = activeIdx <= 0;

  return (
    <div
      style={style}
      className={cn('flex min-w-0 flex-col lg:flex-row lg:items-start', className)}
      data-vertical-folder-tabs-card="true"
    >
      {/* Mobile / Tablet (< lg): horizontal connected folder tabs */}
      <div className="lg:hidden">
        <FolderTabs
          items={items}
          value={value}
          onChange={onChange}
          ariaLabel={ariaLabel}
          tabTestIdPrefix={tabTestIdPrefix ? `${tabTestIdPrefix}-mobile` : undefined}
        />
      </div>

      {/* Desktop (>= lg): vertical connected folder tabs */}
      <div className="hidden lg:block">
        <VerticalFolderTabs
          items={items}
          value={value}
          onChange={onChange}
          ariaLabel={ariaLabel}
          tabTestIdPrefix={tabTestIdPrefix}
        />
      </div>

      <div
        className={cn(
          'relative z-10 min-w-0 flex-1 overflow-hidden rounded-xl border border-border bg-card shadow-panel transition-[border-top-left-radius] duration-200',
          isFirstMobileFlush && 'rounded-tl-none',
          isFirstDesktopFlush ? 'lg:rounded-tl-none' : 'lg:rounded-tl-xl',
          cardClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Compact pill-style sliding tabs (kept for inline segmented surfaces / forest glass contexts).
 * Uses the Jade Emerald / Vero Mint --primary active fill.
 */
export function SlidingTabs<T extends string>({
  items,
  value,
  onChange,
  surface = 'auto',
  ariaLabel = 'Bộ lọc',
  className,
}: {
  items: ReadonlyArray<SlidingTabOption<T>>;
  value: T;
  onChange: (next: T) => void;
  surface?: 'auto' | 'forest';
  ariaLabel?: string;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const groupId = useId();
  const isForest = surface === 'forest';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex flex-wrap items-center gap-1 rounded-xl border p-1',
        isForest
          ? 'border-white/14 bg-white/[0.04] backdrop-blur-md'
          : 'border-border bg-muted/65',
        className,
      )}
    >
      {items.map(item => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              'relative inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors duration-150 active:scale-[0.985]',
              active
                ? isForest
                  ? 'font-semibold text-[#052026]'
                  : 'font-semibold text-primary-foreground'
                : isForest
                  ? 'text-[#a9c7cc] hover:text-[#f6fafb]'
                  : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {active && (
              <m.span
                layoutId={prefersReducedMotion ? undefined : groupId}
                transition={FOLDER_TAB_SPRING}
                aria-hidden="true"
                className={cn(
                  'absolute inset-0 rounded-lg shadow-sm',
                  isForest ? 'bg-[#2ec4d6]' : 'bg-primary',
                )}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap">
              {item.icon}
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 font-mono text-[11.5px] leading-none tabular-nums',
                    active
                      ? isForest
                        ? 'bg-[#052026]/16 text-[#052026]'
                        : 'bg-primary-foreground/18 text-primary-foreground'
                      : isForest
                        ? 'bg-white/10 text-[#c5dfe4]'
                        : 'bg-background/80 text-muted-foreground',
                  )}
                >
                  {item.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
