import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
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
  Card,
  EmptyState,
  ErrorMessage,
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
  type ActionMorphStatus,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { formatDateVi, formatVnd } from '../../shared/lib/format';
import { EXPENSE_STATUS_META } from './expenseStatus';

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
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const cached = readViewCache<ExpenseRecord[]>(cacheOwner, 'review-queue');
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(cached ?? []);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<QueueTab>('all');
  const [proposeStatus, setProposeStatus] = useState<Record<string, ActionMorphStatus>>({});
  const slow = useSlowLoading(loading, 4000);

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
      setTimeout(() => {
        void load(true);
        setProposeStatus(prev => ({ ...prev, [expense.id]: 'idle' }));
      }, 800);
    } catch (err) {
      setProposeStatus(prev => ({ ...prev, [expense.id]: 'error' }));
      onNotice((err as Error).message || 'Không thể gửi đề xuất phê duyệt.');
      setTimeout(() => setProposeStatus(prev => ({ ...prev, [expense.id]: 'idle' })), 1800);
    }
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="fileCheck"
        title="Hàng đợi rà soát & đối chiếu"
        subtitle="Tập trung toàn bộ hồ sơ lệch số liệu, lỗi OCR và hồ sơ khớp sẵn sàng đề xuất duyệt"
        badge={
          <Badge variant="chestnut">{buckets.all.length} hồ sơ cần xử lý</Badge>
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => void load(expenses.length > 0)} loading={loading || refreshing}>
            {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
            <span>Làm mới</span>
          </Button>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {/* 3 Priority KPI Tiles */}
        <div className="grid gap-3 sm:grid-cols-3">
          <Card
            style={wsStagger(0)}
            onClick={() => setTab('attention')}
            className="ws-stagger card-interactive cursor-pointer p-4"
          >
            <div className="flex items-center justify-between text-[13px] font-medium text-muted-foreground">
              <span>Cần kiểm tra lệch / lỗi OCR</span>
              <AlertTriangle className="size-4 text-rose" aria-hidden="true" />
            </div>
            <div className="mt-2 font-mono text-[26px] font-bold tracking-tight tabular-nums text-foreground">
              {buckets.attention.length}
            </div>
            <p className="m-0 mt-1 text-[12.5px] text-muted-foreground">
              Hồ sơ phát hiện chênh lệch 8 trường hoặc lỗi trích xuất
            </p>
          </Card>

          <Card
            style={wsStagger(40)}
            onClick={() => setTab('ready')}
            className="ws-stagger card-interactive cursor-pointer p-4"
          >
            <div className="flex items-center justify-between text-[13px] font-medium text-muted-foreground">
              <span>Khớp chuẩn · Chờ đề xuất</span>
              <CheckCircle2 className="size-4 text-emerald" aria-hidden="true" />
            </div>
            <div className="mt-2 font-mono text-[26px] font-bold tracking-tight tabular-nums text-foreground">
              {buckets.ready.length}
            </div>
            <p className="m-0 mt-1 text-[12.5px] text-muted-foreground">
              Có thể gửi đề xuất phê duyệt 1 chạm tới Quản trị viên
            </p>
          </Card>

          <Card
            style={wsStagger(80)}
            onClick={() => setTab('proposed')}
            className="ws-stagger card-interactive cursor-pointer p-4"
          >
            <div className="flex items-center justify-between text-[13px] font-medium text-muted-foreground">
              <span>Đã đề xuất · Chờ duyệt</span>
              <Clock className="size-4 text-pending" aria-hidden="true" />
            </div>
            <div className="mt-2 font-mono text-[26px] font-bold tracking-tight tabular-nums text-foreground">
              {buckets.proposed.length}
            </div>
            <p className="m-0 mt-1 text-[12.5px] text-muted-foreground">
              {session.role === 'admin' ? 'Sẵn sàng phê duyệt hoặc yêu cầu nộp lại' : 'Đang chờ Quản trị viên xác nhận'}
            </p>
          </Card>
        </div>

        {/* Sliding Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SlidingTabs<QueueTab>
            ariaLabel="Phân nhóm hàng đợi rà soát"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'all', label: 'Tất cả', count: buckets.all.length },
              { value: 'attention', label: 'Lệch & Lỗi OCR', count: buckets.attention.length },
              { value: 'ready', label: 'Sẵn sàng đề xuất', count: buckets.ready.length },
              { value: 'proposed', label: 'Chờ phê duyệt', count: buckets.proposed.length },
            ]}
          />
          <span className="text-[13px] text-muted-foreground">
            Hiển thị <strong className="text-foreground tabular-nums">{visible.length}</strong> hồ sơ ưu tiên
          </span>
        </div>

        {/* Actionable Queue Table */}
        {loading ? (
          <Card className="overflow-hidden">
            <TableRowsSkeleton rows={5} columns={5} />
          </Card>
        ) : visible.length === 0 ? (
          <Card>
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
          </Card>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Hồ sơ chi phí</TableHead>
                <TableHead>Nhà cung cấp</TableHead>
                <TableHead className="text-right">Giá trị dự kiến</TableHead>
                <TableHead>Hạn xử lý</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Hành động</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map(exp => {
                const meta = EXPENSE_STATUS_META[exp.status];
                const canQuickPropose = exp.status === 'matched';
                return (
                  <TableRow
                    key={exp.id}
                    onClick={() => onNavigate(`expenses/${exp.id}`)}
                    className="group cursor-pointer"
                  >
                    <TableCell>
                      <div className="font-mono text-[12.5px] font-semibold text-foreground">{exp.code}</div>
                      <div className="mt-0.5 font-medium text-foreground">{exp.title}</div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-foreground">{exp.vendorName ?? '—'}</div>
                      {exp.vendorTaxCode && (
                        <div className="font-mono text-[12px] text-muted-foreground">MST {exp.vendorTaxCode}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold tabular-nums">
                      {formatVnd(exp.expectedTotalVnd)}
                    </TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {exp.dueDate ? formatDateVi(exp.dueDate) : '—'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </TableCell>
                    <TableCell className="text-right" onClick={e => e.stopPropagation()}>
                      <div className="inline-flex items-center justify-end gap-2">
                        {canQuickPropose && (
                          <ActionMorphPill
                            size="sm"
                            status={proposeStatus[exp.id] ?? 'idle'}
                            idleLabel="Đề xuất duyệt"
                            loadingLabel="Đang gửi…"
                            successLabel="Đã đề xuất"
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
                          <span>Đối chiếu</span>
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
      </div>
    </section>
  );
}
