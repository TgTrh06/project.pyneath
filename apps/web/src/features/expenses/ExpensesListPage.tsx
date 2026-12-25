import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { ExpenseRecord, ExpenseStatus, VendorRecord } from '@verune/contracts';
import { ArrowRight, Plus, RefreshCw, Search } from 'lucide-react';
import type { AuthSession } from '../../shared/auth/auth';
import { expensesApi } from '../../shared/api/expenses';
import { invalidateViewCache, readViewCache, writeViewCache } from '../../shared/api/viewCache';
import {
  Badge,
  Button,
  CopyButton,
  Dialog,
  DueDateIndicator,
  EmptyState,
  ErrorMessage,
  FieldError,
  FolderTabsCard,
  Input,
  Label,
  SlowLoadingNotice,
  TableRowsSkeleton,
  useSlowLoading,
} from '../../shared/components/ui';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
import { useI18n } from '../../shared/i18n';
import { cn } from '../../shared/lib/cn';
import { formatDateVi, formatVnd } from '../../shared/lib/format';
import { getExpenseStatusMeta } from './expenseStatus';

const STATUS_FILTER_DEFS: Array<{ value: ExpenseStatus | 'all'; labelVi: string; labelEn: string }> = [
  { value: 'all', labelVi: 'Tất cả', labelEn: 'All' },
  { value: 'assigned', labelVi: 'Chờ nộp', labelEn: 'Awaiting' },
  { value: 'processing', labelVi: 'Đang OCR', labelEn: 'OCR' },
  { value: 'matched', labelVi: 'Khớp', labelEn: 'Matched' },
  { value: 'mismatch', labelVi: 'Lệch', labelEn: 'Mismatch' },
  { value: 'proposed', labelVi: 'Chờ duyệt', labelEn: 'Proposed' },
  { value: 'approved', labelVi: 'Đã duyệt', labelEn: 'Approved' },
  { value: 'rejected', labelVi: 'Từ chối', labelEn: 'Rejected' },
];

