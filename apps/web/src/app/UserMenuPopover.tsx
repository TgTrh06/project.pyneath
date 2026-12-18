import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { getStoredPlayerName, isGuestSession, type AuthSession } from '../shared/auth/auth';
import { StaticIcon } from '../shared/components/icons/StaticIcons';
import { Popover, PopoverContent, PopoverTrigger } from '../shared/components/ui';
import { cn } from '../shared/lib/cn';
import { PaletteSettingsSection } from '../shared/theme/ThemeSelect';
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
  const displayName = getStoredPlayerName(session);
  const guest = isGuestSession(session);
  const initial = displayName.trim().charAt(0).toUpperCase() || 'P';

  const roleSubtitle = guest
    ? 'Phiên Chơi Nhanh (lưu qua trình duyệt)'
    : session?.role === 'instructor'
      ? `Huấn luyện viên · ${session.email}`
      : session?.role === 'admin'
        ? `Quản trị viên · ${session.email}`
        : session
          ? `Học viên · ${session.email}`
          : 'Học viên Pyneath';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Tài khoản và bảng màu"
          data-testid="user-menu-trigger"
          className="inline-flex h-9 max-w-[180px] sm:max-w-[210px] items-center gap-2 rounded-[2px] border border-border/80 bg-background/80 px-2.5 text-left transition-colors hover:border-primary/50 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 cursor-pointer"
        >
          <span
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] bg-primary/15 text-[11px] font-bold text-primary"
            aria-hidden="true"
          >
            {initial}
          </span>
          <span className="truncate text-xs font-semibold text-foreground">{displayName}</span>
          {(session?.role === 'instructor' || session?.role === 'admin') && (
            <span className="hidden rounded-[2px] bg-primary/12 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-primary sm:inline">
              HLV
            </span>
          )}
          {guest && (
            <span className="hidden rounded-[2px] bg-muted px-1 py-0.5 font-mono text-[9.5px] text-muted-foreground sm:inline">
              Khách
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
        <div className="border-b border-border pb-2">
          <p className="m-0 truncate text-xs font-semibold text-foreground">{displayName}</p>
          <p className="m-0 truncate text-[11px] text-muted-foreground">{roleSubtitle}</p>
        </div>

        <PaletteSettingsSection compact />

        <div className="grid gap-0.5 border-t border-border pt-2">
          <button
            type="button"
            aria-current={activeView === 'settings' ? 'page' : undefined}
            onClick={() => {
              setOpen(false);
              onNavigate('settings');
            }}
            className={cn(
              'flex h-8 w-full items-center gap-2 rounded-[2px] px-2 text-[13px] font-medium transition-colors cursor-pointer',
              activeView === 'settings' ? 'bg-muted text-foreground' : 'text-foreground hover:bg-muted',
            )}
          >
            <StaticIcon name="settings" size={14} className="text-muted-foreground" />
            <span>Cài đặt tài khoản</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className="flex h-8 w-full items-center gap-2 rounded-[2px] px-2 text-[13px] font-medium text-destructive transition-colors hover:bg-destructive/10 cursor-pointer"
          >
            <StaticIcon name="logout" size={14} />
            <span>{guest ? 'Thoát phiên khách' : 'Đăng xuất'}</span>
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
