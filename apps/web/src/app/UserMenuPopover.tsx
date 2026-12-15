import { useState } from 'react';
import { ChevronUp } from 'lucide-react';
import type { AuthSession } from '../shared/auth/auth';
import { StaticIcon } from '../shared/components/icons/StaticIcons';
import { Popover, PopoverContent, PopoverTrigger, Tooltip, TooltipContent, TooltipTrigger } from '../shared/components/ui';
import { cn } from '../shared/lib/cn';
import { PaletteSettingsSection } from '../shared/theme/ThemeSelect';
import type { View } from '../shared/types/domain';

export function UserMenuPopover({
  session,
  collapsed,
  activeView,
  onNavigate,
  onOpenShortcuts,
  onLogout,
}: {
  session: AuthSession | null;
  collapsed: boolean;
  activeView: View;
  onNavigate: (view: View) => void;
  onOpenShortcuts: () => void;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const email = session?.email ?? 'tài khoản cá nhân';
  const initial = email.trim().charAt(0).toUpperCase() || 'P';

  const trigger = collapsed ? (
    <PopoverTrigger asChild>
      <button
        type="button"
        aria-label="Tài khoản và giao diện"
        className="inline-flex h-9 w-9 items-center justify-center rounded-md text-xs font-semibold text-foreground transition-colors hover:bg-[var(--sidebar-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 cursor-pointer"
      >
        <span
          className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-[11px] font-semibold text-primary"
          aria-hidden="true"
        >
          {initial}
        </span>
      </button>
    </PopoverTrigger>
  ) : (
    <PopoverTrigger asChild>
      <button
        type="button"
        title="Tài khoản và giao diện"
        className="flex h-10 w-full items-center justify-between gap-2 rounded-md px-2 text-left transition-colors hover:bg-[var(--sidebar-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 cursor-pointer"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[11px] font-semibold text-primary"
            aria-hidden="true"
          >
            {initial}
          </span>
          <span className="truncate text-[13px] font-medium text-foreground">{email}</span>
        </span>
        <ChevronUp className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </PopoverTrigger>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent side="right">Tài khoản &amp; giao diện</TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}

      <PopoverContent
        side={collapsed ? 'right' : 'top'}
        align={collapsed ? 'end' : 'start'}
        sideOffset={8}
        className="w-[264px] p-3 grid gap-3"
        aria-label="Menu tài khoản và giao diện"
      >
        <div className="border-b border-border pb-2">
          <p className="truncate text-xs font-semibold text-foreground">{email}</p>
          <p className="text-[11px] text-muted-foreground">Không gian cá nhân</p>
        </div>

        <PaletteSettingsSection compact />

        <div className="grid gap-0.5 border-t border-border pt-2">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenShortcuts();
            }}
            className="flex h-8 w-full items-center justify-between rounded-md px-2 text-[13px] font-medium text-foreground transition-colors hover:bg-muted cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <StaticIcon name="keyboard" size={14} className="text-muted-foreground" />
              <span>Phím tắt bàn phím</span>
            </span>
            <kbd aria-hidden="true" className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              ?
            </kbd>
          </button>

          <button
            type="button"
            aria-current={activeView === 'settings' ? 'page' : undefined}
            onClick={() => {
              setOpen(false);
              onNavigate('settings');
            }}
            className={cn(
              'flex h-8 w-full items-center gap-2 rounded-md px-2 text-[13px] font-medium transition-colors cursor-pointer',
              activeView === 'settings' ? 'bg-muted text-foreground' : 'text-foreground hover:bg-muted',
            )}
          >
            <StaticIcon name="settings" size={14} className="text-muted-foreground" />
            <span>Cài đặt</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-[13px] font-medium text-destructive transition-colors hover:bg-destructive/10 cursor-pointer"
          >
            <StaticIcon name="logout" size={14} />
            <span>Đăng xuất</span>
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
