import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { ExpenseRecord, ExpenseStatus, VendorRecord } from '@verune/contracts';
import { Plus, RefreshCw, Search } from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi } from '../../shared/api/expenses';
import { Badge, Button, Dialog, ErrorMessage, Input, Label } from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { cn } from '../../shared/lib/cn';
import { formatDateVi, formatVnd } from '../../shared/lib/format';
import { EXPENSE_STATUS_META } from './expenseStatus';

const STATUS_FILTERS: Array<{ value: ExpenseStatus | 'all'; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'assigned', label: 'Chờ nộp' },
  { value: 'processing', label: 'Đang OCR' },
  { value: 'matched', label: 'Khớp' },
  { value: 'mismatch', label: 'Lệch' },
  { value: 'proposed', label: 'Chờ duyệt' },
  { value: 'approved', label: 'Đã duyệt' },
  { value: 'rejected', label: 'Từ chối' },
];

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
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<ExpenseStatus | 'all'>('all');
  const [search, setSearch] = useState('');

  // Create expense modal state
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [expectedSubtotal, setExpectedSubtotal] = useState('10000000');
  const [expectedVat, setExpectedVat] = useState('1000000');
  const [expectedTotal, setExpectedTotal] = useState('11000000');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [expRes, vendorRes] = await Promise.all([
        expensesApi.listExpenses(),
        isStaff ? expensesApi.listVendors().catch(() => ({ vendors: [] })) : Promise.resolve({ vendors: [] }),
      ]);
      setExpenses(expRes.expenses);
      setVendors(vendorRes.vendors);
      if (vendorRes.vendors.length > 0 && !vendorId) {
        setVendorId(vendorRes.vendors[0].id);
      }
    } catch (err) {
      const msg = (err as Error).message || 'Không thể tải danh sách chi phí.';
      setError(msg);
      onNotice(msg);
    } finally {
      setLoading(false);
    }
  }, [isStaff, onNotice, vendorId]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter(item => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        (item.vendorName ?? '').toLowerCase().includes(q) ||
        (item.vendorTaxCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [expenses, statusFilter, search]);

  const handleSubtotalChange = (val: string) => {
    setExpectedSubtotal(val);
    const sub = Number.parseInt(val, 10) || 0;
    const vat = Math.round(sub * 0.1);
    setExpectedVat(String(vat));
    setExpectedTotal(String(sub + vat));
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !vendorId) {
      onNotice('Vui lòng nhập tiêu đề chi phí và chọn nhà cung cấp.');
      return;
    }
    setSaving(true);
    try {
      const res = await expensesApi.createExpense({
        title: title.trim(),
        description: description.trim(),
        currency: 'VND',
        vendorId,
        expectedSubtotalVnd: Math.max(0, Number.parseInt(expectedSubtotal, 10) || 0),
        expectedVatVnd: Math.max(0, Number.parseInt(expectedVat, 10) || 0),
        expectedTotalVnd: Math.max(1, Number.parseInt(expectedTotal, 10) || 0),
      });
      setCreatingOpen(false);
      setTitle('');
      setDescription('');
      onNotice(`Đã tạo khoản chi phí ${res.expense.code}.`);
      onNavigate(`expenses/${res.expense.id}`);
    } catch (err) {
      onNotice((err as Error).message || 'Không thể tạo khoản chi phí.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="receipt"
        title={isStaff ? 'Chi phí & Hóa đơn' : 'Hóa đơn của nhà cung cấp'}
        subtitle={
          isStaff
            ? 'Theo dõi khoản chi, trích xuất 8 trường hóa đơn tự động và phê duyệt nội bộ'
            : 'Nộp hóa đơn điện tử (XML/PDF/ảnh) và theo dõi tiến độ đối chiếu'
        }
        badge={
          <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
            {filtered.length}
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>Làm mới</span>
            </Button>
            {isStaff && (
              <Button size="sm" onClick={() => setCreatingOpen(true)} data-testid="create-expense-btn">
                <Plus className="size-3.5" aria-hidden="true" />
                <span>Tạo khoản chi</span>
              </Button>
            )}
          </div>
        }
      />

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 sm:px-6">
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {/* Search + Mainline Filter Pills */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Lọc trạng thái chi phí">
            {STATUS_FILTERS.map(f => {
              const active = statusFilter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(f.value)}
                  className={cn(
                    'h-8 cursor-pointer rounded-md px-2.5 text-xs font-medium transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border bg-card text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="w-full sm:w-64">
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Tìm mã, tiêu đề, NCC, MST…"
              startIcon={<Search className="size-3.5" aria-hidden="true" />}
              className="h-8 text-xs"
            />
          </div>
        </div>

        {/* Dense Mainline Table */}
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-panel">
          {loading ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">Đang tải danh sách chi phí…</div>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">
              Không tìm thấy khoản chi phí nào phù hợp.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">Mã</th>
                    <th className="px-4 py-2.5 font-medium">Khoản chi phí</th>
                    <th className="px-4 py-2.5 font-medium">Nhà cung cấp</th>
                    <th className="px-4 py-2.5 text-right font-medium">Tổng dự kiến</th>
                    <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                    <th className="px-4 py-2.5 text-right font-medium">Cập nhật</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map(item => {
                    const meta = EXPENSE_STATUS_META[item.status];
                    return (
                      <tr
                        key={item.id}
                        onClick={() => onNavigate(`expenses/${item.id}`)}
                        className="cursor-pointer transition-colors hover:bg-muted/50"
                      >
                        <td className="px-4 py-3 font-mono font-medium text-foreground">{item.code}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">{item.title}</div>
                          {item.description && (
                            <div className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">{item.description}</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-foreground">{item.vendorName || item.vendorId}</div>
                          {item.vendorTaxCode && (
                            <div className="font-mono text-[11px] text-muted-foreground">MST: {item.vendorTaxCode}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-foreground">
                          {formatVnd(item.expectedTotalVnd)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-muted-foreground tabular-nums">
                          {formatDateVi(item.updatedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {creatingOpen && (
        <Dialog
          title="Tạo khoản chi phí mới"
          description="Gán cho nhà cung cấp để họ tải hóa đơn điện tử lên hệ thống đối chiếu."
          onClose={() => setCreatingOpen(false)}
        >
          <form onSubmit={handleCreate} className="space-y-3.5">
            <div className="space-y-1">
              <Label htmlFor="exp-title" className="text-xs">
                Tiêu đề khoản chi
              </Label>
              <Input
                id="exp-title"
                placeholder="VD: Thuê hạ tầng Cloud tháng 12/2026"
                value={title}
                onChange={e => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="exp-vendor" className="text-xs">
                Nhà cung cấp
              </Label>
              <select
                id="exp-vendor"
                value={vendorId}
                onChange={e => setVendorId(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none"
                required
              >
                <option value="">— Chọn nhà cung cấp —</option>
                {vendors
                  .filter(v => v.status === 'active')
                  .map(v => (
                    <option key={v.id} value={v.id}>
                      {v.name} (MST: {v.taxCode})
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label htmlFor="exp-sub" className="text-xs">
                  Trước thuế
                </Label>
                <Input
                  id="exp-sub"
                  type="number"
                  min={0}
                  value={expectedSubtotal}
                  onChange={e => handleSubtotalChange(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="exp-vat" className="text-xs">
                  Thuế GTGT
                </Label>
                <Input
                  id="exp-vat"
                  type="number"
                  min={0}
                  value={expectedVat}
                  onChange={e => setExpectedVat(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="exp-total" className="text-xs">
                  Tổng tiền
                </Label>
                <Input
                  id="exp-total"
                  type="number"
                  min={1}
                  value={expectedTotal}
                  onChange={e => setExpectedTotal(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="exp-desc" className="text-xs">
                Ghi chú (tùy chọn)
              </Label>
              <Input
                id="exp-desc"
                placeholder="Số hợp đồng, kỳ thanh toán…"
                value={description}
                onChange={e => setDescription(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreatingOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" size="sm" loading={saving}>
                {saving ? 'Đang tạo…' : 'Tạo khoản chi'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </section>
  );
}
