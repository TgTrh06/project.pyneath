import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AuditEventRecord, ChainVerifyResult } from '@verune/contracts';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  FileJson2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi } from '../../shared/api/expenses';
import { readViewCache, writeViewCache } from '../../shared/api/viewCache';
import {
  ActionMorphPill,
  Badge,
  Button,
  Card,
  CopyButton,
  EmptyState,
  ErrorMessage,
  Input,
  Sheet,
  SlowLoadingNotice,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowsSkeleton,
  useSlowLoading,
  type ActionMorphStatus,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { useI18n } from '../../shared/i18n';
import { formatDateTimeVi } from '../../shared/lib/format';

const PAGE_LIMIT = 50;

export function AdminAuditPage({
  session,
  onNavigate,
  onNotice,
}: {
  session: AuthSession;
  onNavigate?: (hash: string) => void;
  onNotice: (text: string) => void;
}) {
  const { locale, bi } = useI18n();
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const cached = readViewCache<{ events: AuditEventRecord[]; total: number; hasMore: boolean }>(
    cacheOwner,
    'admin-audit',
  );
  const [events, setEvents] = useState<AuditEventRecord[]>(cached?.events ?? []);
  const [total, setTotal] = useState<number>(cached?.total ?? cached?.events.length ?? 0);
  const [hasMore, setHasMore] = useState<boolean>(cached?.hasMore ?? false);
  const [loading, setLoading] = useState(!cached);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [verifyStatus, setVerifyStatus] = useState<ActionMorphStatus>('idle');
  const [verification, setVerification] = useState<ChainVerifyResult | null>(null);
  const [query, setQuery] = useState('');
  const [inspected, setInspected] = useState<AuditEventRecord | null>(null);
  const slow = useSlowLoading(loading, 4000);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.length = 0;
    };
  }, []);

  const load = useCallback(
    async (background = false) => {
      if (background) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const res = await expensesApi.listAuditEvents(PAGE_LIMIT, 0);
        const nextTotal = res.total ?? res.events.length;
        const nextHasMore = res.hasMore ?? res.events.length >= PAGE_LIMIT;
        setEvents(res.events);
        setTotal(nextTotal);
        setHasMore(nextHasMore);
        writeViewCache(cacheOwner, 'admin-audit', {
          events: res.events,
          total: nextTotal,
          hasMore: nextHasMore,
        });
      } catch (err) {
        const msg =
          (err as Error).message ||
          bi('Không thể tải sổ nhật ký kiểm toán.', 'Unable to load audit ledger.');
        setError(msg);
        onNotice(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [bi, cacheOwner, onNotice],
  );

  const loadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const res = await expensesApi.listAuditEvents(PAGE_LIMIT, events.length);
      const merged = [...events];
      const existingIds = new Set(merged.map(e => e.id));
      for (const item of res.events) {
        if (!existingIds.has(item.id)) merged.push(item);
      }
      const nextTotal = res.total ?? merged.length;
      const nextHasMore = res.hasMore ?? res.events.length >= PAGE_LIMIT;
      setEvents(merged);
      setTotal(nextTotal);
      setHasMore(nextHasMore);
      writeViewCache(cacheOwner, 'admin-audit', {
        events: merged,
        total: nextTotal,
        hasMore: nextHasMore,
      });
    } catch (err) {
      onNotice((err as Error).message || bi('Không thể tải thêm sự kiện.', 'Unable to load more events.'));
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    void load(Boolean(readViewCache(cacheOwner, 'admin-audit')));
  }, [cacheOwner, load]);

  const handleVerify = async () => {
    setVerifyStatus('loading');
    try {
      const result = await expensesApi.verifyAuditChain();
      setVerification(result);
      setVerifyStatus(result.valid ? 'success' : 'error');
      onNotice(
        result.valid
          ? bi(
              `Chuỗi băm SHA-256 toàn vẹn (${result.checkedCount} bản ghi hợp lệ).`,
              `SHA-256 chain intact (${result.checkedCount} verified events).`,
            )
          : bi(
              `Phát hiện sai lệch toàn vẹn tại sự kiện #${result.brokenAtSeq ?? 'không xác định'}!`,
              `Integrity break detected at event #${result.brokenAtSeq ?? 'unknown'}!`,
            ),
      );
      timersRef.current.push(window.setTimeout(() => setVerifyStatus('idle'), 3000));
    } catch (err) {
      setVerifyStatus('error');
      onNotice((err as Error).message || bi('Không thể xác minh chuỗi băm.', 'Unable to verify hash chain.'));
      timersRef.current.push(window.setTimeout(() => setVerifyStatus('idle'), 2200));
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return events;
    return events.filter(
      ev =>
        ev.action.toLowerCase().includes(q) ||
        ev.targetType.toLowerCase().includes(q) ||
        ev.targetId.toLowerCase().includes(q) ||
        ev.actorRole.toLowerCase().includes(q) ||
        (ev.actorName ?? '').toLowerCase().includes(q) ||
        (ev.actorEmail ?? '').toLowerCase().includes(q) ||
        ev.eventHash.toLowerCase().includes(q),
    );
  }, [events, query]);

  const inspectedPayloadJson = useMemo(
    () => (inspected ? JSON.stringify(inspected.payload ?? {}, null, 2) : ''),
    [inspected],
  );

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="shield"
        title={bi('Sổ nhật ký kiểm toán SHA-256', 'SHA-256 Audit Ledger')}
        subtitle={bi(
          'Mọi thao tác quan trọng (chi phí, tài khoản, phân quyền, chính sách duyệt) đều nối chuỗi băm chống giả mạo',
          'Every critical action (expenses, members, roles, approval policy) is sealed in a tamper-evident SHA-256 hash chain',
        )}
        badge={
          <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
            {loading ? '…' : `${events.length}/${total} ${bi('sự kiện', 'events')}`}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void load(events.length > 0)}
              loading={loading || refreshing}
            >
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>{bi('Làm mới', 'Refresh')}</span>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={expensesApi.auditExportUrl('csv')} target="_blank" rel="noreferrer">
                <Download className="size-3.5" aria-hidden="true" />
                <span>{bi('Xuất CSV', 'Export CSV')}</span>
              </a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={expensesApi.auditExportUrl('json')} target="_blank" rel="noreferrer">
                <Download className="size-3.5" aria-hidden="true" />
                <span>{bi('Xuất JSON', 'Export JSON')}</span>
              </a>
            </Button>
            <ActionMorphPill
              size="sm"
              status={verifyStatus}
              idleLabel={bi('Xác minh chuỗi băm', 'Verify Hash Chain')}
              loadingLabel={bi('Đang kiểm tra…', 'Verifying…')}
              successLabel={bi('Toàn vẹn 100%', '100% Intact')}
              errorLabel={bi('Phát hiện sai lệch!', 'Tamper Detected!')}
              idleIcon={<ShieldCheck className="size-3.5" aria-hidden="true" />}
              onClick={() => void handleVerify()}
            />
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {verification && (
          <Card
            className={
              verification.valid
                ? 'page-enter border-emerald/35 bg-emerald-soft/60 p-4 text-[13.5px]'
                : 'page-enter border-rose/40 bg-rose-soft/75 p-4 text-[13.5px]'
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                {verification.valid ? (
                  <CheckCircle2 className="size-4 text-emerald" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="size-4 text-rose" aria-hidden="true" />
                )}
                <span>
                  {verification.valid
                    ? bi(
                        `Chuỗi băm SHA-256 hợp lệ — đã xác minh ${verification.checkedCount} sự kiện liên tiếp.`,
                        `SHA-256 hash chain verified — ${verification.checkedCount} consecutive events intact.`,
                      )
                    : bi(
                        `Cảnh báo: Chuỗi băm bị gián đoạn tại sự kiện #${verification.brokenAtSeq ?? '?'}.`,
                        `Warning: Hash chain integrity broken at event #${verification.brokenAtSeq ?? '?'}.`,
                      )}
                </span>
              </div>
              {verification.headHash && (
                <div className="flex items-center gap-1.5 font-mono text-[12.5px] text-muted-foreground">
                  <span>Head: {verification.headHash.slice(0, 16)}…</span>
                  <CopyButton
                    value={verification.headHash}
                    label={bi('Sao chép Head Hash', 'Copy Head Hash')}
                    compact
                  />
                </div>
              )}
            </div>
          </Card>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-full sm:w-96">
            <Input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={bi(
                'Lọc theo hành động, người thực hiện, email, đối tượng, mã băm…',
                'Filter by action, actor name, email, target, hash…',
              )}
              startIcon={<Search className="size-4" aria-hidden="true" />}
              className="h-10 text-sm"
            />
          </div>
          <span className="text-xs text-muted-foreground">
            {bi('Nhấn vào bất kỳ dòng nào để soi chi tiết JSON payload', 'Click any row to inspect full JSON payload')}
          </span>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-panel">
          {loading ? (
            <TableRowsSkeleton rows={6} columns={6} />
          ) : filtered.length === 0 ? (
            <EmptyState
              title={
                query
                  ? bi('Không có bản ghi khớp bộ lọc', 'No audit events match this filter')
                  : bi('Chưa có sự kiện kiểm toán nào', 'No audit events recorded yet')
              }
              description={
                query
                  ? bi(
                      'Thử xóa bộ lọc tìm kiếm để hiển thị toàn bộ chuỗi băm SHA-256.',
                      'Clear the search filter to view the full SHA-256 audit chain.',
                    )
                  : bi(
                      'Mọi thao tác tạo khoản chi, tải hóa đơn, phê duyệt hay thay đổi thành viên sẽ tự động ghi nhận tại đây.',
                      'Every expense, invoice, approval, or member action is automatically logged here.',
                    )
              }
              action={
                query ? (
                  <Button size="sm" variant="outline" onClick={() => setQuery('')}>
                    {bi('Xóa từ khóa', 'Clear search')}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <Table embedded>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>{bi('Thời điểm', 'Timestamp')}</TableHead>
                    <TableHead>{bi('Hành động', 'Action')}</TableHead>
                    <TableHead>{bi('Đối tượng', 'Target')}</TableHead>
                    <TableHead>{bi('Người thực hiện', 'Actor')}</TableHead>
                    <TableHead>{bi('Liên kết băm (prev → event)', 'Hash Chain (prev → event)')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(ev => {
                    const isExpenseLink = ev.targetType === 'expense' && ev.targetId && Boolean(onNavigate);
                    return (
                      <TableRow
                        key={ev.id}
                        tabIndex={0}
                        onClick={() => setInspected(ev)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setInspected(ev);
                          }
                        }}
                        className="cursor-pointer"
                      >
                        <TableCell className="whitespace-nowrap font-mono text-[13px] text-muted-foreground tabular-nums">
                          #{ev.seq}
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-[13px] text-muted-foreground tabular-nums">
                          {formatDateTimeVi(ev.createdAt, locale)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <Badge variant="secondary" className="font-mono text-[12px]">
                            {ev.action}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-foreground">
                          {isExpenseLink ? (
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                onNavigate?.(`expenses/${ev.targetId}`);
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary hover:underline"
                            >
                              <span>{ev.targetType}</span>
                              <span className="font-mono text-[12px]">{ev.targetId.slice(0, 8)}</span>
                              <ExternalLink className="size-3" aria-hidden="true" />
                            </button>
                          ) : (
                            <>
                              <span>{ev.targetType}</span>
                              {ev.targetId && (
                                <span className="ml-1.5 font-mono text-[12px] text-muted-foreground">
                                  {ev.targetId.slice(0, 8)}
                                </span>
                              )}
                            </>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {ev.actorName ? (
                            <div>
                              <div className="text-[13px] font-medium text-foreground">{ev.actorName}</div>
                              <div className="font-mono text-[11.5px] text-muted-foreground">
                                {ev.actorEmail || ev.actorRole}
                              </div>
                            </div>
                          ) : (
                            <div className="text-muted-foreground">
                              <span>{ev.actorRole}</span>
                              {ev.actorId && (
                                <span className="ml-1.5 font-mono text-[12px]">{ev.actorId.slice(0, 8)}</span>
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell
                          className="whitespace-nowrap font-mono text-[12.5px] text-muted-foreground"
                          onClick={e => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            <span>{ev.prevHash.slice(0, 8)}</span>
                            <span className="text-foreground">→</span>
                            <span className="text-foreground">{ev.eventHash.slice(0, 12)}</span>
                            <CopyButton
                              value={ev.eventHash}
                              label={bi('Sao chép mã băm SHA-256', 'Copy SHA-256 hash')}
                              compact
                            />
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-1.5"
                              onClick={() => setInspected(ev)}
                              aria-label={bi('Xem chi tiết payload', 'Inspect payload')}
                            >
                              <FileJson2 className="size-3.5 text-primary" aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              {hasMore && (
                <div className="flex items-center justify-center border-t border-border p-3">
                  <Button size="sm" variant="outline" loading={loadingMore} onClick={() => void loadMore()}>
                    {!loadingMore && <ChevronDown className="size-3.5" aria-hidden="true" />}
                    <span>
                      {bi(
                        `Tải thêm sự kiện (${events.length}/${total})`,
                        `Load more events (${events.length}/${total})`,
                      )}
                    </span>
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Audit Event Payload Inspector Drawer */}
      <Sheet
        open={Boolean(inspected)}
        onClose={() => setInspected(null)}
        title={inspected ? `${bi('Sự kiện kiểm toán', 'Audit Event')} #${inspected.seq}` : ''}
        description={inspected ? `${inspected.action} · ${formatDateTimeVi(inspected.createdAt, locale)}` : undefined}
        className="w-[min(520px,100vw)]"
      >
        {inspected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-border bg-muted/25 p-3">
              <div>
                <div className="text-[11px] text-muted-foreground">{bi('Hành động', 'Action')}</div>
                <div className="mt-0.5 font-mono font-semibold text-foreground">{inspected.action}</div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">{bi('Vai trò', 'Role')}</div>
                <div className="mt-0.5 font-medium text-foreground">{inspected.actorRole}</div>
              </div>
              <div className="col-span-2">
                <div className="text-[11px] text-muted-foreground">{bi('Người thực hiện', 'Actor')}</div>
                <div className="mt-0.5 font-medium text-foreground">
                  {inspected.actorName || inspected.actorRole}
                  {inspected.actorEmail ? ` (${inspected.actorEmail})` : ''}
                </div>
              </div>
              <div className="col-span-2">
                <div className="text-[11px] text-muted-foreground">{bi('Đối tượng', 'Target')}</div>
                <div className="mt-0.5 flex items-center justify-between gap-2 font-mono text-foreground">
                  <span className="truncate">
                    {inspected.targetType}: {inspected.targetId}
                  </span>
                  {inspected.targetType === 'expense' && inspected.targetId && onNavigate && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 shrink-0 text-xs"
                      onClick={() => {
                        const target = inspected.targetId;
                        setInspected(null);
                        onNavigate(`expenses/${target}`);
                      }}
                    >
                      <span>{bi('Mở hồ sơ', 'Open')}</span>
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-3 font-mono text-[11px]">
              <div>
                <div className="text-muted-foreground">prevHash</div>
                <div className="mt-0.5 break-all text-foreground">{inspected.prevHash}</div>
              </div>
              <div className="border-t border-border pt-2">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>eventHash (SHA-256)</span>
                  <CopyButton
                    value={inspected.eventHash}
                    label={bi('Sao chép SHA-256', 'Copy SHA-256')}
                    compact
                  />
                </div>
                <div className="mt-0.5 break-all text-primary">{inspected.eventHash}</div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-semibold text-foreground uppercase">JSON Payload</span>
                <CopyButton
                  value={inspectedPayloadJson}
                  label={bi('Sao chép JSON', 'Copy JSON')}
                  compact
                />
              </div>
              <pre className="m-0 max-h-[340px] overflow-auto rounded-xl border border-border bg-[#08171b] p-3 font-mono text-[11.5px] leading-relaxed text-[#d7edf0]">
                {inspectedPayloadJson}
              </pre>
            </div>
          </div>
        )}
      </Sheet>
    </section>
  );
}
