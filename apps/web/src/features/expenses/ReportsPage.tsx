import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { ReportsSummaryResponse, VatEligibility } from '@verune/contracts';
import {
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  ReceiptText,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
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
  DueDateIndicator,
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
import { cn } from '../../shared/lib/cn';
import { formatCompactVnd, formatVnd } from '../../shared/lib/format';
import { VIEW_TRANSITION } from '../../shared/lib/motion';
import { getExpenseStatusMeta } from './expenseStatus';

type ReportTab = 'vat' | 'aging' | 'cashflow' | 'vendor';

function wsStagger(ms: number): CSSProperties {
  return { '--stagger-delay': `${ms}ms` } as CSSProperties;
}

const AGING_META: Record<
  'current' | 'overdue_1_30' | 'overdue_31_60' | 'overdue_60_plus',
  { labelVi: string; labelEn: string; bar: string; dot: string; tone: string }
> = {
  current: {
    labelVi: 'Trong hạn / Chưa đến hạn',
    labelEn: 'Current / Not Yet Due',
    bar: 'bg-primary',
    dot: 'bg-primary',
    tone: 'text-primary',
  },
  overdue_1_30: {
    labelVi: 'Quá hạn 1 – 30 ngày',
    labelEn: '1 – 30 Days Overdue',
    bar: 'bg-amber',
    dot: 'bg-amber',
    tone: 'text-amber-700 dark:text-amber',
  },
  overdue_31_60: {
    labelVi: 'Quá hạn 31 – 60 ngày',
    labelEn: '31 – 60 Days Overdue',
    bar: 'bg-orange-500',
    dot: 'bg-orange-500',
    tone: 'text-orange-600 dark:text-orange-400',
  },
  overdue_60_plus: {
    labelVi: 'Quá hạn trên 60 ngày',
    labelEn: '60+ Days Overdue',
    bar: 'bg-rose',
    dot: 'bg-rose',
    tone: 'text-rose',
  },
};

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
  const [eligibilityFilter, setEligibilityFilter] = useState<'all' | VatEligibility>('all');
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
        const msg =
          (err as Error).message ||
          bi('Không thể tải báo cáo tài chính.', 'Unable to load financial reports.');
        setError(msg);
        onNotice(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [bi, cacheKey, cacheOwner, from, onNotice, to],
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

  const filteredVatRows = useMemo(() => {
    const list = summary?.vatRegister ?? [];
    if (eligibilityFilter === 'all') return list;
    return list.filter(row => row.vatEligibility === eligibilityFilter);
  }, [eligibilityFilter, summary?.vatRegister]);

  const openPayableRows = useMemo(
    () =>
      (summary?.vatRegister ?? [])
        .filter(
          r =>
            r.expenseStatus !== 'approved' &&
            r.expenseStatus !== 'cancelled' &&
            r.expenseStatus !== 'rejected',
        )
        .sort((a, b) => (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31')),
    [summary?.vatRegister],
  );

  const agingTotalVnd = useMemo(
    () => (summary?.apAging ?? []).reduce((acc, b) => acc + b.totalVnd, 0),
    [summary?.apAging],
  );

  const maxCashflowVnd = useMemo(
    () => Math.max(1, ...(summary?.cashflowForecast ?? []).map(c => c.totalVnd)),
    [summary?.cashflowForecast],
  );

  const rangeParams = { from: from || undefined, to: to || undefined };

  const eligibilityBadge = (eligibility: VatEligibility) => {
    if (eligibility === 'deductible') {
      return <Badge variant="success">{bi('Đủ ĐK khấu trừ', 'Deductible')}</Badge>;
    }
    if (eligibility === 'ineligible') {
      return <Badge variant="destructive">{bi('Không khấu trừ', 'Ineligible')}</Badge>;
    }
    return <Badge variant="chestnut">{bi('Chờ duyệt', 'Pending')}</Badge>;
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="dashboard"
        title={bi('Báo cáo & Bảng kê hóa đơn GTGT', 'Reports & Input VAT Ledger')}
        subtitle={bi(
          'Phân tách chuẩn TT80 (PL 01-2/GTGT), tuổi nợ AP Aging, dự báo dòng tiền và xuất Excel (.xlsx) tương thích MISA AMIS / SME',
          'TT80 input VAT compliance, AP Aging, Cashflow Forecast, and native .xlsx exports for MISA AMIS / SME',
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void load(Boolean(summary))}
              loading={loading || refreshing}
            >
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>{bi('Làm mới', 'Refresh')}</span>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={expensesApi.reportsExportUrl('misa_csv', rangeParams)} target="_blank" rel="noreferrer">
                <Download className="size-3.5" aria-hidden="true" />
                <span>{bi('MISA CSV', 'MISA CSV')}</span>
              </a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={expensesApi.reportsExportUrl('vat_csv', rangeParams)} target="_blank" rel="noreferrer">
                <Download className="size-3.5" aria-hidden="true" />
                <span>{bi('Bảng kê CSV', 'VAT CSV')}</span>
              </a>
            </Button>
            <Button size="sm" asChild data-testid="export-xlsx-btn">
              <a href={expensesApi.reportsExportUrl('xlsx', rangeParams)} target="_blank" rel="noreferrer">
                <FileSpreadsheet className="size-3.5" aria-hidden="true" />
                <span>{bi('Xuất Excel (.xlsx TT80 & MISA)', 'Export Excel (.xlsx TT80 & MISA)')}</span>
              </a>
            </Button>
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {/* Period Filter Bar (filters by official Decree 123 NLap issue date in UTC+7) */}
        <Card className="flex flex-wrap items-end justify-between gap-3 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="report-from" className="text-[12.5px]">
                {bi('Từ ngày lập (NLap)', 'From Issue Date')}
              </Label>
              <Input
                id="report-from"
                type="date"
                value={from}
                onChange={e => setFrom(e.target.value)}
                className="w-40 font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="report-to" className="text-[12.5px]">
                {bi('Đến ngày lập (NLap)', 'To Issue Date')}
              </Label>
              <Input
                id="report-to"
                type="date"
                value={to}
                onChange={e => setTo(e.target.value)}
                className="w-40 font-mono"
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

        {/* 4 Accurate TT80 Financial KPI Cards */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            tone="primary"
            style={wsStagger(0)}
            className="ws-stagger"
            label={bi('Thuế GTGT đủ ĐK khấu trừ (TT80)', 'Deductible Input VAT (TT80)')}
            value={formatCompactVnd(totals?.deductibleVatVnd ?? 0, locale)}
            subtext={bi(
              `${totals?.deductibleCount ?? 0} HĐ đã duyệt sạch · Tiền hàng ${formatCompactVnd(totals?.deductibleSubtotalVnd ?? 0, locale)}`,
              `${totals?.deductibleCount ?? 0} clean approved · Subtotal ${formatCompactVnd(totals?.deductibleSubtotalVnd ?? 0, locale)}`,
            )}
            icon={<CheckCircle2 className="size-4" />}
          />
          <KpiCard
            tone="amber"
            style={wsStagger(40)}
            className="ws-stagger"
            label={bi('GTGT chờ duyệt / Không khấu trừ', 'Pending / Ineligible VAT')}
            value={formatCompactVnd(totals?.pendingVatVnd ?? 0, locale)}
            subtext={bi(
              `Không đủ ĐK khấu trừ: ${formatCompactVnd(totals?.ineligibleVatVnd ?? 0, locale)}`,
              `Ineligible VAT: ${formatCompactVnd(totals?.ineligibleVatVnd ?? 0, locale)}`,
            )}
            icon={<Clock className="size-4" />}
          />
          <KpiCard
            tone="indigo"
            style={wsStagger(80)}
            className="ws-stagger"
            label={bi('Tổng giá trị hóa đơn kỳ', 'Total Period Payables')}
            value={formatCompactVnd(totals?.totalVnd ?? 0, locale)}
            subtext={`${totals?.approvedCount ?? 0}/${totals?.expenseCount ?? 0} ${bi('khoản đã duyệt', 'approved')}`}
            icon={<Wallet className="size-4" />}
          />
          <KpiCard
            tone="rose"
            style={wsStagger(120)}
            className="ws-stagger"
            label={bi('Tỉ lệ khớp OCR sạch', 'Clean OCR Match Rate')}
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
              label: bi('Bảng kê GTGT (TT80)', 'VAT Ledger (TT80)'),
              count: summary?.vatRegister.length ?? 0,
              icon: <ReceiptText className="size-3.5" aria-hidden="true" />,
            },
            {
              value: 'aging',
              label: bi('Tuổi nợ AP Aging', 'AP Aging'),
              count: openPayableRows.length,
              icon: <CalendarClock className="size-3.5" aria-hidden="true" />,
            },
            {
              value: 'cashflow',
              label: bi('Dự báo dòng tiền', 'Cashflow Forecast'),
              icon: <TrendingUp className="size-3.5" aria-hidden="true" />,
            },
            {
              value: 'vendor',
              label: bi('Phân bổ theo NCC', 'Spend by Vendor'),
              count: summary?.byVendor.length ?? 0,
              icon: <Building2 className="size-3.5" aria-hidden="true" />,
            },
          ]}
          toolbar={
            tab === 'vat' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'deductible', 'pending', 'ineligible'] as const).map(opt => (
                  <Button
                    key={opt}
                    size="sm"
                    variant={eligibilityFilter === opt ? 'default' : 'outline'}
                    onClick={() => setEligibilityFilter(opt)}
                    className="h-7 px-2.5 text-xs"
                  >
                    {opt === 'all'
                      ? bi('Tất cả', 'All')
                      : opt === 'deductible'
                        ? bi('Đủ ĐK khấu trừ', 'Deductible')
                        : opt === 'pending'
                          ? bi('Chờ duyệt', 'Pending')
                          : bi('Không khấu trừ', 'Ineligible')}
                  </Button>
                ))}
              </div>
            ) : undefined
          }
        >
          <AnimatePresence mode="wait" initial={false}>
            {loading ? (
              <div key="rep-loading">
                <TableRowsSkeleton rows={5} columns={7} />
              </div>
            ) : tab === 'vat' ? (
              <motion.div
                key="rep-vat"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={VIEW_TRANSITION}
              >
                {filteredVatRows.length === 0 ? (
                  <EmptyState
                    title={bi('Chưa có hóa đơn khớp điều kiện lọc', 'No invoices match this filter')}
                    description={bi(
                      'Hãy mở rộng khoảng ngày lập (NLap) hoặc chuyển bộ lọc điều kiện khấu trừ để xem đầy đủ bảng kê.',
                      'Expand the issue date range or switch the eligibility filter to view more invoices.',
                    )}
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
                        <TableHead>{bi('Khấu trừ TT80', 'TT80 Eligibility')}</TableHead>
                        <TableHead>{bi('Trạng thái', 'Status')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredVatRows.map(row => {
                        const meta = getExpenseStatusMeta(row.expenseStatus, locale);
                        return (
                          <TableRow
                            key={row.expenseId}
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
                              <div className="whitespace-nowrap font-mono text-[12.5px] font-semibold text-foreground">
                                {row.expenseCode}
                              </div>
                              <div
                                className="max-w-[220px] truncate text-[12.5px] text-muted-foreground xl:max-w-[280px]"
                                title={
                                  row.invoiceNumber
                                    ? `${row.invoiceSeries || 'HĐ'} · ${row.invoiceNumber}`
                                    : row.expenseTitle
                                }
                              >
                                {row.invoiceNumber
                                  ? `${row.invoiceSeries || 'HĐ'} · ${row.invoiceNumber}`
                                  : row.expenseTitle}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div
                                className="max-w-[200px] truncate font-medium text-foreground xl:max-w-[260px]"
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
                              {formatVnd(row.subtotalVnd, locale)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right font-mono tabular-nums">
                              {formatVnd(row.vatAmountVnd, locale)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right font-mono font-semibold tabular-nums">
                              {formatVnd(row.totalVnd, locale)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {eligibilityBadge(row.vatEligibility)}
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
            ) : tab === 'aging' ? (
              <motion.div
                key="rep-aging"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={VIEW_TRANSITION}
                className="space-y-4 p-5"
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {(summary?.apAging ?? []).map(bucket => {
                    const meta = AGING_META[bucket.key];
                    const pct = agingTotalVnd > 0 ? Math.round((bucket.totalVnd / agingTotalVnd) * 100) : 0;
                    return (
                      <div key={bucket.key} className="rounded-xl border border-border bg-muted/20 p-4">
                        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                          <span className={cn('size-2.5 rounded-full', meta.dot)} aria-hidden="true" />
                          <span>{locale === 'en' ? meta.labelEn : meta.labelVi}</span>
                        </div>
                        <div className={cn('mt-2 font-mono text-xl font-bold tabular-nums', meta.tone)}>
                          {formatCompactVnd(bucket.totalVnd, locale)}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                          <span>
                            {bucket.count} {bi('khoản mở', 'open items')}
                          </span>
                          <span className="font-mono tabular-nums">{pct}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {agingTotalVnd > 0 && (
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                    {(summary?.apAging ?? []).map(bucket => {
                      const ratio = (bucket.totalVnd / agingTotalVnd) * 100;
                      if (ratio <= 0) return null;
                      return (
                        <div
                          key={bucket.key}
                          className={cn('h-full transition-[width] duration-300', AGING_META[bucket.key].bar)}
                          style={{ width: `${Math.max(ratio, 2)}%` }}
                          title={`${locale === 'en' ? AGING_META[bucket.key].labelEn : AGING_META[bucket.key].labelVi}: ${formatVnd(bucket.totalVnd, locale)}`}
                        />
                      );
                    })}
                  </div>
                )}

                {openPayableRows.length === 0 ? (
                  <EmptyState
                    title={bi('Không có công nợ mở trong kỳ', 'No open payables in this period')}
                    description={bi(
                      'Mọi khoản chi trong kỳ báo cáo đã được phê duyệt hoặc đóng hoàn tất.',
                      'All payables in this period have been approved or closed.',
                    )}
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{bi('Mã chi phí', 'Code')}</TableHead>
                        <TableHead>{bi('Nhà cung cấp', 'Vendor')}</TableHead>
                        <TableHead>{bi('Hạn thanh toán', 'Due Date')}</TableHead>
                        <TableHead className="text-right">{bi('Giá trị phải trả', 'Payable Total')}</TableHead>
                        <TableHead>{bi('Trạng thái', 'Status')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {openPayableRows.map(row => {
                        const meta = getExpenseStatusMeta(row.expenseStatus, locale);
                        return (
                          <TableRow
                            key={row.expenseId}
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
                            <TableCell className="whitespace-nowrap font-mono text-[13px] font-semibold">
                              {row.expenseCode}
                            </TableCell>
                            <TableCell>
                              <div className="max-w-[260px] truncate font-medium">{row.vendorName}</div>
                              <div className="max-w-[260px] truncate text-xs text-muted-foreground">
                                {row.expenseTitle}
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <DueDateIndicator dueDate={row.dueDate ?? null} completed={false} />
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right font-mono font-semibold tabular-nums">
                              {formatVnd(row.totalVnd, locale)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <Badge variant={meta.variant}>{meta.label}</Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </motion.div>
            ) : tab === 'cashflow' ? (
              <motion.div
                key="rep-cashflow"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={VIEW_TRANSITION}
                className="space-y-4 p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="m-0 text-[15px] font-semibold text-foreground">
                      {bi('Dự báo nghĩa vụ chi theo hạn thanh toán', 'Upcoming Payables by Due Date')}
                    </h3>
                    <p className="m-0 mt-0.5 text-xs text-muted-foreground">
                      {bi(
                        'Tổng hợp toàn bộ khoản chi chưa phê duyệt theo các mốc thời hạn chi trả sắp tới.',
                        'Projects open unapproved obligations across upcoming due-date windows.',
                      )}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/35 px-3 py-1.5 text-right font-mono text-xs tabular-nums">
                    <span className="text-muted-foreground">{bi('Tổng công nợ mở: ', 'Total Open: ')}</span>
                    <strong className="text-foreground">{formatVnd(agingTotalVnd, locale)}</strong>
                  </div>
                </div>

                <div className="divide-y divide-border rounded-xl border border-border bg-background">
                  {(summary?.cashflowForecast ?? []).map(bucket => {
                    const pct = bucket.totalVnd > 0 ? Math.max(4, Math.round((bucket.totalVnd / maxCashflowVnd) * 100)) : 0;
                    const barColor =
                      bucket.key === 'overdue'
                        ? 'bg-rose'
                        : bucket.key === 'next_7d'
                          ? 'bg-amber'
                          : 'bg-primary';
                    return (
                      <div key={bucket.key} className="space-y-2 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                          <div className="flex items-center gap-2 font-medium text-foreground">
                            <span>{locale === 'en' ? bucket.labelEn : bucket.labelVi}</span>
                            <Badge variant="outline" className="font-mono text-[11px]">
                              {bucket.count} {bi('khoản', 'items')}
                            </Badge>
                          </div>
                          <span className="font-mono font-semibold tabular-nums text-foreground">
                            {formatVnd(bucket.totalVnd, locale)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn('h-full rounded-full transition-[width] duration-300', barColor)}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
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
                    title={bi('Chưa có dữ liệu nhà cung cấp trong kỳ', 'No vendor spend data in this period')}
                    description={bi(
                      'Khi có chi phí phát sinh, biểu đồ tỷ trọng chi tiêu theo từng nhà cung cấp sẽ hiển thị tại đây.',
                      'Vendor spend proportions will appear here once expenses are recorded.',
                    )}
                  />
                ) : (
                  <div className="divide-y divide-border p-5">
                    <div className="mb-4 flex items-center gap-2 text-[15px] font-semibold text-foreground">
                      <BarChart3 className="size-4 text-primary" aria-hidden="true" />
                      <span>{bi('Tỷ trọng giá trị hóa đơn theo Nhà cung cấp', 'Invoice Spend Share by Vendor')}</span>
                    </div>
                    {summary.byVendor.map(v => {
                      const pct = Math.max(4, Math.round((v.totalVnd / maxVendorSpend) * 100));
                      return (
                        <div key={v.vendorId} className="space-y-2 py-3.5 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-[14.5px] font-semibold text-foreground">{v.vendorName}</div>
                              <div className="font-mono text-[12.5px] text-muted-foreground">
                                {bi('MST', 'Tax ID')} {v.vendorTaxCode || '—'} · {v.approvedCount}/{v.expenseCount}{' '}
                                {bi('khoản đã duyệt', 'approved')}
                                {v.fraudCount > 0
                                  ? ` · ${v.fraudCount} ${bi('cảnh báo Fraud', 'Fraud alerts')}`
                                  : ''}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono text-[15px] font-bold tabular-nums text-foreground">
                                {formatVnd(v.totalVnd, locale)}
                              </div>
                              <div className="font-mono text-[12px] text-muted-foreground tabular-nums">
                                {bi('Thuế GTGT', 'VAT')}: {formatVnd(v.totalVatVnd, locale)}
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
