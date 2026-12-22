import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import type { AccountRole, ReconciliationBundleSummary } from '@pyneath/contracts';
import { Popover, PopoverContent, PopoverTrigger } from './ui';
import { cn } from '../lib/cn';
import { fitWorkTabs, matchesSearch, matchesWork, workOptions } from '../lib/workFilters';

export function AdaptiveFilterToolbar({ bundles, role, value, onChange, query, onQueryChange, loading, searchLabel = 'Tìm kiếm hồ sơ' }: {
  bundles: ReconciliationBundleSummary[]; role: AccountRole; value: string; onChange: (key: string) => void;
  query: string; onQueryChange: (query: string) => void; loading: boolean; searchLabel?: string;
}) {
  const root = useRef<HTMLDivElement>(null), measures = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState<number[]>([]);
  const [open, setOpen] = useState(false);
  const options = workOptions(role), main = options.slice(0, 4);
  const searched = bundles.filter(bundle => matchesSearch(bundle, query));
  const count = (key: string) => searched.filter(bundle => matchesWork(bundle, key, role)).length;
  const current = options.find(option => option.key === value);
  const activeOutside = main.some((option, i) => option.key === value && visible.includes(i));
  const selectedLabel = current?.label ?? (value === 'risk' ? 'Rủi ro cao' : 'Trạng thái');
  const dropdownLabel = activeOutside ? 'Khác' : selectedLabel;
  const signature = options.map(option => option.key + count(option.key)).join('|') + loading;
  useLayoutEffect(() => {
    const recalculate = () => {
      if (!root.current || !measures.current || !search.current) return;
      const widths = [...measures.current.children].slice(0, 4).map(el => el.getBoundingClientRect().width);
      const activeIndex = main.findIndex(option => option.key === value);
      const available = root.current.clientWidth - search.current.clientWidth;
      const moreWidth = measures.current.children[4].getBoundingClientRect().width;
      const selectedWidth = Math.min(180, measures.current.children[5].getBoundingClientRect().width);
      let indices = fitWorkTabs(widths, available - moreWidth - 24, activeIndex);
      if (!indices.includes(activeIndex)) indices = fitWorkTabs(widths, available - selectedWidth - 24, activeIndex);
      // Keep room for readable search and touch controls in a narrow workspace.
      if (root.current.clientWidth < 480) indices = [];
      const focusedKey = (document.activeElement as HTMLElement)?.dataset.workTab;
      if (focusedKey && !indices.some(i => main[i].key === focusedKey)) trigger.current?.focus();
      setVisible(previous => previous.join() === indices.join() ? previous : indices);
    };
    recalculate();
    const observer = new ResizeObserver(recalculate);
    if (root.current) observer.observe(root.current);
    if (search.current) observer.observe(search.current);
    if (measures.current) observer.observe(measures.current);
    let live = true;
    void document.fonts.ready.then(() => { if (live) recalculate(); });
    return () => { live = false; observer.disconnect(); };
  }, [role, value, signature]);
  const badge = (key: string) => {
    const amount = count(key);
    return loading ? <span aria-label="Đang tải">—</span> : amount > 0 ? <span className={cn('rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums',
      key === 'needs_action' ? 'bg-amber-soft text-amber' : key === 'awaiting_approval' ? 'bg-pending-soft text-pending' : key === 'risk_verification' || key === 'risk' ? 'bg-rose-soft text-rose' : 'bg-muted text-muted-foreground')}>{amount}</span> : null;
  };
  const remaining = options.filter(option => !main.some((item, i) => item.key === option.key && visible.includes(i)));
  const choose = (key: string) => { onChange(key); setOpen(false); };
  return <div ref={root} data-testid="adaptive-filter-toolbar" className="relative mb-4 flex min-w-0 items-center gap-3 border-b border-border">
    <div aria-hidden="true" className="pointer-events-none invisible absolute inset-0 overflow-hidden">
    <div ref={measures} className="flex w-max whitespace-nowrap">
      {main.map(option => <span key={option.key} className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold">{option.label}{badge(option.key)}</span>)}
      <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px]">Khác<ChevronDown size={14} /></span>
      <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold">{selectedLabel}{badge(value)}<ChevronDown size={14} /></span>
    </div>
    </div>
    <div className={cn('flex min-w-0 shrink-0 items-center gap-4', !visible.length && 'hidden')}>
      {main.map((option, i) => visible.includes(i) && <button key={option.key} type="button" data-work-tab={option.key}
        aria-pressed={value === option.key} onClick={() => onChange(option.key)}
        className="flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent text-[13px] font-medium text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:font-semibold aria-pressed:text-foreground max-sm:min-h-11">
        {option.label}{badge(option.key)}
      </button>)}
    </div>
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button ref={trigger} type="button"
          className={cn('flex min-h-9 min-w-0 max-w-[min(180px,48%)] shrink items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent text-[13px] text-muted-foreground max-sm:min-h-11', !activeOutside && 'border-primary font-semibold text-foreground')}>
          <span className="truncate">{dropdownLabel}</span>{!activeOutside && badge(value)}<ChevronDown size={14} className="shrink-0" />
          <span className="sr-only"> — Lọc trạng thái hồ sơ, {selectedLabel}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12}
        style={{ maxHeight: 'min(70dvh, 520px, var(--radix-popover-content-available-height))' }}
        className="overflow-y-auto p-1.5"
        onKeyDown={event => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]')];
          const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
          buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
        }}>
        <div role="menu" aria-label="Bộ lọc hồ sơ">
          {remaining.map((option, i) => <div key={option.key}>
            {option.section !== remaining[i-1]?.section && <p className="px-2 pt-3 pb-1 text-[11px] font-semibold uppercase text-muted-foreground">{option.section}</p>}
            <button type="button" role="menuitemradio" aria-checked={value === option.key} onClick={() => choose(option.key)}
              className="flex min-h-9 w-full items-center justify-between gap-2 rounded px-2 text-left text-[13px] hover:bg-muted focus:bg-muted max-sm:min-h-11">
              <span>{value === option.key ? '✓ ' : ''}{option.label}</span>{badge(option.key)}
            </button>
          </div>)}
        </div>
      </PopoverContent>
    </Popover>
    <div ref={search} className="work-toolbar-search relative ml-auto w-[clamp(128px,24vw,260px)] min-w-0 shrink-0">
      <Search aria-hidden="true" size={15} className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-muted-foreground" />
      <input value={query} onChange={event => onQueryChange(event.target.value)} aria-label={searchLabel}
        placeholder="Tìm kiếm hồ sơ…" className="h-8 w-full min-w-0 rounded-lg border border-border bg-card pr-2 pl-7 text-[13px] text-foreground max-sm:h-11" />
    </div>
    <span role="status" className="sr-only">{loading ? 'Đang tải hồ sơ' : `${count(value)} hồ sơ phù hợp`}</span>
  </div>;
}
