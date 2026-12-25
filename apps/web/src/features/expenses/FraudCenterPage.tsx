import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { FraudAlertsResponse, FraudSeverity, WatchlistEntry } from '@verune/contracts';
import {
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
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
import { getFraudCodeLabel, getFraudFlagMessage, useI18n } from '../../shared/i18n';
import { formatDateTimeVi, formatVnd, getFraudSeverityMeta } from '../../shared/lib/format';
import { VIEW_TRANSITION } from '../../shared/lib/motion';

type FraudTab = 'all' | FraudSeverity | 'watchlist';

function wsStagger(ms: number): CSSProperties {
  return { '--stagger-delay': `${ms}ms` } as CSSProperties;
}

export function FraudCenterPage({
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
  const cached = readViewCache<{ alerts: FraudAlertsResponse; watchlist: WatchlistEntry[] }>(
    cacheOwner,
    'fraud-center',
  );
  const [alerts, setAlerts] = useState<FraudAlertsResponse>(
    cached?.alerts ?? { items: [], counts: { total: 0, critical: 0, high: 0, medium: 0, low: 0 } },
  );
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(cached?.watchlist ?? []);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<FraudTab>('all');
  const [search, setSearch] = useState('');
  const slow = useSlowLoading(loading, 4000);

  const load = useCallback(
    async (background = false) => {
      if (background) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const [alertsRes, wlRes] = await Promise.all([
          expensesApi.listFraudAlerts(),
          expensesApi.listWatchlist(),
        ]);
        setAlerts(alertsRes);
        setWatchlist(wlRes.entries);
        writeViewCache(cacheOwner, 'fraud-center', { alerts: alertsRes, watchlist: wlRes.entries });
      } catch (err) {
        const msg = (err as Error).message || 'Không thể tải dữ liệu Trung tâm Fraud Shield.';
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
    void load(Boolean(readViewCache(cacheOwner, 'fraud-center')));
  }, [cacheOwner, load]);

  const filteredAlerts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts.items.filter(item => {
      if (tab === 'medium') {
        if (item.highestSeverity !== 'medium' && item.highestSeverity !== 'low') return false;
      } else if (tab !== 'all' && tab !== 'watchlist' && item.highestSeverity !== tab) {
        return false;
      }
      if (!q) return true;
      return (
        item.expenseCode.toLowerCase().includes(q) ||
        item.expenseTitle.toLowerCase().includes(q) ||
        item.vendorName.toLowerCase().includes(q) ||
        item.vendorTaxCode.toLowerCase().includes(q) ||
        item.filename.toLowerCase().includes(q)
      );
    });
  }, [alerts.items, search, tab]);

  const filteredWatchlist = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return watchlist;
    return watchlist.filter(
      w =>
        w.taxCode.toLowerCase().includes(q) ||
        w.companyName.toLowerCase().includes(q) ||
        w.reason.toLowerCase().includes(q),
    );
  }, [search, watchlist]);

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="shield"
        title={bi('Trung tâm Fraud Shield & Rủi ro', 'Fraud Shield & Risk Center')}
        subtitle={bi(
          'Giám sát 5 luật chống gian lận hóa đơn (Watchlist MST, trùng lặp SHA-256, mod-11 MST, công thức VAT, chữ ký số XML)',
          'Monitor all 5 invoice fraud controls (Tax ID Watchlist, SHA-256 duplicates, mod-11 checksum, VAT math, XML signature)',
        )}
        badge={
          <Badge variant={alerts.counts.total > 0 ? 'destructive' : 'success'}>
            {alerts.counts.total > 0
              ? bi(`${alerts.counts.total} hồ sơ cảnh báo`, `${alerts.counts.total} flagged`)
              : bi('Không phát hiện rủi ro', 'No active alerts')}
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2">
            {session.role === 'admin' && (
              <Button variant="outline" size="sm" onClick={() => onNavigate('vendors/watchlist')}>
                <span>{bi('Quản lý Watchlist MST', 'Manage Tax Watchlist')}</span>
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => void load(true)} loading={loading || refreshing}>
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>{bi('Làm mới', 'Refresh')}</span>
            </Button>
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {/* 4 Severity KPI Cards */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            tone="primary"
            style={wsStagger(0)}
            className="ws-stagger"
            label={bi('MST trong Watchlist', 'Watchlisted Tax IDs')}
            value={watchlist.length}
            subtext={bi('Danh sách MST giám sát tự động', 'Automatically monitored Tax IDs')}
            icon={<ShieldAlert className="size-4" />}
            onClick={() => setTab('watchlist')}
          />
          <KpiCard
            tone="indigo"
            style={wsStagger(40)}
            className="ws-stagger"
            label={bi('Trung bình / Thấp', 'Medium / Low')}
            value={alerts.counts.medium + alerts.counts.low}
            subtext={bi('Cần kiểm tra bổ sung từ Kế toán', 'Requires supplemental accounting check')}
            icon={<ShieldAlert className="size-4" />}
            onClick={() => setTab('medium')}
          />
          <KpiCard
            tone="amber"
            style={wsStagger(80)}
            className="ws-stagger"
            label={bi('Mức cao (High)', 'High Severity')}
            value={alerts.counts.high}
            subtext={bi('Sai lệch lớn hoặc bất thường chứng từ', 'Major variance or invoice anomaly')}
            icon={<ShieldAlert className="size-4" />}
            onClick={() => setTab('high')}
          />
          <KpiCard
            tone="rose"
            style={wsStagger(120)}
            className="ws-stagger"
            label={bi('Nghiêm trọng (Critical)', 'Critical Alerts')}
            value={alerts.counts.critical}
            subtext={bi('Trùng hóa đơn / Watchlist / Sai MST', 'Duplicate invoice / Watchlist / Tax ID mismatch')}
            icon={<ShieldAlert className="size-4" />}
            onClick={() => setTab('critical')}
          />
        </div>

        <FolderTabsCard<FraudTab>
          ariaLabel={bi('Lọc mức độ cảnh báo Fraud Shield', 'Filter Fraud Shield alerts')}
          value={tab}
          onChange={setTab}
          items={[
            { value: 'all', label: bi('Tất cả cảnh báo', 'All Alerts'), count: alerts.counts.total },
            { value: 'critical', label: bi('Nghiêm trọng', 'Critical'), count: alerts.counts.critical },
            { value: 'high', label: bi('Mức cao', 'High'), count: alerts.counts.high },
            {
              value: 'medium',
              label: bi('Trung bình / Thấp', 'Medium / Low'),
              count: alerts.counts.medium + alerts.counts.low,
            },
            { value: 'watchlist', label: bi('Watchlist MST', 'Tax Watchlist'), count: watchlist.length },
          ]}
          toolbar={
            <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
              <span className="text-[13px] text-muted-foreground">
                {bi('Hiển thị', 'Showing')}{' '}
                <strong className="font-semibold text-foreground tabular-nums">
                  {tab === 'watchlist' ? filteredWatchlist.length : filteredAlerts.length}
                </strong>{' '}
                {tab === 'watchlist' ? bi('MST cảnh báo', 'watchlist entries') : bi('hồ sơ rủi ro', 'flagged alerts')}
              </span>
              <div className="w-full sm:w-72">
                <Input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder={bi('Tìm mã chi phí, NCC, MST…', 'Search code, vendor, tax ID…')}
                  startIcon={<Search className="size-4" aria-hidden="true" />}
                  className="h-9 text-sm"
                />
              </div>
            </div>
          }
        >
          <AnimatePresence mode="wait" initial={false}>
            {tab === 'watchlist' ? (
              <m.div
                key="fraud-watchlist-panel"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={VIEW_TRANSITION}
              >
                {filteredWatchlist.length === 0 ? (
                  <EmptyState
                    title="Danh sách Watchlist MST đang trống"
                    description="Khi Quản trị viên thêm MST rủi ro vào Watchlist, mọi hóa đơn có MST trùng khớp sẽ bị gắn cờ ngay lập tức."
                  />
                ) : (
                  <Table embedded>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Mã số thuế</TableHead>
                        <TableHead>Đơn vị</TableHead>
                        <TableHead>Mức rủi ro</TableHead>
                        <TableHead>Lý do cảnh báo</TableHead>
                        <TableHead>Ngày cập nhật</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredWatchlist.map(entry => {
                        const sev = getFraudSeverityMeta(entry.riskLevel, locale);
                        return (
                          <TableRow key={entry.id}>
                            <TableCell className="whitespace-nowrap font-mono font-semibold">{entry.taxCode}</TableCell>
                            <TableCell>
                              <div className="max-w-[240px] truncate font-medium" title={entry.companyName || undefined}>
                                {entry.companyName || '—'}
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <Badge variant="outline" className={sev.className}>
                                {sev.label}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              <div className="max-w-[320px] truncate" title={entry.reason}>
                                {entry.reason}
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap font-mono text-[12.5px] text-muted-foreground">
                              {formatDateTimeVi(entry.createdAt)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </m.div>
            ) : (
              <m.div
                key={`fraud-alerts-${tab}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={VIEW_TRANSITION}
              >
                {loading ? (
                  <TableRowsSkeleton rows={4} columns={4} />
                ) : filteredAlerts.length === 0 ? (
                  <EmptyState
                    title="Không có cảnh báo Fraud Shield ở mục này"
                    description="Toàn bộ hóa đơn hiện tại đều vượt qua các quy tắc kiểm tra rủi ro gian lận của Verune."
                    action={
                      <Button variant="outline" size="sm" onClick={() => onNavigate('expenses')}>
                        <ShieldCheck className="size-4" aria-hidden="true" />
                        <span>Xem danh sách hóa đơn</span>
                      </Button>
                    }
                  />
                ) : (
                  <div className="divide-y divide-border">
                    {filteredAlerts.map(item => {
                      const sev = getFraudSeverityMeta(item.highestSeverity, locale);
                      return (
                        <div
                          key={item.invoiceId}
                          className="group p-4 transition-colors hover:bg-muted/35 sm:p-5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="outline" className={sev.className}>
                                  {sev.label}
                                </Badge>
                                <span className="font-mono text-[13px] font-semibold text-foreground">
                                  {item.expenseCode}
                                </span>
                                <span className="text-[14px] font-semibold text-foreground">
                                  {item.expenseTitle}
                                </span>
                              </div>
                              <div className="text-[13px] text-muted-foreground">
                                {item.vendorName} {item.vendorTaxCode ? `· ${bi('MST', 'Tax ID')} ${item.vendorTaxCode}` : ''} ·{' '}
                                {bi('Tệp', 'File')}{' '}
                                <span className="font-mono text-foreground">{item.filename}</span> (v{item.version}) ·{' '}
                                <span className="font-mono font-semibold text-foreground">
                                  {formatVnd(item.expectedTotalVnd, locale)}
                                </span>
                              </div>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              className="gap-1"
                              onClick={() => onNavigate(`expenses/${item.expenseId}`)}
                            >
                              <span>{bi('Kiểm tra hồ sơ', 'Inspect record')}</span>
                              <ArrowRight
                                className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                                aria-hidden="true"
                              />
                            </Button>
                          </div>

                          <div className="mt-3.5 grid gap-2 sm:grid-cols-2">
                            {item.findings.map((flag, idx) => {
                              const fMeta = getFraudSeverityMeta(flag.severity, locale);
                              return (
                                <div
                                  key={`${flag.code}-${idx}`}
                                  className="flex items-start gap-2.5 rounded-xl border border-rose/25 bg-rose-soft/35 px-3.5 py-2.5 text-[13px]"
                                >
                                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose" aria-hidden="true" />
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-foreground">
                                      <span>{locale === 'en' ? getFraudCodeLabel(flag.code, locale) : flag.titleVi}</span>
                                      <Badge variant="outline" className={`text-[11px] ${fMeta.className}`}>
                                        {flag.code}
                                      </Badge>
                                    </div>
                                    <p className="m-0 mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">
                                      {getFraudFlagMessage(flag, locale)}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </m.div>
            )}
          </AnimatePresence>
        </FolderTabsCard>
      </div>
    </section>
  );
}
