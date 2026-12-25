import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import type { ReportsSummaryResponse } from '@verune/contracts';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  ReceiptText,
  RefreshCw,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi } from '../../shared/api/expenses';
import { readViewCache, writeViewCache } from '../../shared/api/viewCache';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  FolderTabsCard,
  Input,
  KpiCard,
  Label,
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
import { formatCompactVnd, formatVnd } from '../../shared/lib/format';
import { VIEW_TRANSITION } from '../../shared/lib/motion';
import { getExpenseStatusMeta } from './expenseStatus';

type ReportTab = 'vat' | 'vendor';

function wsStagger(ms: number): CSSProperties {
  return { '--stagger-delay': `${ms}ms` } as CSSProperties;
}

export function ReportsPage({
  session,
  onNavigate,
  onNotice,
}: {
  session: AuthSession;
  onNavigate: (hash: string) => void;
  onNotice: (text: string) => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const { locale, bi } = useI18n();
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const cacheKey = `reports:${from}:${to}`;
  const cached = readViewCache<ReportsSummaryResponse>(cacheOwner, cacheKey);
  const [summary, setSummary] = useState<ReportsSummaryResponse | null>(cached ?? null);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<ReportTab>('vat');
  const slow = useSlowLoading(loading, 4000);

  const load = useCallback(
    async (background = false) => {
      if (background) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const res = await expensesApi.getReportsSummary({
          from: from || undefined,
          to: to || undefined,
        });
        setSummary(res);
        writeViewCache(cacheOwner, cacheKey, res);
      } catch (err) {
        const msg = (err as Error).message || 'Không thể tải báo cáo tài chính.';
        setError(msg);
        onNotice(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [cacheKey, cacheOwner, from, onNotice, to],
  );

  useEffect(() => {
    void load(Boolean(readViewCache(cacheOwner, cacheKey)));
  }, [cacheKey, cacheOwner, load]);

  const applyPreset = (preset: 'all' | 'month' | 'quarter') => {
    if (preset === 'all') {
      setFrom('');
      setTo('');
      return;
    }
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    if (preset === 'month') {
      const start = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
      const end = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);
      setFrom(start);
      setTo(end);
    } else {
      const qStartMonth = Math.floor(m / 3) * 3;
      const start = new Date(Date.UTC(y, qStartMonth, 1)).toISOString().slice(0, 10);
      const end = new Date(Date.UTC(y, qStartMonth + 3, 0)).toISOString().slice(0, 10);
      setFrom(start);
      setTo(end);
    }
  };

  const totals = summary?.totals;
  const maxVendorSpend = Math.max(1, ...(summary?.byVendor.map(v => v.totalVnd) ?? [1]));

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="dashboard"
        title={bi('Báo cáo & Bảng kê hóa đơn GTGT', 'Reports & Input VAT Ledger')}
        subtitle={bi(
          'Tổng hợp chi phí đầu vào theo chuẩn NĐ123, phân bổ theo Nhà cung cấp và xuất CSV chuẩn Excel tiếng Việt',
          'Decree 123 input VAT ledger, vendor spend breakdown and UTF-8 Excel CSV exports',
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load(Boolean(summary))} loading={loading || refreshing}>
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>{bi('Làm mới', 'Refresh')}</span>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a
                href={expensesApi.reportsExportUrl('vendor_csv', { from: from || undefined, to: to || undefined })}
                target="_blank"
                rel="noreferrer"
              >
                <Download className="size-3.5" aria-hidden="true" />
                <span>{bi('Xuất theo NCC (.csv)', 'Export by Vendor (.csv)')}</span>
              </a>
            </Button>
            <Button size="sm" asChild>
              <a
                href={expensesApi.reportsExportUrl('vat_csv', { from: from || undefined, to: to || undefined })}
                target="_blank"
                rel="noreferrer"
              >
                <FileSpreadsheet className="size-3.5" aria-hidden="true" />
                <span>{bi('Xuất Bảng kê GTGT (.csv)', 'Export VAT Ledger (.csv)')}</span>
              </a>
            </Button>
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {/* Period Filter Bar */}
        <Card className="flex flex-wrap items-end justify-between gap-3 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="report-from" className="text-[12.5px]">{bi('Từ ngày', 'From')}</Label>
              <Input
                id="report-from"
                type="date"
                value={from}
                onChange={e => setFrom(e.target.value)}
                className="w-40"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="report-to" className="text-[12.5px]">{bi('Đến ngày', 'To')}</Label>
              <Input
                id="report-to"
                type="date"
                value={to}
                onChange={e => setTo(e.target.value)}
                className="w-40"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant={!from && !to ? 'default' : 'outline'} size="sm" onClick={() => applyPreset('all')}>
              {bi('Toàn thời gian', 'All Time')}
            </Button>
            <Button variant="outline" size="sm" onClick={() => applyPreset('month')}>
              {bi('Tháng này', 'This Month')}
            </Button>
            <Button variant="outline" size="sm" onClick={() => applyPreset('quarter')}>
              {bi('Quý này', 'This Quarter')}
            </Button>
          </div>
        </Card>

        {/* 4 Financial KPI Cards */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            tone="primary"
            style={wsStagger(0)}
            className="ws-stagger"
            label={bi('Tổng thanh toán', 'Total Spend')}
            value={formatCompactVnd(totals?.totalVnd ?? 0, locale)}
            subtext={`${totals?.approvedCount ?? 0}/${totals?.expenseCount ?? 0} ${bi('khoản đã duyệt', 'approved')}`}
            icon={<Wallet className="size-4" />}
          />
          <KpiCard
            tone="indigo"
            style={wsStagger(40)}
            className="ws-stagger"
            label={bi('Tổng trước thuế', 'Subtotal Before VAT')}
            value={formatCompactVnd(totals?.subtotalVnd ?? 0, locale)}
            subtext={formatVnd(totals?.subtotalVnd ?? 0, locale)}
            icon={<ReceiptText className="size-4" />}
          />
          <KpiCard
            tone="amber"
            style={wsStagger(80)}
            className="ws-stagger"
            label={bi('Tổng thuế GTGT khấu trừ', 'Deductible Input VAT')}
            value={formatCompactVnd(totals?.vatVnd ?? 0, locale)}
            subtext={formatVnd(totals?.vatVnd ?? 0, locale)}
            icon={<CheckCircle2 className="size-4" />}
          />
          <KpiCard
            tone="rose"
            style={wsStagger(120)}
            className="ws-stagger"
            label={bi('Tỉ lệ khớp OCR chuẩn', 'Clean OCR Match Rate')}
            value={`${totals?.matchedRatePct ?? 0}%`}
            subtext={`${totals?.fraudCount ?? 0} ${bi('hồ sơ có cảnh báo Fraud', 'flagged for Fraud')}`}
            icon={<ShieldAlert className="size-4" />}
          />
        </div>

        <FolderTabsCard<ReportTab>
          ariaLabel={bi('Chế độ xem báo cáo', 'Report view')}
          value={tab}
          onChange={setTab}
          items={[
            {
              value: 'vat',
              label: bi('Bảng kê hóa đơn đầu vào (NĐ123)', 'Incoming VAT Ledger (Decree 123)'),
              count: summary?.vatRegister.length ?? 0,
              icon: <ReceiptText className="size-3.5" aria-hidden="true" />,
            },
            {
              value: 'vendor',
              label: bi('Phân bổ theo Nhà cung cấp', 'Spend by Vendor'),
              count: summary?.byVendor.length ?? 0,
              icon: <Building2 className="size-3.5" aria-hidden="true" />,
            },
          ]}
        >
          <AnimatePresence mode="wait" initial={false}>
            {loading ? (
              <div key="rep-loading">
                <TableRowsSkeleton rows={5} columns={6} />
              </div>
            ) : tab === 'vat' ? (
              <motion.div
                key="rep-vat"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={VIEW_TRANSITION}
              >
                {!summary || summary.vatRegister.length === 0 ? (
                  <EmptyState
                    title="Chưa có hóa đơn trong kỳ báo cáo"
                    description="Hãy mở rộng khoảng ngày hoặc tạo khoản chi phí mới để hệ thống tự tổng hợp bảng kê GTGT."
                  />
                ) : (
                  <Table embedded>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{bi('Mã chi phí / Số HĐ', 'Expense / Invoice No.')}</TableHead>
                        <TableHead>{bi('Nhà cung cấp & MST', 'Vendor & Tax ID')}</TableHead>
                        <TableHead>{bi('Ngày lập', 'Issue Date')}</TableHead>
                        <TableHead className="text-right">{bi('Trước thuế', 'Subtotal')}</TableHead>
                        <TableHead className="text-right">{bi('Thuế GTGT', 'VAT')}</TableHead>
                        <TableHead className="text-right">{bi('Tổng cộng', 'Total')}</TableHead>
                        <TableHead>{bi('Trạng thái', 'Status')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {summary.vatRegister.map(row => {
                        const meta = getExpenseStatusMeta(row.expenseStatus, locale);
                        return (
                          <TableRow
                            key={row.expenseId}
                            onClick={() => onNavigate(`expenses/${row.expenseId}`)}
                            className="cursor-pointer"
                          >
                            <TableCell>
                              <div className="whitespace-nowrap font-mono text-[12.5px] font-semibold text-foreground">
                                {row.expenseCode}
                              </div>
                              <div
                                className="max-w-[240px] truncate text-[12.5px] text-muted-foreground xl:max-w-[300px]"
                                title={row.invoiceNumber ? `${row.invoiceSeries || 'HĐ'} · ${row.invoiceNumber}` : row.expenseTitle}
                              >
                                {row.invoiceNumber ? `${row.invoiceSeries || 'HĐ'} · ${row.invoiceNumber}` : row.expenseTitle}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div
                                className="max-w-[220px] truncate font-medium text-foreground xl:max-w-[280px]"
                                title={row.vendorName}
                              >
                                {row.vendorName}
                              </div>
                              <div className="whitespace-nowrap font-mono text-[12px] text-muted-foreground">
                                {row.vendorTaxCode || '—'}
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap font-mono text-[13px] text-muted-foreground tabular-nums">
                              {row.issueDate}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right font-mono tabular-nums">
                              {formatVnd(row.subtotalVnd)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right font-mono tabular-nums">
                              {formatVnd(row.vatAmountVnd)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right font-mono font-semibold tabular-nums">
                              {formatVnd(row.totalVnd)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <Badge variant={meta.variant}>{meta.label}</Badge>
                                {row.fraudCount > 0 && (
                                  <Badge variant="destructive">{row.fraudCount} Fraud</Badge>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="rep-vendor"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={VIEW_TRANSITION}
              >
                {!summary || summary.byVendor.length === 0 ? (
                  <EmptyState
                    title="Chưa có dữ liệu nhà cung cấp trong kỳ"
                    description="Khi có chi phí phát sinh, biểu đồ tỷ trọng chi tiêu theo từng nhà cung cấp sẽ hiển thị tại đây."
                  />
                ) : (
                  <div className="divide-y divide-border p-5">
                    <div className="mb-4 flex items-center gap-2 text-[15px] font-semibold text-foreground">
                      <BarChart3 className="size-4 text-primary" aria-hidden="true" />
                      <span>Tỷ trọng giá trị hóa đơn theo Nhà cung cấp</span>
                    </div>
                    {summary.byVendor.map(v => {
                      const pct = Math.max(4, Math.round((v.totalVnd / maxVendorSpend) * 100));
                      return (
                        <div key={v.vendorId} className="space-y-2 py-3.5 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-[14.5px] font-semibold text-foreground">{v.vendorName}</div>
                              <div className="font-mono text-[12.5px] text-muted-foreground">
                                MST {v.vendorTaxCode || '—'} · {v.approvedCount}/{v.expenseCount} khoản đã duyệt
                                {v.fraudCount > 0 ? ` · ${v.fraudCount} cảnh báo Fraud` : ''}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono text-[15px] font-bold tabular-nums text-foreground">
                                {formatVnd(v.totalVnd)}
                              </div>
                              <div className="font-mono text-[12px] text-muted-foreground tabular-nums">
                                Thuế GTGT: {formatVnd(v.totalVatVnd)}
                              </div>
                            </div>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary transition-[width] duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </FolderTabsCard>
      </div>
    </section>
  );
}
