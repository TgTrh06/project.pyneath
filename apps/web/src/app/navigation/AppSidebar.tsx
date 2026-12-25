import { Building2, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { VeroIcon, VeruneLogo } from '../../shared/components/brand/BrandMark';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../shared/components/ui';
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
  onPrefetch?: (hash: string) => void;
  mobile?: boolean;
};

export function AppSidebar({ session, items, route, compact, toggle, navigate, onPrefetch, mobile }: Props) {
  const roleLabel = {
    admin: 'Quản trị viên',
    accountant: 'Kế toán',
    vendor: 'Nhà cung cấp',
  }[session.role];

  const ToggleIcon = mobile ? X : compact ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = mobile
    ? 'Đóng menu'
    : compact
      ? 'Mở rộng thanh điều hướng'
      : 'Thu gọn thanh điều hướng';

  const renderLink = (item: NavItem) => {
    const Icon = item.icon;
    const active = isNavItemActive(item, route);
    const button = (
      <button
        type="button"
        data-testid={`nav-tab-${item.key}`}
        aria-label={item.label}
        aria-current={active ? 'page' : undefined}
        onClick={() => navigate(item.hash)}
        onMouseEnter={() => onPrefetch?.(item.hash)}
        onFocus={() => onPrefetch?.(item.hash)}
        className={cn(
          'relative flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors duration-150',
          active
            ? 'bg-sidebar-active text-sidebar-active-foreground font-semibold shadow-xs'
            : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-foreground',
          compact && 'justify-center px-0',
        )}
      >
        <Icon size={16} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />
        {!compact && <span className="truncate">{item.label}</span>}
      </button>
    );

    return compact ? (
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="right">{item.label}</TooltipContent>
      </Tooltip>
    ) : (
      button
    );
  };

  return (
    <div className="flex h-full flex-col text-sidebar-foreground">
      <div
        className={cn(
          'flex shrink-0 items-center justify-between px-3',
          compact ? 'flex-col gap-2 py-3' : 'h-13',
        )}
      >
        <button
          type="button"
          className="flex cursor-pointer items-center rounded-md text-sidebar-foreground transition-opacity hover:opacity-85"
          aria-label="Verune, về trang làm việc chính"
          onClick={() => navigate(getDefaultHashForRole(session.role))}
          onMouseEnter={() => onPrefetch?.(getDefaultHashForRole(session.role))}
        >
          {compact ? (
            <VeroIcon className="size-7 rounded-lg ring-1 ring-white/15" />
          ) : (
            <VeruneLogo
              iconClassName="size-6 rounded-md ring-1 ring-white/15"
              wordmarkClassName="h-3.5 w-auto text-sidebar-foreground"
            />
          )}
        </button>
        <button
          type="button"
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={toggle}
          aria-expanded={mobile ? undefined : !compact}
          className="grid size-8 cursor-pointer place-items-center rounded-md text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-foreground"
        >
          <ToggleIcon size={16} aria-hidden="true" />
        </button>
      </div>

      {!compact && (
        <div className="mx-3 mt-1 mb-2 flex items-center gap-2.5 rounded-lg border border-sidebar-border bg-sidebar-hover/70 px-2.5 py-2">
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-sidebar-active/90 text-brass">
            <Building2 aria-hidden="true" size={14} strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <p className="m-0 truncate text-xs font-semibold text-sidebar-foreground">
              {session.organizationName}
            </p>
            <p className="m-0 truncate text-[11px] text-sidebar-muted">{roleLabel}</p>
          </div>
        </div>
      )}

      <nav aria-label="Điều hướng chính" className={cn('flex flex-1 flex-col gap-0.5 px-2.5 py-1.5', compact && 'px-2')}>
        {items.map((item, i) => (
          <div
            key={item.key}
            className={cn(!item.group && 'mt-auto border-t border-sidebar-border pt-2.5')}
          >
            {item.group && item.group !== items[i - 1]?.group && (
              compact ? (
                i > 0 && <div className="mx-1.5 my-2 border-t border-sidebar-border" />
              ) : (
                <p className="mt-3 mb-1 px-2.5 text-[11px] font-medium tracking-wide text-sidebar-muted/85">
                  {item.group}
                </p>
              )
            )}
            {renderLink(item)}
          </div>
        ))}
      </nav>
    </div>
  );
}
