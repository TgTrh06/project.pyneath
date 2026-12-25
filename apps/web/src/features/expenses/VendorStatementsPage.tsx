import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { VendorPortalResponse } from '@verune/contracts';
import { CheckCircle2, Clock, Download, FileSpreadsheet, RefreshCw, Search } from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi } from '../../shared/api/expenses';
import { readViewCache, writeViewCache } from '../../shared/api/viewCache';
import {
  Badge,
  Button,
  EmptyState,
  ErrorMessage,
  FolderTabsCard,
  Input,
  KpiCard,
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
import { useI18n } from '../../shared/i18n';
import { formatCompactVnd, formatDateTimeVi, formatVnd } from '../../shared/lib/format';
import { getExpenseStatusMeta } from './expenseStatus';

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
  const { locale, bi } = useI18n();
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
        title={bi('Đối soát công nợ & Lịch sử hóa đơn', 'Statements & Invoice History')}
        subtitle={bi(
          'Theo dõi mọi phiên bản hóa đơn v1/v2 đã gửi, kết quả đối chiếu và tải bảng kê đối soát CSV',
          'Track every v1/v2 invoice submission, match result, and export reconciliation CSV',
        )}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load(Boolean(portal))} loading={loading || refreshing}>
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>{bi('Làm mới', 'Refresh')}</span>
            </Button>
            <Button size="sm" asChild>
              <a href={expensesApi.vendorStatementsExportUrl()} target="_blank" rel="noreferrer">
                <Download className="size-3.5" aria-hidden="true" />
                <span>{bi('Xuất đối soát (.csv)', 'Export Statement (.csv)')}</span>
              </a>
            </Button>
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        <div className="grid gap-3 sm:grid-cols-3">
          <KpiCard
            tone="primary"
            style={wsStagger(0)}
            className="ws-stagger"
            label={bi('Giá trị đã phê duyệt', 'Approved Value')}
            value={formatCompactVnd(kpis?.approvedTotalVnd ?? 0, locale)}
            subtext={formatVnd(kpis?.approvedTotalVnd ?? 0, locale)}
            icon={<CheckCircle2 className="size-4" />}
          />

          <KpiCard
            tone="indigo"
            style={wsStagger(40)}
            className="ws-stagger"
            label={bi('Giá trị đang chờ xử lý', 'Pending Value')}
            value={formatCompactVnd(kpis?.pendingTotalVnd ?? 0, locale)}
            subtext={formatVnd(kpis?.pendingTotalVnd ?? 0, locale)}
            icon={<Clock className="size-4" />}
          />

          <KpiCard
            tone="amber"
            style={wsStagger(80)}
            className="ws-stagger"
            label={bi('Tổng số bản hóa đơn đã nộp', 'Total Invoice Versions')}
            value={portal?.invoiceHistory.length ?? 0}
            subtext={`${bi('Tỉ lệ khớp lần đầu:', 'First-pass rate:')} ${kpis?.firstPassRatePct ?? 100}%`}
            icon={<FileSpreadsheet className="size-4" />}
          />
        </div>

        <FolderTabsCard<StatementTab>
          ariaLabel={bi('Lọc trạng thái đối soát', 'Filter statement status')}
          value={tab}
          onChange={setTab}
          items={[
            { value: 'all', label: bi('Tất cả', 'All') },
            { value: 'approved', label: bi('Đã duyệt', 'Approved') },
            { value: 'pending', label: bi('Đang xử lý', 'Pending') },
            { value: 'rejected', label: bi('Từ chối / Lỗi', 'Rejected / Failed') },
          ]}
          toolbar={
            <>
              <span className="text-[13px] text-muted-foreground">
                {bi('Hiển thị', 'Showing')}{' '}
                <strong className="font-semibold text-foreground tabular-nums">{rows.length}</strong>{' '}
                {bi('bản hóa đơn', 'invoice records')}
              </span>
              <div className="w-full sm:w-80">
                <Input
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder={bi('Tìm mã chi phí, tệp hóa đơn…', 'Search expense code, invoice file…')}
                  startIcon={<Search className="size-4" aria-hidden="true" />}
                  className="h-9 text-sm"
                />
              </div>
            </>
          }
        >
          {loading ? (
            <TableRowsSkeleton rows={5} columns={6} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={bi('Chưa có dữ liệu hóa đơn phù hợp', 'No matching invoice records')}
              description={bi(
                'Khi bạn nộp hóa đơn cho doanh nghiệp, toàn bộ lịch sử phiên bản và giá trị đối soát sẽ lưu tại đây.',
                'Once you submit invoices to the enterprise, all version history and reconciliation totals will appear here.',
              )}
            />
          ) : (
            <Table embedded>
            <TableHeader>
              <TableRow>
                <TableHead>{bi('Hồ sơ & Phiên bản', 'Expense & Version')}</TableHead>
                <TableHead>{bi('Tệp hóa đơn', 'Invoice File')}</TableHead>
                <TableHead className="text-right">{bi('Dự kiến', 'Expected')}</TableHead>
                <TableHead className="text-right">{bi('OCR trích xuất', 'OCR Extracted')}</TableHead>
                <TableHead>{bi('Trạng thái', 'Status')}</TableHead>
                <TableHead>{bi('Ngày tải lên', 'Uploaded At')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(row => {
                const meta = getExpenseStatusMeta(row.expenseStatus, locale);
                return (
                  <TableRow
                    key={row.invoiceId}
                    tabIndex={0}
                    onClick={() => onNavigate(`expenses/${row.expenseId}`)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onNavigate(`expenses/${row.expenseId}`);
                      }
                    }}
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
                      {formatVnd(row.expectedTotalVnd, locale)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-mono font-semibold tabular-nums">
                      {row.extractedTotalVnd !== null ? formatVnd(row.extractedTotalVnd, locale) : '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-[12.5px] text-muted-foreground tabular-nums">
                      {formatDateTimeVi(row.createdAt, locale)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          )}
        </FolderTabsCard>
      </div>
    </section>
  );
}
