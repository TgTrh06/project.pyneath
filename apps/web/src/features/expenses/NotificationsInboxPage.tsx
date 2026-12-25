import { useCallback, useEffect, useMemo, useState } from 'react';
import type { NotificationRecord } from '@verune/contracts';
import { ArrowRight, Bell, CheckCheck, RefreshCw, Search, Sparkles } from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi } from '../../shared/api/expenses';
import { readViewCache, writeViewCache } from '../../shared/api/viewCache';
import {
  ActionMorphPill,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  Input,
  SlidingTabs,
  SlowLoadingNotice,
  TableRowsSkeleton,
  useSlowLoading,
  type ActionMorphStatus,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { cn } from '../../shared/lib/cn';
import { formatDateTimeVi } from '../../shared/lib/format';

type InboxTab = 'all' | 'important' | 'unread';

function isPriority(item: NotificationRecord): boolean {
  if (item.metadata?.priority === 'important' || item.metadata?.important === true) return true;
  return (
    item.type === 'INVOICE_UPLOADED' ||
    item.type === 'EXPENSE_ASSIGNED' ||
    item.type === 'EXTRACTION_COMPLETED' ||
    item.type === 'EXTRACTION_FAILED' ||
    item.type === 'EXPENSE_DECIDED' ||
    item.type === 'PASSWORD_RESET_REQUESTED'
  );
}

export function NotificationsInboxPage({
  session,
  onNavigate,
  onNotice,
}: {
  session: AuthSession;
  onNavigate: (hash: string) => void;
  onNotice: (text: string) => void;
}) {
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const cached = readViewCache<{ notifications: NotificationRecord[]; unreadCount: number }>(
    cacheOwner,
    'notifications-inbox',
  );
  const [items, setItems] = useState<NotificationRecord[]>(cached?.notifications ?? []);
  const [unreadCount, setUnreadCount] = useState(cached?.unreadCount ?? 0);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<InboxTab>('all');
  const [query, setQuery] = useState('');
  const [readAllStatus, setReadAllStatus] = useState<ActionMorphStatus>('idle');
  const slow = useSlowLoading(loading, 4000);

  const load = useCallback(
    async (background = false) => {
      if (background) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const res = await expensesApi.listNotifications(100);
        setItems(res.notifications);
        setUnreadCount(res.unreadCount);
        writeViewCache(cacheOwner, 'notifications-inbox', res);
      } catch (err) {
        const msg = (err as Error).message || 'Không thể tải hộp thư thông báo.';
        setError(msg);
        onNotice(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [cacheOwner, onNotice],
  );

  useEffect(() => {
    void load(Boolean(readViewCache(cacheOwner, 'notifications-inbox')));
  }, [cacheOwner, load]);

  const handleOpen = async (item: NotificationRecord) => {
    if (!item.readAt) {
      try {
        await expensesApi.markNotificationRead(item.id);
        setItems(prev => prev.map(n => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)));
        setUnreadCount(prev => Math.max(0, prev - 1));
      } catch {
        // Navigate regardless of transient read mark error.
      }
    }
    if (item.linkPath) {
      onNavigate(item.linkPath.replace(/^#/, ''));
    }
  };

  const handleReadAll = async () => {
    setReadAllStatus('loading');
    try {
      await expensesApi.markAllNotificationsRead();
      const nowIso = new Date().toISOString();
      setItems(prev => prev.map(n => ({ ...n, readAt: n.readAt ?? nowIso })));
      setUnreadCount(0);
      setReadAllStatus('success');
      onNotice('Đã đánh dấu đã đọc toàn bộ thông báo.');
      setTimeout(() => setReadAllStatus('idle'), 1800);
    } catch (err) {
      setReadAllStatus('error');
      onNotice((err as Error).message || 'Không thể cập nhật trạng thái đọc.');
      setTimeout(() => setReadAllStatus('idle'), 1800);
    }
  };

  const importantCount = useMemo(() => items.filter(isPriority).length, [items]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(item => {
      if (tab === 'important' && !isPriority(item)) return false;
      if (tab === 'unread' && item.readAt) return false;
      if (q) {
        return item.title.toLowerCase().includes(q) || item.body.toLowerCase().includes(q);
      }
      return true;
    });
  }, [items, query, tab]);

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="mail"
        title="Hộp thư thông báo"
        subtitle="Lưu trữ toàn bộ thông báo đẩy Quan trọng về hóa đơn, OCR, Fraud Shield và phê duyệt"
        badge={
          <Badge variant={unreadCount > 0 ? 'chestnut' : 'secondary'}>
            {unreadCount} chưa đọc
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load(items.length > 0)} loading={loading || refreshing}>
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>Làm mới</span>
            </Button>
            {unreadCount > 0 && (
              <ActionMorphPill
                size="sm"
                status={readAllStatus}
                idleLabel="Đọc tất cả"
                loadingLabel="Đang cập nhật…"
                successLabel="Đã đọc hết"
                idleIcon={<CheckCheck className="size-4" aria-hidden="true" />}
                onClick={() => void handleReadAll()}
              />
            )}
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <SlidingTabs<InboxTab>
            ariaLabel="Lọc thông báo"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'all', label: 'Tất cả', count: items.length },
              { value: 'important', label: 'Quan trọng', count: importantCount },
              { value: 'unread', label: 'Chưa đọc', count: unreadCount },
            ]}
          />
          <div className="w-full sm:w-72">
            <Input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Tìm nội dung thông báo…"
              startIcon={<Search className="size-4" aria-hidden="true" />}
            />
          </div>
        </div>

        {loading ? (
          <Card className="overflow-hidden">
            <TableRowsSkeleton rows={5} columns={3} />
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <EmptyState
              title="Hộp thư thông báo trống"
              description="Các thông báo đẩy Quan trọng khi nộp hóa đơn, hoàn tất OCR hoặc phê duyệt sẽ được lưu đầy đủ tại đây."
              action={
                <Button variant="outline" size="sm" onClick={() => setTab('all')}>
                  <Bell className="size-3.5" aria-hidden="true" />
                  <span>Xem tất cả thông báo</span>
                </Button>
              }
            />
          </Card>
        ) : (
          <Card className="divide-y divide-border overflow-hidden">
            {visible.map(item => {
              const priority = isPriority(item);
              const fraudCount =
                typeof item.metadata?.fraudCount === 'number' ? item.metadata.fraudCount : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleOpen(item)}
                  className={cn(
                    'group flex w-full cursor-pointer items-start justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-muted/55',
                    item.readAt ? 'opacity-75' : priority ? 'bg-amber-soft/30' : 'bg-muted/25',
                  )}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!item.readAt && (
                        <span className="size-2 shrink-0 rounded-full bg-amber" aria-hidden="true" />
                      )}
                      {priority && (
                        <Badge variant={fraudCount > 0 || item.type === 'EXTRACTION_FAILED' ? 'destructive' : 'chestnut'}>
                          <Sparkles className="size-3" aria-hidden="true" />
                          <span>
                            {fraudCount > 0
                              ? 'Quan trọng · Fraud Shield'
                              : item.type === 'PASSWORD_RESET_REQUESTED'
                                ? 'Quan trọng · Bảo mật'
                                : 'Quan trọng'}
                          </span>
                        </Badge>
                      )}
                      <span className="font-mono text-[12px] text-muted-foreground tabular-nums">
                        {formatDateTimeVi(item.createdAt)}
                      </span>
                    </div>
                    <div className="text-[14.5px] font-semibold text-foreground">{item.title}</div>
                    <p className="m-0 text-[13.5px] leading-relaxed text-muted-foreground">{item.body}</p>
                  </div>
                  {item.linkPath && (
                    <span className="mt-1 inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-emerald">
                      <span>Mở</span>
                      <ArrowRight
                        className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  )}
                </button>
              );
            })}
          </Card>
        )}
      </div>
    </section>
  );
}
