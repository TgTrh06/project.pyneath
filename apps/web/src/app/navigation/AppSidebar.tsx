import { Building2, PanelLeftClose, PanelLeftOpen, ShieldCheck, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { AuthSession } from '../../shared/auth/auth';
import { VeroIcon, VeruneLogo } from '../../shared/components/brand/BrandMark';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import type { AppRoute } from '../../shared/types/domain';
import { getDefaultHashForRole, isNavItemActive, type NavItem, type SidebarBadgeKey } from '../router';

export type SidebarBadges = Partial<Record<SidebarBadgeKey, number>>;

const NAV_PILL_SPRING = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 34,
  mass: 0.65,
};

type Props = {
  session: AuthSession;
  items: NavItem[];
  route: AppRoute;
  compact: boolean;
  badges?: SidebarBadges;
  toggle: () => void;
  navigate: (hash: string) => void;
  onPrefetch?: (hash: string) => void;
  mobile?: boolean;
};

export function AppSidebar({
  session,
  items,
  route,
  compact,
  badges,
  toggle,
  navigate,
  onPrefetch,
  mobile,
}: Props) {
  const prefersReducedMotion = useReducedMotion();
  const layoutId = mobile ? 'sidebar-active-pill-mobile' : 'sidebar-active-pill-desktop';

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
    const badgeCount = item.badgeKey ? badges?.[item.badgeKey] ?? 0 : 0;
    const isDangerBadge = item.badgeKey === 'fraudAlerts';

    const button = (
      <button
        type="button"
        data-testid={`nav-tab-${item.key}`}
        aria-label={badgeCount > 0 ? `${item.label} (${badgeCount})` : item.label}
        aria-current={active ? 'page' : undefined}
        onClick={() => navigate(item.hash)}
        onMouseEnter={() => onPrefetch?.(item.hash)}
        onFocus={() => onPrefetch?.(item.hash)}
        className={cn(
          'relative flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13.5px] font-medium transition-colors duration-150',
          active
            ? 'text-sidebar-active-foreground font-semibold'
            : 'text-sidebar-muted hover:bg-sidebar-hover/80 hover:text-sidebar-foreground',
          compact && 'justify-center px-0',
        )}
      >
        {active && (
          <motion.span
            layoutId={prefersReducedMotion ? undefined : layoutId}
            transition={NAV_PILL_SPRING}
            aria-hidden="true"
            className="absolute inset-0 rounded-lg bg-sidebar-active shadow-xs ring-1 ring-white/10"
          />
        )}
        <Icon size={17} strokeWidth={1.85} className="relative z-10 shrink-0" aria-hidden="true" />
        {!compact && <span className="relative z-10 min-w-0 flex-1 truncate">{item.label}</span>}
        {!compact && badgeCount > 0 && (
          <span
            data-testid={`nav-badge-${item.key}`}
            className={cn(
              'relative z-10 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none tabular-nums',
              isDangerBadge
                ? 'bg-[#c93b47] text-white'
                : active
                  ? 'bg-[#89ddb4] text-[#0b211b]'
                  : 'bg-white/14 text-[#e9f4ee]',
            )}
          >
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
        {compact && badgeCount > 0 && (
          <span
            aria-hidden="true"
            className={cn(
              'absolute top-1.5 right-1.5 z-10 size-2 rounded-full',
              isDangerBadge ? 'bg-[#ff8d96]' : 'bg-[#89ddb4]',
            )}
          />
        )}
      </button>
    );

    return compact ? (
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="right">
          {badgeCount > 0 ? `${item.label} (${badgeCount})` : item.label}
        </TooltipContent>
      </Tooltip>
    ) : (
      button
    );
  };

  const firstBottomIdx = items.findIndex(item => !item.group);

  return (
    <div className="flex h-full flex-col text-sidebar-foreground">
      <div
        className={cn(
          'flex shrink-0 items-center justify-between px-3',
          compact ? 'flex-col gap-2 py-3' : 'h-14',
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
        <div className="mx-3 mt-1 mb-2 flex items-center gap-2.5 rounded-xl border border-sidebar-border bg-sidebar-hover/70 px-3 py-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sidebar-active/90 text-brass">
            <Building2 aria-hidden="true" size={15} strokeWidth={1.85} />
          </span>
          <div className="min-w-0">
            <p className="m-0 truncate text-[13px] font-semibold text-sidebar-foreground">
              {session.organizationName}
            </p>
            <p className="m-0 truncate text-[12px] text-sidebar-muted">{roleLabel}</p>
          </div>
        </div>
      )}

      <nav aria-label="Điều hướng chính" className={cn('flex flex-1 flex-col gap-0.5 px-2.5 py-1.5', compact && 'px-2')}>
        {items.map((item, i) => (
          <div
            key={item.key}
            className={cn(i === firstBottomIdx && 'mt-auto border-t border-sidebar-border pt-2.5')}
          >
            {item.group && item.group !== items[i - 1]?.group && (
              compact ? (
                i > 0 && <div className="mx-1.5 my-2 border-t border-sidebar-border" />
              ) : (
                <p className="mt-3 mb-1 px-3 text-[11.5px] font-semibold tracking-wide text-sidebar-muted/80 uppercase">
                  {item.group}
                </p>
              )
            )}
            {renderLink(item)}
          </div>
        ))}
      </nav>

      {!compact && (
        <div className="mx-3 mb-3 flex items-center gap-2 rounded-xl border border-sidebar-border/80 bg-sidebar-hover/45 px-3 py-2 text-[11.5px] text-sidebar-muted">
          <ShieldCheck className="size-4 shrink-0 text-[#89ddb4]" aria-hidden="true" />
          <span className="truncate">Fraud Shield &amp; NĐ123 sẵn sàng</span>
        </div>
      )}
    </div>
  );
}
