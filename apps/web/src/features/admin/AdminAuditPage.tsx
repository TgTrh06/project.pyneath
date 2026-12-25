import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuditEventRecord, ChainVerifyResult } from '@verune/contracts';
import { CheckCircle2, Download, RefreshCw, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { expensesApi } from '../../shared/api/expenses';
import { readViewCache, writeViewCache } from '../../shared/api/viewCache';
import {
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
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { formatDateTimeVi } from '../../shared/lib/format';

export function AdminAuditPage({ onNotice }: { onNotice: (text: string) => void }) {
  const cached = readViewCache<AuditEventRecord[]>('admin-audit', 'events');
  const [events, setEvents] = useState<AuditEventRecord[]>(cached ?? []);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<ChainVerifyResult | null>(null);
  const [query, setQuery] = useState('');
  const slow = useSlowLoading(loading, 4000);

  const load = useCallback(async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const res = await expensesApi.listAuditEvents(150);
      setEvents(res.events);
      writeViewCache('admin-audit', 'events', res.events);
    } catch (err) {
      const msg = (err as Error).message || 'Không thể tải sổ nhật ký kiểm toán.';
      setError(msg);
      onNotice(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [onNotice]);

  useEffect(() => {
    void load(Boolean(readViewCache('admin-audit', 'events')));
  }, [load]);

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const result = await expensesApi.verifyAuditChain();
      setVerification(result);
      onNotice(
        result.valid
          ? `Chuỗi băm SHA-256 toàn vẹn (${result.checkedCount} bản ghi hợp lệ).`
          : `Phát hiện sai lệch toàn vẹn tại sự kiện #${result.brokenAtSeq ?? 'không xác định'}!`,
      );
    } catch (err) {
      onNotice((err as Error).message || 'Không thể xác minh chuỗi băm.');
    } finally {
      setVerifying(false);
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
        title="Sổ nhật ký kiểm toán SHA-256"
        subtitle="Mọi thao tác quan trọng đều được nối chuỗi băm chống giả mạo (append-only hash chain)"
        badge={
          <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
            {loading ? '…' : `${events.length} sự kiện`}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load(events.length > 0)} loading={loading || refreshing}>
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>Làm mới</span>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={expensesApi.auditExportUrl('csv')} target="_blank" rel="noreferrer">
                <Download className="size-3.5" aria-hidden="true" />
                <span>Xuất CSV</span>
              </a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={expensesApi.auditExportUrl('json')} target="_blank" rel="noreferrer">
                <Download className="size-3.5" aria-hidden="true" />
                <span>Xuất JSON</span>
              </a>
            </Button>
            <Button size="sm" onClick={() => void handleVerify()} loading={verifying}>
              {!verifying && <ShieldCheck className="size-3.5" aria-hidden="true" />}
              <span>{verifying ? 'Đang kiểm tra…' : 'Xác minh chuỗi băm'}</span>
            </Button>
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 sm:px-6">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {verification && (
          <Card
            className={
              verification.valid
                ? 'page-enter border-emerald/35 bg-emerald-soft/60 p-4 text-xs'
                : 'page-enter border-rose/40 bg-rose-soft/75 p-4 text-xs'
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
                <div className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                  <span>Head: {verification.headHash.slice(0, 16)}…</span>
                  <CopyButton value={verification.headHash} label="Sao chép Head Hash" compact />
                </div>
              )}
            </div>
          </Card>
        )}

        <div className="flex items-center justify-between gap-3">
          <div className="w-full sm:w-80">
            <Input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Lọc theo hành động, đối tượng, vai trò, mã băm…"
              startIcon={<Search className="size-3.5" aria-hidden="true" />}
              className="h-8 text-xs"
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
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">#</th>
                    <th className="px-4 py-2.5 font-medium">Thời điểm</th>
                    <th className="px-4 py-2.5 font-medium">Hành động</th>
                    <th className="px-4 py-2.5 font-medium">Đối tượng</th>
                    <th className="px-4 py-2.5 font-medium">Tác nhân</th>
                    <th className="px-4 py-2.5 font-medium">Liên kết băm (prev → event)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map(ev => (
                    <tr key={ev.id} className="hover:bg-muted/40">
                      <td className="px-4 py-2.5 font-mono text-muted-foreground tabular-nums">#{ev.seq}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-muted-foreground tabular-nums">
                        {formatDateTimeVi(ev.createdAt)}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant="secondary" className="font-mono text-[11px]">
                          {ev.action}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-foreground">
                        <span>{ev.targetType}</span>
                        {ev.targetId && (
                          <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                            {ev.targetId.slice(0, 8)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        <span>{ev.actorRole}</span>
                        {ev.actorId && (
                          <span className="ml-1.5 font-mono text-[11px]">{ev.actorId.slice(0, 8)}</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-muted-foreground">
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
