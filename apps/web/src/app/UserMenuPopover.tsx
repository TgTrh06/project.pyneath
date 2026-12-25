import { useState } from 'react';
import { Building2, ChevronDown, KeyRound, LogOut } from 'lucide-react';
import { getAccountDisplayName, type AuthSession } from '../shared/auth/auth';
import { Badge, CopyButton, Popover, PopoverContent, PopoverTrigger } from '../shared/components/ui';
import { LanguageControl, useI18n } from '../shared/i18n';
import { getRoleLabel } from '../shared/lib/format';

export function UserMenuPopover({
  session,
  onNavigate,
  onLogout,
}: {
  session: AuthSession | null;
  onNavigate: (hash: string) => void;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const { locale, bi } = useI18n();
  const displayName = getAccountDisplayName(session);
  const initial = displayName.trim().charAt(0).toUpperCase() || 'V';
  const roleLabel = session ? getRoleLabel(session.role, locale) : '';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={bi('Tài khoản', 'Account')}
          aria-label={bi(`Tài khoản của ${displayName}`, `${displayName}'s account`)}
          data-testid="user-menu-trigger"
          className="inline-flex h-9 max-w-[216px] cursor-pointer items-center gap-2 rounded-lg border border-border/95 bg-secondary/85 pr-2.5 pl-1.5 text-left shadow-2xs transition-[background-color,border-color] duration-150 hover:border-foreground/25 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-[#2c423b] dark:bg-[#192823] dark:hover:border-[#3e5d52] dark:hover:bg-[#20332d]"
        >
          <span
            className="inline-flex size-6.5 shrink-0 items-center justify-center rounded-full bg-[#102f28] text-[11px] font-semibold text-[#f8f7f2] ring-1 ring-[#89ddb4]/30 dark:bg-[#174035] dark:text-[#eef7f2]"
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
        className="grid w-[300px] gap-3 p-3.5"
        aria-label={bi('Menu tài khoản', 'Account menu')}
      >
        {/* Crisp Profile Header Card */}
        <div className="rounded-xl border border-border/80 bg-muted/30 p-3">
          <div className="flex items-start gap-2.5">
            <span
              className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-[#102f28] text-[13px] font-semibold text-[#f8f7f2] ring-1 ring-[#89ddb4]/30 dark:bg-[#174035]"
              aria-hidden="true"
            >
              {initial}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <p className="m-0 truncate text-[13.5px] font-semibold text-foreground">{displayName}</p>
                {roleLabel && (
                  <Badge variant="secondary" className="px-2 py-0 text-[10.5px]">
                    {roleLabel}
                  </Badge>
                )}
              </div>
              {session?.email && (
                <div className="mt-1 flex items-center gap-1 font-mono text-[11.5px] text-muted-foreground">
                  <span className="truncate">{session.email}</span>
                  <CopyButton
                    value={session.email}
                    label={bi('Sao chép email', 'Copy email')}
                    compact
                  />
                </div>
              )}
            </div>
          </div>
          {session?.organizationName && (
            <div className="mt-2.5 flex items-center gap-1.5 border-t border-border/70 pt-2 text-[12px] font-medium text-foreground">
              <Building2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">{session.organizationName}</span>
            </div>
          )}
        </div>

        {/* Instant Bilingual Switcher (no duplicated Theme control — ThemeToggle is on Topbar) */}
        <LanguageControl variant="compact" persistServer />

        {/* Clean Action Links */}
        <div className="grid gap-1 border-t border-border pt-2.5">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onNavigate('settings/account');
            }}
            className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
          >
            <KeyRound size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>{bi('Hồ sơ & Bảo mật', 'Profile & Security')}</span>
          </button>
          <button
            type="button"
            data-testid="logout-btn"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium text-destructive transition-colors hover:bg-destructive/10"
          >
            <LogOut size={15} className="shrink-0" aria-hidden="true" />
            <span>{bi('Đăng xuất', 'Sign out')}</span>
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
