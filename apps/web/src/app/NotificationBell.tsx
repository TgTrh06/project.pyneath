import { useCallback, useEffect, useRef, useState } from 'react';
import type { NotificationRecord } from '@verune/contracts';
import { Bell, CheckCheck, Sparkles } from 'lucide-react';
import { expensesApi } from '../shared/api/expenses';
import { invalidateViewCache } from '../shared/api/viewCache';
import {
  IMPORTANT_TOAST_DURATION_MS,
  pushImportantToast,
} from '../shared/components/toast/toastStore';
import { Popover, PopoverContent, PopoverTrigger } from '../shared/components/ui';
import { cn } from '../shared/lib/cn';
import { useI18n } from '../shared/i18n';
import { formatDateTimeVi } from '../shared/lib/format';
import {
  emitNotificationArrived,
  emitNotificationsRead,
  onNotificationsRead,
} from '../shared/lib/notificationBus';

export function isImportantNotification(item: NotificationRecord): boolean {
  if (item.metadata?.priority === 'important' || item.metadata?.important === true) {
    return true;
  }
  return (
    item.type === 'INVOICE_UPLOADED' ||
    item.type === 'EXPENSE_ASSIGNED' ||
    item.type === 'EXTRACTION_COMPLETED' ||
    item.type === 'EXTRACTION_FAILED' ||
    item.type === 'EXPENSE_PROPOSED' ||
    item.type === 'EXPENSE_DECIDED' ||
    item.type === 'REUPLOAD_REQUESTED' ||
    item.type === 'EXPENSE_REOPENED' ||
    item.type === 'PASSWORD_RESET_REQUESTED'
  );
}

