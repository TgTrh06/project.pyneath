import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { ExpenseRecord } from '@verune/contracts';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  RefreshCw,
  Send,
} from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi } from '../../shared/api/expenses';
import { invalidateViewCache, readViewCache, writeViewCache } from '../../shared/api/viewCache';
import {
  ActionMorphPill,
  Badge,
  Button,
  DueDateIndicator,
  EmptyState,
  ErrorMessage,
  FolderTabsCard,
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
  type ActionMorphStatus,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { useI18n } from '../../shared/i18n';
import { formatVnd } from '../../shared/lib/format';
import { getExpenseStatusMeta } from './expenseStatus';

type QueueTab = 'all' | 'attention' | 'ready' | 'proposed';

function wsStagger(ms: number): CSSProperties {
  return { '--stagger-delay': `${ms}ms` } as CSSProperties;
}

export function ReviewQueuePage({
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
  const cached = readViewCache<ExpenseRecord[]>(cacheOwner, 'review-queue');
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(cached ?? []);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<QueueTab>('all');
  const [proposeStatus, setProposeStatus] = useState<Record<string, ActionMorphStatus>>({});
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
        const res = await expensesApi.listExpenses();
        setExpenses(res.expenses);
        writeViewCache(cacheOwner, 'review-queue', res.expenses);
      } catch (err) {
        const msg = (err as Error).message || 'Không thể tải hàng đợi rà soát.';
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
    void load(Boolean(readViewCache(cacheOwner, 'review-queue')));
  }, [cacheOwner, load]);

  const buckets = useMemo(() => {
    const attention = expenses.filter(e => e.status === 'mismatch' || e.status === 'failed');
    const ready = expenses.filter(e => e.status === 'matched');
    const proposed = expenses.filter(e => e.status === 'proposed');
    const all = [...attention, ...ready, ...proposed];
    return { all, attention, ready, proposed };
  }, [expenses]);

  const visible = buckets[tab];

  const handleQuickPropose = async (expense: ExpenseRecord) => {
    setProposeStatus(prev => ({ ...prev, [expense.id]: 'loading' }));
    try {
      await expensesApi.propose(expense.id);
      invalidateViewCache(cacheOwner);
      setProposeStatus(prev => ({ ...prev, [expense.id]: 'success' }));
      onNotice(`Đã đề xuất phê duyệt hồ sơ ${expense.code}.`);
      timersRef.current.push(
        window.setTimeout(() => {
          void load(true);
          setProposeStatus(prev => ({ ...prev, [expense.id]: 'idle' }));
        }, 800),
      );
    } catch (err) {
      setProposeStatus(prev => ({ ...prev, [expense.id]: 'error' }));
      onNotice((err as Error).message || 'Không thể gửi đề xuất phê duyệt.');
      timersRef.current.push(
        window.setTimeout(() => setProposeStatus(prev => ({ ...prev, [expense.id]: 'idle' })), 1800),
      );
    }
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="fileCheck"
        title={bi('Hàng đợi rà soát & đối chiếu', 'Review & Reconciliation Queue')}
        subtitle={bi(
          'Tập trung toàn bộ hồ sơ lệch số liệu, lỗi OCR và hồ sơ khớp sẵn sàng đề xuất duyệt',
          'Central queue for amount variances, OCR errors and matched invoices ready for approval',
        )}
        badge={
          <Badge variant="chestnut">
            {buckets.all.length} {bi('hồ sơ cần xử lý', 'pending items')}
          </Badge>
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => void load(expenses.length > 0)} loading={loading || refreshing}>
            {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
            <span>{bi('Làm mới', 'Refresh')}</span>
          </Button>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {/* 3 Priority KPI Tiles */}
        <div className="grid gap-3 sm:grid-cols-3">
          <KpiCard
            tone="primary"
            style={wsStagger(0)}
            className="ws-stagger"
            label={bi('Khớp chuẩn · Chờ đề xuất', 'Matched · Ready to Propose')}
            value={buckets.ready.length}
            subtext={bi(
              'Có thể gửi đề xuất phê duyệt 1 chạm tới Quản trị viên',
              'Submit 1-click payout proposals to Admin',
            )}
            icon={<CheckCircle2 className="size-4" />}
            onClick={() => setTab('ready')}
          />

          <KpiCard
            tone="indigo"
            style={wsStagger(40)}
            className="ws-stagger"
            label={bi('Đã đề xuất · Chờ duyệt', 'Proposed · Pending Approval')}
            value={buckets.proposed.length}
            subtext={
              session.role === 'admin'
                ? bi('Sẵn sàng phê duyệt hoặc yêu cầu nộp lại', 'Ready to approve or request resubmission')
                : bi('Đang chờ Quản trị viên xác nhận', 'Awaiting Admin sign-off')
            }
            icon={<Clock className="size-4" />}
            onClick={() => setTab('proposed')}
          />

          <KpiCard
            tone="rose"
            style={wsStagger(80)}
            className="ws-stagger"
            label={bi('Cần kiểm tra lệch / lỗi OCR', 'Mismatch / OCR Error')}
            value={buckets.attention.length}
            subtext={bi(
              'Hồ sơ phát hiện chênh lệch 8 trường hoặc lỗi trích xuất',
              'Invoices with 8-field variances or extraction errors',
            )}
            icon={<AlertTriangle className="size-4" />}
            onClick={() => setTab('attention')}
          />
        </div>

        {/* Connected Folder-Tabs + Actionable Queue Table */}
        <FolderTabsCard<QueueTab>
          ariaLabel={bi('Phân nhóm hàng đợi rà soát', 'Filter review queue')}
          value={tab}
          onChange={setTab}
          items={[
            { value: 'all', label: bi('Tất cả', 'All'), count: buckets.all.length },
            { value: 'attention', label: bi('Lệch & Lỗi OCR', 'Mismatch & Error'), count: buckets.attention.length },
            { value: 'ready', label: bi('Sẵn sàng đề xuất', 'Ready to Propose'), count: buckets.ready.length },
            { value: 'proposed', label: bi('Chờ phê duyệt', 'Pending Approval'), count: buckets.proposed.length },
          ]}
          toolbar={
            <span className="text-[13px] text-muted-foreground">
              {bi('Hiển thị', 'Showing')}{' '}
              <strong className="font-semibold text-foreground tabular-nums">{visible.length}</strong>{' '}
              {bi('hồ sơ ưu tiên', 'priority records')}
            </span>
          }
        >
          {loading ? (
            <TableRowsSkeleton rows={5} columns={5} />
          ) : visible.length === 0 ? (
            <EmptyState
              title="Hàng đợi rà soát đang sạch sẽ"
              description="Không còn hồ sơ nào ở nhóm này cần xử lý. Mọi hóa đơn khớp hoặc mới tải lên sẽ tự động xuất hiện tại đây."
              action={
                <Button variant="outline" size="sm" onClick={() => onNavigate('expenses')}>
                  <ClipboardCheck className="size-4" aria-hidden="true" />
                  <span>Xem toàn bộ chi phí</span>
                </Button>
              }
            />
          ) : (
            <Table embedded>
            <TableHeader>
              <TableRow>
                <TableHead>{bi('Hồ sơ chi phí', 'Expense')}</TableHead>
                <TableHead>{bi('Nhà cung cấp', 'Vendor')}</TableHead>
                <TableHead className="text-right">{bi('Giá trị dự kiến', 'Expected Total')}</TableHead>
                <TableHead>{bi('Hạn xử lý', 'Due Date')}</TableHead>
                <TableHead>{bi('Trạng thái', 'Status')}</TableHead>
                <TableHead className="text-right">{bi('Hành động', 'Actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map(exp => {
                const meta = getExpenseStatusMeta(exp.status, locale);
                const canQuickPropose = exp.status === 'matched';
                return (
                  <TableRow
                    key={exp.id}
                    onClick={() => onNavigate(`expenses/${exp.id}`)}
                    className="group cursor-pointer"
                  >
                    <TableCell>
                      <div className="whitespace-nowrap font-mono text-[12.5px] font-semibold text-foreground">
                        {exp.code}
                      </div>
                      <div
                        className="mt-0.5 max-w-[300px] truncate font-medium text-foreground xl:max-w-[420px] 2xl:max-w-[520px]"
                        title={exp.title}
                      >
                        {exp.title}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div
                        className="max-w-[240px] truncate font-medium text-foreground xl:max-w-[340px]"
                        title={exp.vendorName ?? '—'}
                      >
                        {exp.vendorName ?? '—'}
                      </div>
                      {exp.vendorTaxCode && (
                        <div className="whitespace-nowrap font-mono text-[12px] text-muted-foreground">
                          {bi('MST', 'Tax ID')} {exp.vendorTaxCode}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-mono font-semibold tabular-nums">
                      {formatVnd(exp.expectedTotalVnd, locale)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <DueDateIndicator dueDate={exp.dueDate} completed={exp.status === 'approved'} emptyLabel="—" />
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right" onClick={e => e.stopPropagation()}>
                      <div className="inline-flex items-center justify-end gap-2">
                        {canQuickPropose && (
                          <ActionMorphPill
                            size="sm"
                            status={proposeStatus[exp.id] ?? 'idle'}
                            idleLabel={bi('Đề xuất duyệt', 'Propose')}
                            loadingLabel={bi('Đang gửi…', 'Submitting…')}
                            successLabel={bi('Đã đề xuất', 'Proposed')}
                            idleIcon={<Send className="size-3.5" aria-hidden="true" />}
                            onClick={() => void handleQuickPropose(exp)}
                          />
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onNavigate(`expenses/${exp.id}`)}
                          className="gap-1"
                        >
                          <span>{bi('Đối chiếu', 'Review')}</span>
                          <ArrowRight
                            className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </Button>
                      </div>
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
