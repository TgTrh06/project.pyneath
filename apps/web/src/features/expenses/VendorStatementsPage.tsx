import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { VendorPortalResponse } from '@verune/contracts';
import { CheckCircle2, Clock, Download, FileSpreadsheet, RefreshCw, Search } from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi } from '../../shared/api/expenses';
import { readViewCache, writeViewCache } from '../../shared/api/viewCache';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  Input,
  KpiCard,
  SlidingTabs,
  SlowLoadingNotice,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowsSkeleton,
  useSlowLoading,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { formatCompactVnd, formatDateTimeVi, formatVnd } from '../../shared/lib/format';
import { EXPENSE_STATUS_META } from './expenseStatus';

type StatementTab = 'all' | 'approved' | 'pending' | 'rejected';

function wsStagger(ms: number): CSSProperties {
  return { '--stagger-delay': `${ms}ms` } as CSSProperties;
}

export function VendorStatementsPage({
  session,
  onNavigate,
  onNotice,
}: {
  session: AuthSession;
  onNavigate: (hash: string) => void;
  onNotice: (text: string) => void;
}) {
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const cached = readViewCache<VendorPortalResponse>(cacheOwner, 'vendor-portal');
  const [portal, setPortal] = useState<VendorPortalResponse | null>(cached ?? null);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<StatementTab>('all');
  const [query, setQuery] = useState('');
  const slow = useSlowLoading(loading, 4000);

  const load = useCallback(
    async (background = false) => {
      if (background) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const res = await expensesApi.getVendorPortal();
        setPortal(res);
        writeViewCache(cacheOwner, 'vendor-portal', res);
      } catch (err) {
        const msg = (err as Error).message || 'Không thể tải lịch sử đối soát công nợ.';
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
    void load(Boolean(readViewCache(cacheOwner, 'vendor-portal')));
  }, [cacheOwner, load]);

  const rows = useMemo(() => {
    const all = portal?.invoiceHistory ?? [];
    const q = query.trim().toLowerCase();
    return all.filter(row => {
      if (tab === 'approved' && row.expenseStatus !== 'approved') return false;
      if (tab === 'rejected' && row.expenseStatus !== 'rejected' && row.expenseStatus !== 'failed') return false;
      if (tab === 'pending' && ['approved', 'rejected', 'failed'].includes(row.expenseStatus)) return false;
      if (q) {
        return (
          row.expenseCode.toLowerCase().includes(q) ||
          row.expenseTitle.toLowerCase().includes(q) ||
          row.filename.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [portal, query, tab]);

  const kpis = portal?.kpis;

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="receipt"
        title="Đối soát công nợ & Lịch sử hóa đơn"
        subtitle="Theo dõi mọi phiên bản hóa đơn v1/v2 đã gửi, kết quả đối chiếu và tải bảng kê đối soát CSV"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load(Boolean(portal))} loading={loading || refreshing}>
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>Làm mới</span>
            </Button>
            <Button size="sm" asChild>
              <a href={expensesApi.vendorStatementsExportUrl()} target="_blank" rel="noreferrer">
                <Download className="size-3.5" aria-hidden="true" />
                <span>Xuất đối soát (.csv)</span>
              </a>
            </Button>
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        <div className="grid gap-3 sm:grid-cols-3">
          <KpiCard
            tone="primary"
            style={wsStagger(0)}
            className="ws-stagger"
            label="Giá trị đã phê duyệt"
            value={formatCompactVnd(kpis?.approvedTotalVnd ?? 0)}
            subtext={formatVnd(kpis?.approvedTotalVnd ?? 0)}
            icon={<CheckCircle2 className="size-4" />}
          />

          <KpiCard
            tone="indigo"
            style={wsStagger(40)}
            className="ws-stagger"
            label="Giá trị đang chờ xử lý"
            value={formatCompactVnd(kpis?.pendingTotalVnd ?? 0)}
            subtext={formatVnd(kpis?.pendingTotalVnd ?? 0)}
            icon={<Clock className="size-4" />}
          />

          <KpiCard
            tone="amber"
            style={wsStagger(80)}
            className="ws-stagger"
            label="Tổng số bản hóa đơn đã nộp"
            value={portal?.invoiceHistory.length ?? 0}
            subtext={`Tỉ lệ khớp lần đầu: ${kpis?.firstPassRatePct ?? 100}%`}
            icon={<FileSpreadsheet className="size-4" />}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <SlidingTabs<StatementTab>
            ariaLabel="Lọc trạng thái đối soát"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'all', label: 'Tất cả' },
              { value: 'approved', label: 'Đã duyệt' },
              { value: 'pending', label: 'Đang xử lý' },
              { value: 'rejected', label: 'Từ chối / Lỗi' },
            ]}
          />
          <div className="w-full sm:w-72">
            <Input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Tìm mã chi phí, tệp hóa đơn…"
              startIcon={<Search className="size-4" aria-hidden="true" />}
            />
          </div>
        </div>

        {loading ? (
          <Card className="overflow-hidden">
            <TableRowsSkeleton rows={5} columns={6} />
          </Card>
        ) : rows.length === 0 ? (
          <Card>
            <EmptyState
              title="Chưa có dữ liệu hóa đơn phù hợp"
              description="Khi bạn nộp hóa đơn cho doanh nghiệp, toàn bộ lịch sử phiên bản và giá trị đối soát sẽ lưu tại đây."
            />
          </Card>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Hồ sơ &amp; Phiên bản</TableHead>
                <TableHead>Tệp hóa đơn</TableHead>
                <TableHead className="text-right">Dự kiến</TableHead>
                <TableHead className="text-right">OCR trích xuất</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead>Ngày tải lên</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(row => {
                const meta = EXPENSE_STATUS_META[row.expenseStatus];
                return (
                  <TableRow
                    key={row.invoiceId}
                    onClick={() => onNavigate(`expenses/${row.expenseId}`)}
                    className="cursor-pointer"
                  >
                    <TableCell>
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <span className="font-mono text-[12.5px] font-semibold">{row.expenseCode}</span>
                        <Badge variant={row.isActive ? 'secondary' : 'outline'}>v{row.version}</Badge>
                      </div>
                      <div
                        className="mt-0.5 max-w-[260px] truncate text-[13.5px] font-medium text-foreground xl:max-w-[340px]"
                        title={row.expenseTitle}
                      >
                        {row.expenseTitle}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div
                        className="max-w-[220px] truncate font-mono text-[13px] text-foreground xl:max-w-[280px]"
                        title={row.filename}
                      >
                        {row.filename}
                      </div>
                      {row.decisionReason && (
                        <div className="mt-0.5 max-w-[220px] truncate text-[12px] text-rose xl:max-w-[280px]" title={row.decisionReason}>
                          {row.decisionReason}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-mono tabular-nums">
                      {formatVnd(row.expectedTotalVnd)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-mono font-semibold tabular-nums">
                      {row.extractedTotalVnd !== null ? formatVnd(row.extractedTotalVnd) : '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-[12.5px] text-muted-foreground tabular-nums">
                      {formatDateTimeVi(row.createdAt)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </section>
  );
}
