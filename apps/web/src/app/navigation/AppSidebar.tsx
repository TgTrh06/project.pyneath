import { useState } from 'react';
import { Building2, ChevronsUpDown, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { VeruneWordmark, VeruneInitial } from '../../shared/components/brand/BrandMark';
import { Popover, PopoverContent, PopoverTrigger, Tooltip, TooltipContent, TooltipTrigger } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import type { AppRoute } from '../../shared/types/domain';
import { getDefaultHashForRole, isNavItemActive, type NavItem } from '../router';

type Props = {
  session: AuthSession;
  items: NavItem[];
  route: AppRoute;
  compact: boolean;
  toggle: () => void;
  navigate: (hash: string) => void;
  mobile?: boolean;
  showApprovalWorkspace?: boolean;
};

const spaces = [
  { key: 'management', hash: 'admin/metrics', label: 'Quản trị' },
  { key: 'approval', hash: 'admin/approvals', label: 'Phê duyệt' },
];

function WorkspaceSwitcher({ items, compact, navigate }: Pick<Props, 'items' | 'compact' | 'navigate'>) {
  const [open, setOpen] = useState(false);
  const options = (
    <div role="group" aria-label="Không gian làm việc" className="flex gap-1 rounded-xl border border-sidebar-border bg-black/15 p-1">
      {spaces.map(space => (
        <button key={space.key} type="button" aria-pressed={items[0]?.workspace === space.key}
          data-testid={`workspace-${space.key}`}
          className="min-h-10 flex-1 cursor-pointer rounded-lg px-1 text-[13px] font-medium text-sidebar-muted transition-colors hover:text-white aria-pressed:bg-sidebar-active aria-pressed:text-white lg:min-h-9"
          onClick={() => { setOpen(false); navigate(space.hash); }}>
          {space.label}
        </button>
      ))}
    </div>
  );
  if (!compact) return <div className="mx-3 mt-3">{options}</div>;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Chuyển không gian làm việc" title="Chuyển không gian làm việc"
          className="mx-auto mt-3 grid size-10 cursor-pointer place-items-center rounded-lg border border-sidebar-border text-sidebar-foreground hover:bg-sidebar-hover">
          <ChevronsUpDown size={18} />
        </button>
      </PopoverTrigger>
      <PopoverContent side="right" align="start" aria-label="Chuyển không gian làm việc" className="w-56 border-sidebar-border bg-sidebar p-1">
        {options}
      </PopoverContent>
    </Popover>
  );
}

export function AppSidebar({ session, items, route, compact, toggle, navigate, mobile, showApprovalWorkspace = true }: Props) {
  const role = { admin: 'Quản trị viên', accountant: 'Kế toán', vendor: 'Nhà cung cấp' }[session.role];
  const Toggle = mobile ? X : compact ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = mobile ? 'Đóng menu' : compact ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng';
  const link = (item: NavItem) => {
    const Icon = item.icon;
    const button = (
      <button type="button" data-testid={`nav-tab-${item.key}`}
        aria-label={item.label} aria-current={isNavItemActive(item, route) ? 'page' : undefined}
        onClick={() => navigate(item.hash)}
        className={cn(
          'relative flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-white aria-[current=page]:bg-sidebar-active aria-[current=page]:font-semibold aria-[current=page]:text-white lg:min-h-10',
          compact && 'justify-center px-0',
        )}>
        <Icon size={18} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
        {!compact && item.label}
      </button>
    );
    return compact ? (
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="right">{item.label}</TooltipContent>
      </Tooltip>
    ) : button;
  };

  return (
    <>
      <div className={cn('flex shrink-0 items-center justify-between border-b border-sidebar-border px-4', compact ? 'flex-col gap-2 px-2 py-3' : 'h-14')}>
        <button type="button" className="flex cursor-pointer items-center gap-2.5 rounded-lg text-lg font-semibold tracking-tight text-sidebar-foreground"
          aria-label="Verune, về trang làm việc chính" onClick={() => navigate(getDefaultHashForRole(session.role))}>
          {compact ? <VeruneInitial className="size-7" /> : <VeruneWordmark className="h-auto w-32" />}
        </button>
        <button type="button" aria-label={toggleLabel} title={toggleLabel} onClick={toggle}
          aria-expanded={mobile ? undefined : !compact}
          className="grid size-10 cursor-pointer place-items-center rounded-lg text-sidebar-muted hover:bg-sidebar-hover hover:text-white">
          <Toggle size={18} aria-hidden="true" />
        </button>
      </div>
      {!compact && (
        <div className="mx-4 mt-5 flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-sidebar-border bg-sidebar-hover text-[#e4c88c]">
            <Building2 aria-hidden="true" size={18} strokeWidth={1.6} />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-sidebar-foreground [overflow-wrap:anywhere]">{session.organizationName}</p>
            <p className="mt-0.5 text-xs text-sidebar-muted">{role}</p>
          </div>
        </div>
      )}
      {session.role === 'admin' && showApprovalWorkspace && <WorkspaceSwitcher items={items} compact={compact} navigate={navigate} />}
      <nav aria-label="Điều hướng chính" className={cn('flex flex-1 flex-col gap-1 p-3', compact && 'px-2')}>
        {items.map((item, i) => (
          <div key={item.key} className={cn(!item.group && 'mt-auto border-t border-sidebar-border pt-3')}>
            {item.group && item.group !== items[i - 1]?.group && (
              compact
                ? i > 0 && <div className="mx-2 my-2 border-t border-sidebar-border" />
                : <p className="mt-4 mb-2 px-3 text-[11px] font-semibold tracking-wider text-sidebar-muted uppercase">{item.group}</p>
            )}
            {link(item)}
          </div>
        ))}
      </nav>
    </>
  );
}