export function NotificationBell({
  onNavigate,
  onImportantCountChange,
  onUnreadChange,
  onActivity,
}: {
  onNavigate: (hash: string) => void;
  onImportantCountChange?: (count: number) => void;
  onUnreadChange?: (count: number) => void;
  onActivity?: () => void;
}) {
  const { locale, bi } = useI18n();
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [popKey, setPopKey] = useState(0);
  const handleOpenItemRef = useRef<(item: NotificationRecord) => Promise<void>>(async () => undefined);
  const onImportantCountChangeRef = useRef(onImportantCountChange);
  const onUnreadChangeRef = useRef(onUnreadChange);
  const onActivityRef = useRef(onActivity);

  useEffect(() => {
    onImportantCountChangeRef.current = onImportantCountChange;
    onUnreadChangeRef.current = onUnreadChange;
    onActivityRef.current = onActivity;
  });

  const load = useCallback(async () => {
    try {
      const res = await expensesApi.listNotifications(25);
      if (Array.isArray(res?.notifications)) setItems(res.notifications);
      if (typeof res?.unreadCount === 'number') setUnread(res.unreadCount);
    } catch {
      // Quietly ignore when backend is unavailable (e.g., isolated unit tests).
    }
  }, []);

  const handleOpenItem = useCallback(
    async (item: NotificationRecord) => {
      if (!item.readAt) {
        try {
          await expensesApi.markNotificationRead(item.id);
          setItems(prev => prev.map(n => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)));
          setUnread(prev => Math.max(0, prev - 1));
          emitNotificationsRead({ id: item.id });
        } catch {
          // Ignore transient read-mark failure and still navigate.
        }
      }
      setOpen(false);
      if (item.linkPath) {
        onNavigate(item.linkPath.replace(/^#/, ''));
      }
    },
    [onNavigate],
  );

  useEffect(() => {
    handleOpenItemRef.current = handleOpenItem;
  }, [handleOpenItem]);

  useEffect(() => {
    const unreadImportant = items.filter(item => !item.readAt && isImportantNotification(item)).length;
    onImportantCountChangeRef.current?.(unreadImportant);
  }, [items]);

  useEffect(() => {
    onUnreadChangeRef.current?.(unread);
  }, [unread]);

  useEffect(() => {
    void load();
    let source: EventSource | null = null;
    try {
      source = new EventSource(expensesApi.notificationsStreamUrl(), { withCredentials: true });
      source.addEventListener('notification', event => {
        try {
          const payload = JSON.parse((event as MessageEvent).data) as NotificationRecord;
          setItems(prev => [payload, ...prev.filter(i => i.id !== payload.id)].slice(0, 25));
          setUnread(prev => prev + 1);
          setPopKey(k => k + 1);

          // Invalidate cached lists/dashboard and broadcast to active views (e.g. ExpenseDetailPage, Inbox).
          invalidateViewCache();
          emitNotificationArrived(payload);
          onActivityRef.current?.();

          if (isImportantNotification(payload)) {
            const fraudCount =
              typeof payload.metadata?.fraudCount === 'number' ? payload.metadata.fraudCount : 0;
            const customBadge =
              typeof payload.metadata?.badgeLabel === 'string' && payload.metadata.badgeLabel.trim()
                ? payload.metadata.badgeLabel.trim()
                : undefined;
            const customAction =
              typeof payload.metadata?.actionLabel === 'string' && payload.metadata.actionLabel.trim()
                ? payload.metadata.actionLabel.trim()
                : undefined;
            pushImportantToast({
              id: `notif-${payload.id}`,
              title: payload.title,
              body: payload.body,
              badgeLabel:
                customBadge ??
                (fraudCount > 0
                  ? 'Quan trọng · Fraud Shield'
                  : payload.type === 'PASSWORD_RESET_REQUESTED'
                    ? 'Quan trọng · Bảo mật'
                    : 'Quan trọng'),
              actionLabel: customAction ?? (payload.type === 'PASSWORD_RESET_REQUESTED' ? 'Mở Nhân sự' : 'Xem ngay'),
              durationMs: IMPORTANT_TOAST_DURATION_MS,
              onAction: () => {
                void handleOpenItemRef.current(payload);
              },
            });
          }
        } catch {
          // Ignore malformed SSE event.
        }
      });
    } catch {
      // Fallback gracefully if EventSource is unavailable in test DOM.
    }
    return () => {
      source?.close();
    };
  }, [load]);

  useEffect(() => {
    return onNotificationsRead(({ id, all }) => {
      const nowIso = new Date().toISOString();
      if (all) {
        setItems(prev => prev.map(n => ({ ...n, readAt: n.readAt ?? nowIso })));
        setUnread(0);
      } else if (id) {
        setItems(prev => {
          let decremented = false;
          const next = prev.map(n => {
            if (n.id === id && !n.readAt) {
              decremented = true;
              return { ...n, readAt: nowIso };
            }
            return n;
          });
          if (decremented) setUnread(u => Math.max(0, u - 1));
          return next;
        });
      }
    });
  }, []);

  const handleReadAll = async () => {
    try {
      await expensesApi.markAllNotificationsRead();
      setItems(prev => prev.map(n => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
      setUnread(0);
      emitNotificationsRead({ all: true });
    } catch {
      // Ignore
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={
            unread > 0
              ? bi(`Thông báo (${unread} chưa đọc)`, `Notifications (${unread} unread)`)
              : bi('Thông báo', 'Notifications')
          }
          data-testid="notification-bell"
          className="relative grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.96]"
        >
          <span key={popKey} className={cn('inline-flex', popKey > 0 && 'bell-pop')}>
            <Bell size={16} />
          </span>
          {unread > 0 && (
            <span
              data-testid="notification-unread-badge"
              className="pointer-events-none absolute -top-1.5 -right-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#d92d42] px-1 font-mono text-[10px] leading-none font-bold text-white shadow-xs ring-2 ring-background"
            >
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <span className="text-[13.5px] font-semibold text-foreground">
            {bi(`Thông báo (${unread} chưa đọc)`, `Notifications (${unread} unread)`)}
          </span>
          {unread > 0 && (
            <button
              type="button"
              onClick={() => void handleReadAll()}
              className="flex cursor-pointer items-center gap-1 text-[12.5px] font-medium text-emerald hover:underline"
            >
              <CheckCheck size={14} /> {bi('Đọc tất cả', 'Mark all read')}
            </button>
          )}
        </div>
        <div className="max-h-96 divide-y divide-border overflow-y-auto">
          {items.length === 0 ? (
            <p className="m-0 px-4 py-8 text-center text-[13.5px] text-muted-foreground">
              {bi('Chưa có thông báo mới.', 'No new notifications.')}
            </p>
          ) : (
            items.map(item => {
              const important = isImportantNotification(item);
              const fraudCount =
                typeof item.metadata?.fraudCount === 'number' ? item.metadata.fraudCount : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleOpenItem(item)}
                  className={cn(
                    'block w-full cursor-pointer px-4 py-3 text-left text-[13px] transition-colors hover:bg-muted/60',
                    item.readAt ? 'opacity-70' : important ? 'bg-amber-soft/35' : 'bg-muted/30',
                  )}
                >
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      {!item.readAt && (
                        <span className="size-1.5 shrink-0 rounded-full bg-amber" aria-hidden="true" />
                      )}
                      {important && (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold',
                            fraudCount > 0 || item.type === 'EXTRACTION_FAILED'
                              ? 'border-rose/30 bg-rose-soft text-rose'
                              : 'border-amber/30 bg-amber-soft text-amber',
                          )}
                        >
                          <Sparkles className="size-2.5" aria-hidden="true" />
                          <span>
                            {fraudCount > 0
                              ? bi('Quan trọng · Fraud', 'Important · Fraud')
                              : item.type === 'PASSWORD_RESET_REQUESTED'
                                ? bi('Quan trọng · Bảo mật', 'Important · Security')
                                : bi('Quan trọng', 'Important')}
                          </span>
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      {formatDateTimeVi(item.createdAt, locale)}
                    </span>
                  </div>
                  <div className="text-[13.5px] font-semibold text-foreground">{item.title}</div>
                  <div className="mt-0.5 line-clamp-2 text-[12.5px] text-muted-foreground">{item.body}</div>
                </button>
              );
            })
          )}
        </div>
        <div className="border-t border-border px-3 py-2 text-center">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onNavigate('notifications');
            }}
            className="w-full cursor-pointer rounded-md py-1.5 text-[12.5px] font-semibold text-emerald transition-colors hover:bg-muted"
          >
            {bi('Mở hộp thư thông báo đầy đủ', 'Open full notification inbox')}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
