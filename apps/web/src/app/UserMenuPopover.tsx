import { useState } from 'react';
import { ChevronDown, LogOut, Settings } from 'lucide-react';
import { getAccountDisplayName, type AuthSession } from '../shared/auth/auth';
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
  const initial = displayName.trim().charAt(0).toUpperCase() || 'V';
  const role = session
    ? { admin: 'Quản trị viên', accountant: 'Kế toán', vendor: 'Nhà cung cấp' }[session.role]
    : '';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Tài khoản"
          aria-label={`Tài khoản của ${displayName}`}
          data-testid="user-menu-trigger"
          className="inline-flex h-9 max-w-[200px] cursor-pointer items-center gap-2 rounded-lg px-1.5 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-secondary text-[11px] font-semibold text-foreground"
            aria-hidden="true"
          >
            {initial}
          </span>
          <span className="hidden truncate text-[13px] font-medium text-foreground sm:block">
            {displayName}
          </span>
          <ChevronDown className="hidden size-3.5 shrink-0 text-muted-foreground sm:block" aria-hidden="true" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={8}
        className="grid w-[280px] gap-3 p-3.5"
        aria-label="Menu tài khoản"
      >
        <div className="border-b border-border pb-2.5">
          <p className="m-0 truncate text-xs font-semibold text-foreground">{displayName}</p>
          <p className="m-0 mt-0.5 truncate text-[11px] text-muted-foreground">
            {role} · {session?.email}
          </p>
          {session?.organizationName && (
            <p className="m-0 mt-1 truncate text-[11px] font-medium text-foreground">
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
              'flex h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-xs font-medium transition-colors',
              activeView === 'settings' ? 'bg-muted text-foreground' : 'text-foreground hover:bg-muted',
            )}
          >
            <Settings size={14} className="text-muted-foreground" />
            <span>Cài đặt tài khoản</span>
          </button>
          <button
            type="button"
            data-testid="logout-btn"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10"
          >
            <LogOut size={14} />
            <span>Đăng xuất</span>
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
