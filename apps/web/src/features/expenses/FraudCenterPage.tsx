import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { FraudAlertsResponse, FraudSeverity, WatchlistEntry } from '@verune/contracts';
import {
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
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
import { formatDateTimeVi, formatVnd, FRAUD_SEVERITY_META } from '../../shared/lib/format';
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
    if (tab === 'all' || tab === 'watchlist') return alerts.items;
    return alerts.items.filter(item => item.highestSeverity === tab);
  }, [alerts.items, tab]);

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="shield"
        title="Trung tâm Fraud Shield & Rủi ro"
        subtitle="Giám sát 7 luật chống gian lận hóa đơn (chữ ký số, trùng lặp SHA-256, công thức VAT, MST Watchlist)"
        badge={
          <Badge variant={alerts.counts.total > 0 ? 'destructive' : 'success'}>
            {alerts.counts.total > 0 ? `${alerts.counts.total} hồ sơ cảnh báo` : 'Không phát hiện rủi ro'}
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2">
            {session.role === 'admin' && (
              <Button variant="outline" size="sm" onClick={() => onNavigate('vendors/watchlist')}>
                <span>Quản lý Watchlist MST</span>
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => void load(true)} loading={loading || refreshing}>
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>Làm mới</span>
            </Button>
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {/* 4 Severity KPI Cards */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            tone="primary"
            style={wsStagger(0)}
            className="ws-stagger"
            label="MST trong Watchlist"
            value={watchlist.length}
            subtext="Danh sách MST giám sát tự động"
            icon={<ShieldAlert className="size-4" />}
            onClick={() => setTab('watchlist')}
          />
          <KpiCard
            tone="indigo"
            style={wsStagger(40)}
            className="ws-stagger"
            label="Trung bình / Thấp"
            value={alerts.counts.medium + alerts.counts.low}
            subtext="Cần kiểm tra bổ sung từ Kế toán"
            icon={<ShieldAlert className="size-4" />}
            onClick={() => setTab('medium')}
          />
          <KpiCard
            tone="amber"
            style={wsStagger(80)}
            className="ws-stagger"
            label="Mức cao (High)"
            value={alerts.counts.high}
            subtext="Sai lệch lớn hoặc bất thường chứng từ"
            icon={<ShieldAlert className="size-4" />}
            onClick={() => setTab('high')}
          />
          <KpiCard
            tone="rose"
            style={wsStagger(120)}
            className="ws-stagger"
            label="Nghiêm trọng (Critical)"
            value={alerts.counts.critical}
            subtext="Trùng hóa đơn / Watchlist / Sai MST"
            icon={<ShieldAlert className="size-4" />}
            onClick={() => setTab('critical')}
          />
        </div>

        <SlidingTabs<FraudTab>
          ariaLabel="Lọc mức độ cảnh báo Fraud Shield"
          value={tab}
          onChange={setTab}
          items={[
            { value: 'all', label: 'Tất cả cảnh báo', count: alerts.counts.total },
            { value: 'critical', label: 'Nghiêm trọng', count: alerts.counts.critical },
            { value: 'high', label: 'Mức cao', count: alerts.counts.high },
            { value: 'medium', label: 'Trung bình', count: alerts.counts.medium },
            { value: 'watchlist', label: 'Watchlist MST', count: watchlist.length },
          ]}
        />

        <AnimatePresence mode="wait" initial={false}>
          {tab === 'watchlist' ? (
            <motion.div
              key="fraud-watchlist-panel"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={VIEW_TRANSITION}
            >
              {watchlist.length === 0 ? (
                <Card>
                  <EmptyState
                    title="Danh sách Watchlist MST đang trống"
                    description="Khi Quản trị viên thêm MST rủi ro vào Watchlist, mọi hóa đơn có MST trùng khớp sẽ bị gắn cờ ngay lập tức."
                  />
                </Card>
              ) : (
                <Table>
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
                    {watchlist.map(entry => {
                      const sev = FRAUD_SEVERITY_META[entry.riskLevel];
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
            </motion.div>
          ) : (
            <motion.div
              key={`fraud-alerts-${tab}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={VIEW_TRANSITION}
              className="space-y-3"
            >
              {loading ? (
                <Card className="overflow-hidden">
                  <TableRowsSkeleton rows={4} columns={4} />
                </Card>
              ) : filteredAlerts.length === 0 ? (
                <Card>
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
                </Card>
              ) : (
                filteredAlerts.map(item => {
                  const sev = FRAUD_SEVERITY_META[item.highestSeverity];
                  return (
                    <Card
                      key={item.invoiceId}
                      onClick={() => onNavigate(`expenses/${item.expenseId}`)}
                      className="card-interactive group cursor-pointer p-4 sm:p-5"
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
                            {item.vendorName} {item.vendorTaxCode ? `· MST ${item.vendorTaxCode}` : ''} · Tệp{' '}
                            <span className="font-mono text-foreground">{item.filename}</span> (v{item.version}) ·{' '}
                            <span className="font-mono font-semibold text-foreground">
                              {formatVnd(item.expectedTotalVnd)}
                            </span>
                          </div>
                        </div>
                        <Button variant="outline" size="sm" className="gap-1">
                          <span>Kiểm tra hồ sơ</span>
                          <ArrowRight
                            className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </Button>
                      </div>

                      <div className="mt-3.5 grid gap-2 sm:grid-cols-2">
                        {item.findings.map((flag, idx) => {
                          const fMeta = FRAUD_SEVERITY_META[flag.severity];
                          return (
                            <div
                              key={`${flag.code}-${idx}`}
                              className="flex items-start gap-2.5 rounded-xl border border-rose/25 bg-rose-soft/35 px-3.5 py-2.5 text-[13px]"
                            >
                              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose" aria-hidden="true" />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 font-semibold text-foreground">
                                  <span>{flag.titleVi}</span>
                                  <Badge variant="outline" className={`text-[11px] ${fMeta.className}`}>
                                    {flag.code}
                                  </Badge>
                                </div>
                                <p className="m-0 mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">
                                  {flag.detailVi}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </Card>
                  );
                })
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
