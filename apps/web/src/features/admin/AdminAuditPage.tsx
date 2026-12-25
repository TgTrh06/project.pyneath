import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AuditEventRecord, ChainVerifyResult } from '@verune/contracts';
import { CheckCircle2, Download, RefreshCw, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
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
  SlowLoadingNotice,
  TableRowsSkeleton,
  useSlowLoading,
  type ActionMorphStatus,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { useI18n } from '../../shared/i18n';
import { formatDateTimeVi } from '../../shared/lib/format';

export function AdminAuditPage({
  session,
  onNotice,
}: {
  session: AuthSession;
  onNotice: (text: string) => void;
}) {
  const { locale, bi } = useI18n();
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const cached = readViewCache<AuditEventRecord[]>(cacheOwner, 'admin-audit');
  const [events, setEvents] = useState<AuditEventRecord[]>(cached ?? []);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [verifyStatus, setVerifyStatus] = useState<ActionMorphStatus>('idle');
  const [verification, setVerification] = useState<ChainVerifyResult | null>(null);
  const [query, setQuery] = useState('');
  const slow = useSlowLoading(loading, 4000);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.length = 0;
    };
  }, []);

  const load = useCallback(async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const res = await expensesApi.listAuditEvents(150);
      setEvents(res.events);
      writeViewCache(cacheOwner, 'admin-audit', res.events);
    } catch (err) {
      const msg = (err as Error).message || 'Không thể tải sổ nhật ký kiểm toán.';
      setError(msg);
      onNotice(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [cacheOwner, onNotice]);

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
          ? `Chuỗi băm SHA-256 toàn vẹn (${result.checkedCount} bản ghi hợp lệ).`
          : `Phát hiện sai lệch toàn vẹn tại sự kiện #${result.brokenAtSeq ?? 'không xác định'}!`,
      );
      timersRef.current.push(window.setTimeout(() => setVerifyStatus('idle'), 3000));
    } catch (err) {
      setVerifyStatus('error');
      onNotice((err as Error).message || 'Không thể xác minh chuỗi băm.');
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
        ev.eventHash.toLowerCase().includes(q),
    );
  }, [events, query]);

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="shield"
        title={bi('Sổ nhật ký kiểm toán SHA-256', 'SHA-256 Audit Ledger')}
        subtitle={bi(
          'Mọi thao tác quan trọng đều được nối chuỗi băm chống giả mạo (append-only hash chain)',
          'Every critical action is sealed in a tamper-evident append-only SHA-256 hash chain',
        )}
        badge={
          <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
            {loading ? '…' : `${events.length} ${bi('sự kiện', 'events')}`}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load(events.length > 0)} loading={loading || refreshing}>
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
                    ? `Chuỗi băm SHA-256 hợp lệ — đã xác minh ${verification.checkedCount} sự kiện liên tiếp.`
                    : `Cảnh báo: Chuỗi băm bị gián đoạn tại sự kiện #${verification.brokenAtSeq ?? '?'}.`}
                </span>
              </div>
              {verification.headHash && (
                <div className="flex items-center gap-1.5 font-mono text-[12.5px] text-muted-foreground">
                  <span>Head: {verification.headHash.slice(0, 16)}…</span>
                  <CopyButton value={verification.headHash} label="Sao chép Head Hash" compact />
                </div>
              )}
            </div>
          </Card>
        )}

        <div className="flex items-center justify-between gap-3">
          <div className="w-full sm:w-88">
            <Input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Lọc theo hành động, đối tượng, vai trò, mã băm…"
              startIcon={<Search className="size-4" aria-hidden="true" />}
              className="h-10 text-sm"
            />
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-panel">
          {loading ? (
            <TableRowsSkeleton rows={6} columns={6} />
          ) : filtered.length === 0 ? (
            <EmptyState
              title={query ? 'Không có bản ghi khớp bộ lọc' : 'Chưa có sự kiện kiểm toán nào'}
              description={
                query
                  ? 'Thử xóa bộ lọc tìm kiếm để hiển thị toàn bộ chuỗi băm SHA-256.'
                  : 'Mọi thao tác tạo khoản chi, tải hóa đơn, phê duyệt hay thay đổi Watchlist sẽ tự động ghi nhận tại đây.'
              }
              action={
                query ? (
                  <Button size="sm" variant="outline" onClick={() => setQuery('')}>
                    Xóa từ khóa
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[12.5px] text-muted-foreground">
                    <th className="whitespace-nowrap px-4 py-3 font-medium">#</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">{bi('Thời điểm', 'Timestamp')}</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">{bi('Hành động', 'Action')}</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">{bi('Đối tượng', 'Target')}</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">{bi('Tác nhân', 'Actor')}</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">
                      {bi('Liên kết băm (prev → event)', 'Hash Chain (prev → event)')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map(ev => (
                    <tr key={ev.id} className="hover:bg-muted/40">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[13px] text-muted-foreground tabular-nums">
                        #{ev.seq}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[13px] text-muted-foreground tabular-nums">
                        {formatDateTimeVi(ev.createdAt, locale)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Badge variant="secondary" className="font-mono text-[12px]">
                          {ev.action}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-foreground">
                        <span>{ev.targetType}</span>
                        {ev.targetId && (
                          <span className="ml-1.5 font-mono text-[12px] text-muted-foreground">
                            {ev.targetId.slice(0, 8)}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                        <span>{ev.actorRole}</span>
                        {ev.actorId && (
                          <span className="ml-1.5 font-mono text-[12px]">{ev.actorId.slice(0, 8)}</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[12.5px] text-muted-foreground">
                        <div className="inline-flex items-center gap-1.5">
                          <span>{ev.prevHash.slice(0, 8)}</span>
                          <span className="text-foreground">→</span>
                          <span className="text-foreground">{ev.eventHash.slice(0, 12)}</span>
                          <CopyButton value={ev.eventHash} label="Sao chép mã băm SHA-256" compact />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