export function ExpensesListPage({
  session,
  initialSection,
  onNavigate,
  onNotice,
}: {
  session: AuthSession;
  initialSection?: string;
  onNavigate: (hash: string) => void;
  onNotice: (text: string) => void;
}) {
  const { locale, bi } = useI18n();
  const isStaff = session.role === 'admin' || session.role === 'accountant';
  const statusFilters = useMemo(
    () => STATUS_FILTER_DEFS.map(item => ({ value: item.value, label: locale === 'en' ? item.labelEn : item.labelVi })),
    [locale],
  );
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const cached = readViewCache<{ expenses: ExpenseRecord[]; vendors: VendorRecord[] }>(cacheOwner, 'expenses-list');
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(cached?.expenses ?? []);
  const [vendors, setVendors] = useState<VendorRecord[]>(cached?.vendors ?? []);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<ExpenseStatus | 'all'>(() => {
    if (initialSection?.startsWith('status:')) {
      const next = initialSection.slice('status:'.length) as ExpenseStatus;
      if (STATUS_FILTER_DEFS.some(item => item.value === next)) return next;
    }
    return 'all';
  });
  const [search, setSearch] = useState('');
  const slow = useSlowLoading(loading, 4000);

  // Create expense modal state
  const [creatingOpen, setCreatingOpen] = useState(() => initialSection === 'new' && isStaff);

  useEffect(() => {
    if (initialSection === 'new' && isStaff) {
      setCreatingOpen(true);
    } else if (initialSection?.startsWith('status:')) {
      const next = initialSection.slice('status:'.length) as ExpenseStatus;
      if (STATUS_FILTER_DEFS.some(item => item.value === next)) {
        setStatusFilter(next);
      }
    }
  }, [initialSection, isStaff]);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [vendorId, setVendorId] = useState(cached?.vendors[0]?.id ?? '');
  const [expectedSubtotal, setExpectedSubtotal] = useState('10000000');
  const [expectedVat, setExpectedVat] = useState('1000000');
  const [expectedTotal, setExpectedTotal] = useState('11000000');
  const [formErrors, setFormErrors] = useState<{ title?: string; vendorId?: string; total?: string }>({});

  const load = useCallback(async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [expRes, vendorRes] = await Promise.all([
        expensesApi.listExpenses(),
        isStaff ? expensesApi.listVendors().catch(() => ({ vendors: [] })) : Promise.resolve({ vendors: [] }),
      ]);
      setExpenses(expRes.expenses);
      setVendors(vendorRes.vendors);
      writeViewCache(cacheOwner, 'expenses-list', {
        expenses: expRes.expenses,
        vendors: vendorRes.vendors,
      });
      if (vendorRes.vendors.length > 0 && !vendorId) {
        setVendorId(vendorRes.vendors[0].id);
      }
    } catch (err) {
      const msg = (err as Error).message || 'Không thể tải danh sách chi phí.';
      setError(msg);
      onNotice(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [cacheOwner, isStaff, onNotice, vendorId]);

  useEffect(() => {
    void load(Boolean(readViewCache(cacheOwner, 'expenses-list')));
  }, [cacheOwner, load]);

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
    const errs: { title?: string; vendorId?: string; total?: string } = {};
    if (title.trim().length < 2) errs.title = 'Tiêu đề cần tối thiểu 2 ký tự.';
    if (!vendorId) errs.vendorId = 'Vui lòng chọn nhà cung cấp.';
    const totalNum = Number.parseInt(expectedTotal, 10) || 0;
    if (totalNum < 1) errs.total = 'Tổng tiền phải lớn hơn 0 VND.';
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const res = await expensesApi.createExpense({
        title: title.trim(),
        description: description.trim(),
        currency: 'VND',
        vendorId,
        expectedSubtotalVnd: Math.max(0, Number.parseInt(expectedSubtotal, 10) || 0),
        expectedVatVnd: Math.max(0, Number.parseInt(expectedVat, 10) || 0),
        expectedTotalVnd: totalNum,
      });
      setCreatingOpen(false);
      setTitle('');
      setDescription('');
      setFormErrors({});
      invalidateViewCache(cacheOwner);
      onNotice(`Đã tạo khoản chi phí ${res.expense.code}.`);
      onNavigate(`expenses/${res.expense.id}`);
    } catch (err) {
      onNotice((err as Error).message || 'Không thể tạo khoản chi phí.');
    } finally {
      setSaving(false);
    }
  };

  const hasFilters = statusFilter !== 'all' || search.trim().length > 0;

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <WorkspaceHeader
        icon="receipt"
        title={isStaff ? bi('Chi phí & Hóa đơn', 'Expenses & Invoices') : bi('Hóa đơn của nhà cung cấp', 'Vendor Invoices')}
        subtitle={
          isStaff
            ? bi(
                'Theo dõi khoản chi, trích xuất 8 trường hóa đơn tự động và phê duyệt nội bộ',
                'Track assigned expenses, automated 8-field OCR extraction and internal approvals',
              )
            : bi(
                'Nộp hóa đơn điện tử (XML/PDF/ảnh) và theo dõi tiến độ đối chiếu',
                'Submit e-invoices (XML/PDF/images) and monitor verification status',
              )
        }
        badge={
          <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
            {loading ? '…' : filtered.length}
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load(expenses.length > 0)} loading={loading || refreshing}>
              {!(loading || refreshing) && <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>{bi('Làm mới', 'Refresh')}</span>
            </Button>
            {isStaff && (
              <Button size="sm" onClick={() => setCreatingOpen(true)} data-testid="create-expense-btn">
                <Plus className="size-3.5" aria-hidden="true" />
                <span>{bi('Tạo khoản chi', 'New Expense')}</span>
              </Button>
            )}
          </div>
        }
      />

      <div className="page-block-enter mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8">
        <SlowLoadingNotice visible={slow} onRetry={() => void load()} />
        {error && <ErrorMessage message={error} retry={() => void load()} />}

        {/* Connected Folder-Tabs + Sleek Top Toolbar + Dense Mainline Table */}
        <FolderTabsCard<ExpenseStatus | 'all'>
          ariaLabel={bi('Lọc trạng thái chi phí', 'Filter expense status')}
          value={statusFilter}
          onChange={setStatusFilter}
          items={statusFilters}
          toolbar={
            <>
              <span className="text-[13px] text-muted-foreground">
                {bi('Hiển thị', 'Showing')}{' '}
                <strong className="font-semibold text-foreground tabular-nums">
                  {loading ? '…' : filtered.length}
                </strong>{' '}
                {bi('khoản chi phí', 'expenses')}
              </span>
              <div className="w-full sm:w-80">
                <Input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder={bi('Tìm mã, tiêu đề, NCC, MST…', 'Search code, title, vendor, tax ID…')}
                  startIcon={<Search className="size-4" aria-hidden="true" />}
                  className="h-9 text-sm"
                />
              </div>
            </>
          }
        >
          {loading ? (
            <TableRowsSkeleton rows={6} columns={7} />
          ) : filtered.length === 0 ? (
            hasFilters ? (
              <EmptyState
                title="Không tìm thấy khoản chi phù hợp"
                description="Thử xóa từ khóa tìm kiếm hoặc chọn lại trạng thái Tất cả để xem đầy đủ danh sách."
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setStatusFilter('all');
                      setSearch('');
                    }}
                  >
                    Xóa bộ lọc
                  </Button>
                }
              />
            ) : isStaff ? (
              <EmptyState
                title="Chưa có khoản chi phí nào"
                description={
                  vendors.length === 0
                    ? 'Hãy thêm ít nhất một nhà cung cấp trong danh mục trước khi tạo khoản chi đầu tiên.'
                    : 'Tạo khoản chi phí đầu tiên và gán cho nhà cung cấp để bắt đầu luồng trích xuất hóa đơn OCR.'
                }
                action={
                  vendors.length === 0 ? (
                    <Button size="sm" onClick={() => onNavigate('vendors')}>
                      Đi tới Nhà cung cấp
                    </Button>
                  ) : (
                    <Button size="sm" onClick={() => setCreatingOpen(true)}>
                      <Plus className="size-3.5" aria-hidden="true" />
                      <span>Tạo khoản chi đầu tiên</span>
                    </Button>
                  )
                }
              />
            ) : (
              <EmptyState
                title="Chưa có khoản chi nào được giao"
                description="Khi kế toán hoặc quản trị viên doanh nghiệp gán khoản chi phí mới cho bạn, hồ sơ sẽ xuất hiện ngay tại đây."
              />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[12.5px] text-muted-foreground">
                    <th className="whitespace-nowrap px-4 py-3 font-medium">{bi('Mã', 'Code')}</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">{bi('Khoản chi phí', 'Expense')}</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">{bi('Nhà cung cấp', 'Vendor')}</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">{bi('Hạn thanh toán', 'Due Date')}</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right font-medium">{bi('Tổng dự kiến', 'Expected Total')}</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">{bi('Trạng thái', 'Status')}</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right font-medium">{bi('Cập nhật', 'Updated')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map(item => {
                    const meta = getExpenseStatusMeta(item.status, locale);
                    return (
                      <tr
                        key={item.id}
                        onClick={() => onNavigate(`expenses/${item.id}`)}
                        className="group cursor-pointer transition-colors hover:bg-muted/50"
                      >
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="inline-flex items-center gap-1.5">
                            <span className="font-mono text-[13px] font-semibold text-foreground">{item.code}</span>
                            <CopyButton value={item.code} label={`${bi('Sao chép mã', 'Copy code')} ${item.code}`} compact />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div
                            className="max-w-[300px] truncate font-medium text-foreground xl:max-w-[420px] 2xl:max-w-[520px]"
                            title={item.title}
                          >
                            {item.title}
                          </div>
                          {item.description && (
                            <div
                              className="mt-0.5 max-w-[300px] truncate text-[12.5px] text-muted-foreground xl:max-w-[420px] 2xl:max-w-[520px]"
                              title={item.description}
                            >
                              {item.description}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div
                            className="max-w-[240px] truncate text-foreground xl:max-w-[340px]"
                            title={item.vendorName || item.vendorId}
                          >
                            {item.vendorName || item.vendorId}
                          </div>
                          {item.vendorTaxCode && (
                            <div className="whitespace-nowrap font-mono text-[12px] text-muted-foreground">
                              {bi('MST', 'Tax ID')}: {item.vendorTaxCode}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <DueDateIndicator dueDate={item.dueDate} completed={item.status === 'approved'} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-foreground">
                          {formatVnd(item.expectedTotalVnd, locale)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-[13px] text-muted-foreground tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            <span>{formatDateVi(item.updatedAt, locale)}</span>
                            <ArrowRight
                              className="size-3.5 opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0.5 group-hover:opacity-100"
                              aria-hidden="true"
                            />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </FolderTabsCard>
      </div>

      {creatingOpen && (
        <Dialog
          title="Tạo khoản chi phí mới"
          description="Gán cho nhà cung cấp để họ tải hóa đơn điện tử lên hệ thống đối chiếu."
          onClose={() => setCreatingOpen(false)}
        >
          <form onSubmit={handleCreate} className="space-y-3.5" noValidate>
            <div className="space-y-1">
              <Label htmlFor="exp-title" className="text-xs">
                Tiêu đề khoản chi
              </Label>
              <Input
                id="exp-title"
                placeholder="VD: Thuê hạ tầng Cloud tháng 12/2026"
                value={title}
                onChange={e => {
                  setTitle(e.target.value);
                  if (formErrors.title) setFormErrors(p => ({ ...p, title: undefined }));
                }}
                aria-invalid={Boolean(formErrors.title) || undefined}
                aria-describedby={formErrors.title ? 'exp-title-err' : undefined}
                required
              />
              <FieldError id="exp-title-err" message={formErrors.title} />
            </div>

            <div className="space-y-1">
              <Label htmlFor="exp-vendor" className="text-xs">
                Nhà cung cấp
              </Label>
              <select
                id="exp-vendor"
                value={vendorId}
                onChange={e => {
                  setVendorId(e.target.value);
                  if (formErrors.vendorId) setFormErrors(p => ({ ...p, vendorId: undefined }));
                }}
                aria-invalid={Boolean(formErrors.vendorId) || undefined}
                aria-describedby={formErrors.vendorId ? 'exp-vendor-err' : undefined}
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
              <FieldError id="exp-vendor-err" message={formErrors.vendorId} />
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
                  className="font-mono tabular-nums"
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
                  className="font-mono tabular-nums"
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
                  onChange={e => {
                    setExpectedTotal(e.target.value);
                    if (formErrors.total) setFormErrors(p => ({ ...p, total: undefined }));
                  }}
                  aria-invalid={Boolean(formErrors.total) || undefined}
                  aria-describedby={formErrors.total ? 'exp-total-err' : undefined}
                  className="font-mono tabular-nums"
                />
              </div>
            </div>
            <FieldError id="exp-total-err" message={formErrors.total} />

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
