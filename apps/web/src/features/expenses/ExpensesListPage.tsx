import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { ExpenseRecord, ExpenseStatus } from '@verune/contracts';
import { Plus, ReceiptText, RefreshCw } from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi, type ExpenseVendorOption } from '../../shared/api/expenses';
import { Badge, Button, Input } from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';

const STATUS_META: Record<ExpenseStatus, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  assigned: { label: 'Chờ nộp hóa đơn', variant: 'outline' },
  processing: { label: 'Đang trích xuất', variant: 'secondary' },
  matched: { label: 'Khớp dữ liệu', variant: 'default' },
  mismatch: { label: 'Lệch dữ liệu', variant: 'destructive' },
  proposed: { label: 'Đã đề xuất duyệt', variant: 'secondary' },
  approved: { label: 'Đã phê duyệt', variant: 'default' },
  rejected: { label: 'Đã từ chối', variant: 'destructive' },
  failed: { label: 'Lỗi trích xuất', variant: 'destructive' },
};

const formatVnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

export function ExpensesListPage({
  session,
  onNavigate,
  onNotice,
}: {
  session: AuthSession;
  onNavigate: (hash: string) => void;
  onNotice: (text: string) => void;
}) {
  const isStaff = session.role === 'admin' || session.role === 'accountant';
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [vendors, setVendors] = useState<ExpenseVendorOption[]>([]);
  const [statusFilter, setStatusFilter] = useState<ExpenseStatus | ''>('');
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const [vendorId, setVendorId] = useState('');
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [subtotal, setSubtotal] = useState('10000000');
  const [vat, setVat] = useState('1000000');
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, vendorRes] = await Promise.all([
        expensesApi.listExpenses(statusFilter || undefined),
        isStaff ? expensesApi.listVendors() : Promise.resolve({ vendors: [] }),
      ]);
      setExpenses(Array.isArray(listRes?.expenses) ? listRes.expenses : []);
      const nextVendors = Array.isArray(vendorRes?.vendors) ? vendorRes.vendors : [];
      setVendors(nextVendors);
      if (!vendorId && nextVendors.length > 0) setVendorId(nextVendors[0].id);
    } catch (err) {
      onNotice((err as Error).message || 'Không thể tải danh sách chi phí.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, isStaff, onNotice, vendorId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!vendorId || !title.trim()) {
      onNotice('Vui lòng chọn nhà cung cấp và nhập tiêu đề khoản chi phí.');
      return;
    }
    setSubmitting(true);
    try {
      const sub = Math.max(0, Number.parseInt(subtotal, 10) || 0);
      const vatAmt = Math.max(0, Number.parseInt(vat, 10) || 0);
      const res = await expensesApi.createExpense({
        vendorId,
        code: code.trim() || undefined,
        title: title.trim(),
        description: description.trim(),
        currency: 'VND',
        expectedSubtotalVnd: sub,
        expectedVatVnd: vatAmt,
        expectedTotalVnd: sub + vatAmt,
        dueDate: dueDate || null,
      });
      onNotice(`Đã tạo khoản chi phí ${res.expense.code} và gửi thông báo cho nhà cung cấp.`);
      setShowCreate(false);
      setTitle('');
      setCode('');
      setDescription('');
      await load();
    } catch (err) {
      onNotice((err as Error).message || 'Không thể tạo khoản chi phí.');
    } finally {
      setSubmitting(false);
    }
  };

  const detailPrefix = session.role === 'vendor' ? 'vendor/expenses' : 'expenses';

  return (
    <section className="flex flex-1 flex-col min-w-0" aria-labelledby="expenses-heading">
      <WorkspaceHeader
        icon="receipt"
        title={isStaff ? 'Chi phí Vendor & Hóa đơn OCR' : 'Khoản chi phí được giao'}
        headingId="expenses-heading"
        badge={<Badge variant="secondary">{expenses.length} khoản</Badge>}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw size={14} className="mr-1.5" />
              Làm mới
            </Button>
            {isStaff && (
              <Button size="sm" onClick={() => setShowCreate(v => !v)} data-testid="btn-new-expense">
                <Plus size={14} className="mr-1.5" />
                Tạo chi phí
              </Button>
            )}
          </div>
        }
      />

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
        {isStaff && showCreate && (
          <form onSubmit={e => void handleCreate(e)} className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <h2 className="m-0 mb-3 text-sm font-semibold">Tạo khoản chi phí mới (giao cho Vendor)</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="grid gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Nhà cung cấp *</span>
                <select
                  value={vendorId}
                  onChange={e => setVendorId(e.target.value)}
                  className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                  required
                >
                  <option value="">— Chọn nhà cung cấp —</option>
                  {vendors.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.taxCode})
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Mã chi phí (tự sinh nếu trống)</span>
                <Input value={code} onChange={e => setCode(e.target.value)} placeholder="EXP-2026-0001" />
              </label>
              <label className="grid gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Hạn nộp hóa đơn</span>
                <Input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} />
              </label>
              <label className="grid gap-1 text-xs sm:col-span-2">
                <span className="font-medium text-muted-foreground">Tiêu đề khoản chi phí *</span>
                <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Ví dụ: Chi phí văn phòng phẩm Q4" required />
              </label>
              <label className="grid gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Ghi chú</span>
                <Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Hướng dẫn xuất hóa đơn" />
              </label>
              <label className="grid gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Tiền trước thuế dự kiến (VND)</span>
                <Input type="number" min={0} value={subtotal} onChange={e => setSubtotal(e.target.value)} />
              </label>
              <label className="grid gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Thuế GTGT dự kiến (VND)</span>
                <Input type="number" min={0} value={vat} onChange={e => setVat(e.target.value)} />
              </label>
              <div className="flex flex-col justify-end text-xs">
                <span className="text-muted-foreground">Tổng dự kiến:</span>
                <strong className="text-base text-primary">
                  {formatVnd((Number.parseInt(subtotal, 10) || 0) + (Number.parseInt(vat, 10) || 0))}
                </strong>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowCreate(false)}>
                Hủy
              </Button>
              <Button type="submit" size="sm" disabled={submitting}>
                {submitting ? 'Đang tạo...' : 'Tạo & Giao Vendor'}
              </Button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {(['', 'assigned', 'processing', 'matched', 'mismatch', 'proposed', 'approved', 'rejected', 'failed'] as const).map(st => (
            <button
              key={st || 'all'}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                statusFilter === st
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              }`}
            >
              {st ? STATUS_META[st].label : 'Tất cả'}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Mã</th>
                <th className="px-4 py-3 font-semibold">Khoản chi phí</th>
                <th className="px-4 py-3 font-semibold">Nhà cung cấp</th>
                <th className="px-4 py-3 text-right font-semibold">Tổng dự kiến</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 font-semibold">Hạn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    Đang tải dữ liệu chi phí...
                  </td>
                </tr>
              ) : expenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                    <ReceiptText size={28} className="mx-auto mb-2 opacity-40" />
                    <p className="m-0 text-sm">Chưa có khoản chi phí nào.</p>
                    {isStaff && (
                      <p className="mt-1 mb-0 text-xs">
                        Bấm &ldquo;Tạo chi phí&rdquo; để giao hóa đơn đầu tiên cho nhà cung cấp.
                      </p>
                    )}
                  </td>
                </tr>
              ) : (
                expenses.map(item => {
                  const meta = STATUS_META[item.status];
                  return (
                    <tr
                      key={item.id}
                      onClick={() => onNavigate(`${detailPrefix}/${item.id}`)}
                      className="cursor-pointer transition-colors hover:bg-muted/40"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{item.code}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{item.title}</div>
                        {item.description && (
                          <div className="truncate text-xs text-muted-foreground">{item.description}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium">{item.vendorName || item.vendorId.slice(0, 8)}</div>
                        {item.vendorTaxCode && (
                          <div className="font-mono text-muted-foreground">MST: {item.vendorTaxCode}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium">
                        {formatVnd(item.expectedTotalVnd)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{item.dueDate || '—'}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
