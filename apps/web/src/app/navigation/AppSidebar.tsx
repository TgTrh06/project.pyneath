import { Building2, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { AuthSession } from '../../shared/auth/auth';
import { VeroIcon, VeruneLogo } from '../../shared/components/brand/BrandMark';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../shared/components/ui';
import { useI18n } from '../../shared/i18n';
import { cn } from '../../shared/lib/cn';
import { getRoleLabel } from '../../shared/lib/format';
import type { AppRoute } from '../../shared/types/domain';
import {
  getDefaultHashForRole,
  getNavItemGroup,
  getNavItemLabel,
  isNavItemActive,
  type NavItem,
  type SidebarBadgeKey,
} from '../router';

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
  const { locale, bi } = useI18n();
  const layoutId = mobile ? 'sidebar-active-pill-mobile' : 'sidebar-active-pill-desktop';

  const roleLabel = getRoleLabel(session.role, locale);
  const ToggleIcon = mobile ? X : compact ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = mobile
    ? bi('Đóng menu', 'Close menu')
    : compact
      ? bi('Mở rộng thanh điều hướng', 'Expand sidebar')
      : bi('Thu gọn thanh điều hướng', 'Collapse sidebar');

  const renderLink = (item: NavItem) => {
    const Icon = item.icon;
    const active = isNavItemActive(item, route);
    const label = getNavItemLabel(item, locale);
    const badgeCount = item.badgeKey ? badges?.[item.badgeKey] ?? 0 : 0;
    const isDangerBadge = item.badgeKey === 'fraudAlerts';

    const button = (
      <button
        type="button"
        data-testid={`nav-tab-${item.key}`}
        aria-label={badgeCount > 0 ? `${label} (${badgeCount})` : label}
        aria-current={active ? 'page' : undefined}
        onClick={() => navigate(item.hash)}
        onMouseEnter={() => onPrefetch?.(item.hash)}
        onFocus={() => onPrefetch?.(item.hash)}
        className={cn(
          'relative flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13.5px] font-medium transition-colors duration-150',
          active
            ? 'font-semibold text-sidebar-active-foreground'
            : 'text-sidebar-muted hover:bg-sidebar-hover/80 hover:text-sidebar-foreground',
          compact && 'justify-center px-0',
        )}
      >
        {active && (
          <motion.span
            layoutId={prefersReducedMotion ? undefined : layoutId}
            transition={NAV_PILL_SPRING}
            aria-hidden="true"
            data-sidebar-active-pill="true"
            className="absolute inset-0 overflow-hidden rounded-lg bg-sidebar-active shadow-xs ring-1 ring-[#2ec4d6]/25"
          >
            {/* Left vertical Aqua Teal accent bar mirroring the Folder-Tab top accent rim */}
            <span
              data-sidebar-accent-bar="true"
              className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-[#2ec4d6]"
            />
          </motion.span>
        )}
        <Icon
          size={17}
          strokeWidth={1.85}
          className={cn('relative z-10 shrink-0 transition-colors duration-150', active && 'text-[#7ce4ee]')}
          aria-hidden="true"
        />
        {!compact && <span className="relative z-10 min-w-0 flex-1 truncate">{label}</span>}
        {!compact && badgeCount > 0 && (
          <span
            data-testid={`nav-badge-${item.key}`}
            className={cn(
              'relative z-10 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none tabular-nums',
              isDangerBadge
                ? 'bg-[#c93b47] text-white'
                : active
                  ? 'bg-[#2ec4d6] text-[#052026]'
                  : 'bg-white/14 text-[#e7f4f6]',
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
              isDangerBadge ? 'bg-[#ff8d96]' : 'bg-[#2ec4d6]',
            )}
          />
        )}
      </button>
    );

    return compact ? (
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="right">
          {badgeCount > 0 ? `${label} (${badgeCount})` : label}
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
          aria-label={bi('Verune, về trang làm việc chính', 'Verune, go to main workspace')}
          onClick={() => navigate(getDefaultHashForRole(session.role))}
          onMouseEnter={() => onPrefetch?.(getDefaultHashForRole(session.role))}
        >
          {compact ? (
            <VeroIcon className="size-7 rounded-lg ring-1 ring-white/15" />
          ) : (
            <VeruneLogo
              iconClassName="size-6 rounded-md ring-1 ring-white/15"
              wordmarkClassName="h-[17px] w-auto text-sidebar-foreground"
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

      <nav
        aria-label={bi('Điều hướng chính', 'Primary navigation')}
        className={cn('flex flex-1 flex-col gap-0.5 px-2.5 py-1.5', compact && 'px-2')}
      >
        {items.map((item, i) => {
          const groupLabel = getNavItemGroup(item, locale);
          const prevGroupLabel = items[i - 1] ? getNavItemGroup(items[i - 1], locale) : undefined;
          return (
            <div
              key={item.key}
              className={cn(i === firstBottomIdx && 'mt-auto border-t border-sidebar-border pt-2.5')}
            >
              {groupLabel && groupLabel !== prevGroupLabel && (
                compact ? (
                  i > 0 && <div className="mx-1.5 my-2 border-t border-sidebar-border" />
                ) : (
                  <div
                    data-sidebar-group-heading="true"
                    className={cn('mb-1.5 flex items-center gap-2 px-3', i > 0 ? 'mt-4' : 'mt-2')}
                  >
                    <span className="shrink-0 text-[11px] font-bold tracking-[0.08em] text-[#6fd6e2] uppercase">
                      {groupLabel}
                    </span>
                    <span
                      aria-hidden="true"
                      className="h-px flex-1 bg-gradient-to-r from-[#2ec4d6]/40 to-transparent"
                    />
                  </div>
                )
              )}
              {renderLink(item)}
            </div>
          );
        })}
      </nav>
    </div>
  );
}
