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

  const role = session ? { admin: 'Quản trị viên', accountant: 'Kế toán', vendor: 'Nhà cung cấp' }[session.role] : '';
  const roleSubtitle = session ? `${role} · ${session.email}` : 'Tài khoản Pyneath';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Tài khoản và giao diện"
          aria-label={`Tài khoản của ${displayName}`}
          data-testid="user-menu-trigger"
          className="inline-flex h-11 max-w-[190px] sm:max-w-[230px] items-center gap-2 rounded-lg px-1 sm:px-2.5 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
        >
          <span
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/12 text-[11px] font-bold text-primary before:content-[attr(data-initial)]"
            data-initial={initial}
            aria-hidden="true"
          />
          <span className="hidden truncate text-[13px] font-medium text-foreground sm:block">{displayName}</span>
          <ChevronDown className="hidden h-3.5 w-3.5 shrink-0 sm:block text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={8}
        className="w-[304px] max-h-[80dvh] overflow-y-auto p-4 grid gap-3"
        aria-label="Menu tài khoản và giao diện"
      >
        <div className="border-b border-border pb-2.5">
          <p className="m-0 truncate text-xs font-semibold text-foreground">{displayName}</p>
          <p className="m-0 [overflow-wrap:anywhere] text-xs text-muted-foreground">{roleSubtitle}</p>
          {session?.organizationName && (
            <p className="m-0 mt-1 [overflow-wrap:anywhere] text-xs font-medium text-primary">
              {session.organizationName}
            </p>
          )}
        </div>

        <ThemeSettingsSection compact />

        <div className="grid gap-0.5 border-t border-border pt-2">
          <a href="#home" className="flex h-11 items-center gap-2 rounded-lg px-2 text-[13px] font-medium hover:bg-muted">
            Trang chủ Pyneath
          </a>
          <button
            type="button"
            aria-current={activeView === 'settings' ? 'page' : undefined}
            onClick={() => {
              setOpen(false);
              onNavigate('settings');
            }}
            className={cn(
              'flex h-11 w-full items-center gap-2 rounded-md px-2 text-[13px] font-medium transition-colors cursor-pointer',
              activeView === 'settings' ? 'bg-muted text-foreground' : 'text-foreground hover:bg-muted',
            )}
          >
            <StaticIcon name="settings" size={14} className="text-muted-foreground" />
            <span>Cài đặt cá nhân</span>
          </button>
          <button
            type="button"
            data-testid="logout-btn"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className="flex h-11 w-full items-center gap-2 rounded-md px-2 text-[13px] font-medium text-destructive transition-colors hover:bg-destructive/10 cursor-pointer"
          >
            <StaticIcon name="logout" size={14} />
            <span>Đăng xuất</span>
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
