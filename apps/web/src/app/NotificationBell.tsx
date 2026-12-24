import { useCallback, useEffect, useState } from 'react';
import type { NotificationRecord } from '@verune/contracts';
import { Bell, CheckCheck } from 'lucide-react';
import { expensesApi } from '../shared/api/expenses';
import { Popover, PopoverContent, PopoverTrigger } from '../shared/components/ui';

export function NotificationBell({ onNavigate }: { onNavigate: (hash: string) => void }) {
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await expensesApi.listNotifications(20);
      if (Array.isArray(res?.notifications)) setItems(res.notifications);
      if (typeof res?.unreadCount === 'number') setUnread(res.unreadCount);
    } catch {
      // Quietly ignore when backend is unavailable (e.g., isolated unit tests).
    }
  }, []);

  useEffect(() => {
    void load();
    let source: EventSource | null = null;
    try {
      source = new EventSource(expensesApi.notificationsStreamUrl(), { withCredentials: true });
      source.addEventListener('notification', event => {
        try {
          const payload = JSON.parse((event as MessageEvent).data) as NotificationRecord;
          setItems(prev => [payload, ...prev.filter(i => i.id !== payload.id)].slice(0, 20));
          setUnread(prev => prev + 1);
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

  const handleOpenItem = async (item: NotificationRecord) => {
    if (!item.readAt) {
      try {
        await expensesApi.markNotificationRead(item.id);
        setItems(prev => prev.map(n => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)));
        setUnread(prev => Math.max(0, prev - 1));
      } catch {
        // Ignore
      }
    }
    setOpen(false);
    if (item.linkPath) onNavigate(item.linkPath);
  };

  const handleReadAll = async () => {
    try {
      await expensesApi.markAllNotificationsRead();
      setItems(prev => prev.map(n => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
      setUnread(0);
    } catch {
      // Ignore
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Thông báo"
          data-testid="notification-bell"
          className="relative grid size-10 cursor-pointer place-items-center rounded-lg text-foreground hover:bg-muted"
        >
          <Bell size={18} />
          {unread > 0 && (
            <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <span className="text-xs font-semibold">Thông báo ({unread} chưa đọc)</span>
          {unread > 0 && (
            <button
              type="button"
              onClick={() => void handleReadAll()}
              className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              <CheckCheck size={13} /> Đọc tất cả
            </button>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto divide-y divide-border">
          {items.length === 0 ? (
            <p className="m-0 px-3 py-6 text-center text-xs text-muted-foreground">Chưa có thông báo mới.</p>
          ) : (
            items.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => void handleOpenItem(item)}
                className={`block w-full cursor-pointer px-3 py-2.5 text-left text-xs transition-colors hover:bg-muted/60 ${
                  item.readAt ? 'opacity-70' : 'bg-primary/5'
                }`}
              >
                <div className="font-semibold text-foreground">{item.title}</div>
                <div className="mt-0.5 line-clamp-2 text-muted-foreground">{item.body}</div>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
