import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { getAccountDisplayName, type AuthSession } from '../shared/auth/auth';
import { StaticIcon } from '../shared/components/icons/StaticIcons';
import { Popover, PopoverContent, PopoverTrigger } from '../shared/components/ui';
import { cn } from '../shared/lib/cn';
import { ThemeSettingsSection } from '../shared/theme/ThemeSelect';
import type { View } from '../shared/types/domain';

export function UserMenuPopover({
  session,
  activeView,
  onNavigate,
  onLogout,
}: {
  session: AuthSession | null;
  activeView: View;
  onNavigate: (view: View) => void;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const displayName = getAccountDisplayName(session);
  const initial = displayName.trim().charAt(0).toUpperCase() || 'P';

  const roleBadge =
    session?.role === 'admin'
      ? 'Checker'
      : session?.role === 'accountant'
        ? 'Maker'
        : 'Vendor';

  const roleSubtitle =
    session?.role === 'admin'
      ? `Quản trị viên (Checker) · ${session.email}`
      : session?.role === 'accountant'
        ? `Kế toán viên (Maker) · ${session.email}`
        : session
          ? `Nhà cung cấp · ${session.email}`
          : 'Tài khoản Pyneath';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Tài khoản và giao diện"
          data-testid="user-menu-trigger"
          className="inline-flex h-9 max-w-[190px] sm:max-w-[230px] items-center gap-2 rounded-md border border-border bg-card px-2.5 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
        >
          <span
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/12 text-[11px] font-bold text-primary"
            aria-hidden="true"
          >
            {initial}
          </span>
          <span className="truncate text-xs font-semibold text-foreground">{displayName}</span>
          {session && (
            <span className="hidden rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground sm:inline">
              {roleBadge}
            </span>
          )}
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={8}
        className="w-[272px] p-3 grid gap-3"
        aria-label="Menu tài khoản và giao diện"
      >
        <div className="border-b border-border pb-2.5">
          <p className="m-0 truncate text-xs font-semibold text-foreground">{displayName}</p>
          <p className="m-0 truncate text-[11px] text-muted-foreground">{roleSubtitle}</p>
          {session?.organizationName && (
            <p className="m-0 mt-1 truncate text-[11px] font-medium text-primary">
              {session.organizationName}
            </p>
          )}
        </div>

        <ThemeSettingsSection compact />

        <div className="grid gap-0.5 border-t border-border pt-2">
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
            <span>Cài đặt tài khoản &amp; OCR</span>
          </button>
          <button
            type="button"
            data-testid="logout-btn"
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
