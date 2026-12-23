import { useState } from 'react';
import { CheckCircle2, Circle, ArrowRight } from 'lucide-react';
import { getOnboarding, collapseOnboarding, reviewOnboardingPolicy } from '../../shared/api/clients/onboarding';
import { useResource } from '../../shared/api/useResource';
import { Button } from '../../shared/components/ui';
import { DialogRoot, DialogContent, DialogTitle, DialogDescription } from '../../shared/components/ui/dialog';
const exceptionLabels: Record<string, string> = {
    UNIT_PRICE_MISMATCH: 'Sai lệch đơn giá',
    QTY_PO_MISMATCH: 'Sai lệch số lượng đặt hàng',
    QTY_EXCEEDS_GRN: 'Vượt số lượng thực nhận',
    TOTAL_AMOUNT_MISMATCH: 'Sai lệch tổng tiền',
};
export function OnboardingChecklist({ onNavigate }: {
    onNavigate: (hash: string) => void;
}) {
    const resource = useResource(getOnboarding);
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const data = resource.data?.onboarding;
    async function save(operation: 'review' | 'collapse') {
        if (!data || busy)
            return;
        setBusy(true);
        setError('');
        try {
            const next = operation === 'review' ? await reviewOnboardingPolicy(data.policyRevision) : await collapseOnboarding(!data.collapsed);
            resource.setData(next);
            if (operation === 'review')
                setOpen(false);
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Chưa thể lưu thiết lập.');
            await resource.reload();
        }
        finally {
            setBusy(false);
        }
    }
    if (resource.error)
        return <section aria-label="Thiết lập doanh nghiệp" className="mb-6 rounded-xl border border-border bg-card p-4">
        <p role="alert" className="text-sm">Chưa tải được tiến độ thiết lập. Công việc hiện tại vẫn tiếp tục được.</p>
        <Button type="button" variant="outline" onClick={() => void resource.reload()} className="mt-2">Thử lại tiến độ</Button>
        </section>;
    if (!data)
        return <p role="status" className="mb-4 text-xs text-muted-foreground">Đang tải tiến độ thiết lập…</p>;
    if (data.isEvaluation)
        return <aside className="mb-5 rounded-xl border border-input bg-card p-4 text-sm">
        <strong>Không gian đánh giá</strong>
        <p className="mt-1 text-xs text-muted-foreground">Dữ liệu mẫu được giữ riêng. Tiến độ này không dùng cho doanh nghiệp thật.</p>
        <a href="#register" className="mt-2 inline-block rounded underline underline-offset-4">Tìm hiểu đăng ký doanh nghiệp thật</a>
        </aside>;
    const items = [
        { key: 'organization' as const, label: 'Tạo doanh nghiệp', hint: 'Không gian doanh nghiệp đã sẵn sàng.', target: 'admin/metrics' },
        { key: 'accountant' as const, label: 'Thêm kế toán viên', hint: 'Admin vẫn có thể thực hiện toàn bộ công việc.', target: 'admin/users' },
        { key: 'vendor' as const, label: 'Thêm nhà cung cấp', hint: 'Chuẩn bị bên gửi chứng từ cho doanh nghiệp.', target: 'admin/master-data' },
        { key: 'policy' as const, label: 'Xem chính sách đối chiếu', hint: 'Đọc dung sai, ngưỡng rà soát và phạm vi ngoại lệ.', target: '' },
        { key: 'bundle' as const, label: 'Tiếp nhận bộ đầu tiên', hint: 'Nháp tải lên chưa được tính là đã tiếp nhận.', target: 'admin/upload' },
    ];
    const completed = items.filter(item => data.items[item.key]).length;
    return <section aria-label="Thiết lập doanh nghiệp" data-testid="onboarding-checklist" className="mb-6 rounded-xl border border-border bg-card p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
    <div>
    <h2 className="text-base font-semibold">{completed === 5 ? 'Doanh nghiệp đã sẵn sàng' : 'Bắt đầu với Verune'}</h2>
    <p className="mt-1 text-xs text-muted-foreground">{completed}/5 bước hoàn tất · Hướng dẫn thiết lập, không chặn công việc.</p>
    </div>
    <Button type="button" variant="outline" size="sm" disabled={busy || resource.loading} onClick={() => void save('collapse')}>{data.collapsed ? 'Tiếp tục thiết lập' : 'Để sau'}</Button>
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    {!data.collapsed && <ol className="mt-4 divide-y divide-border">{items.map(item => <li key={item.key} className="flex items-start gap-3 py-3">{data.items[item.key] ? <CheckCircle2 className="mt-1 size-4 shrink-0 text-success" aria-label="Hoàn tất"/> : <Circle className="mt-1 size-4 shrink-0 text-muted-foreground" aria-label="Chưa hoàn tất"/>}<div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{item.label}</p>
            <p className="mt-1 text-xs text-muted-foreground">{item.hint}</p>
            </div>
            <Button type="button" variant="ghost" size="sm" aria-label={item.key === 'policy' ? 'Xem chính sách đối chiếu' : item.label} disabled={busy || resource.loading} onClick={() => item.key === 'policy' ? setOpen(true) : onNavigate(item.target)}>
            <span className="sr-only">Mở</span>
            <ArrowRight className="size-4" aria-hidden="true"/>
            </Button>
            </li>)}</ol>}
    <DialogRoot open={open} onOpenChange={value => { if (!busy)
        setOpen(value); }}>
    <DialogContent onCloseAutoFocus={event => { event.preventDefault(); document.querySelector<HTMLButtonElement>('[aria-label="Xem chính sách đối chiếu"]')?.focus(); }}>
      <DialogTitle>Chính sách đối chiếu hiện hành</DialogTitle>
    <DialogDescription>Đọc các ngưỡng trước khi xác nhận đã xem. Thao tác này không sửa chính sách hoặc phê duyệt hồ sơ.</DialogDescription>
      {data.policies.map(policy => <div key={policy.id} className="rounded-lg border border-border p-3">
        <h3 className="text-sm font-semibold">{policy.name}</h3>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
        <dt>Dung sai đơn giá</dt>
        <dd>{policy.priceTolerancePct}%</dd>
        <dt>Dung sai số lượng</dt>
        <dd>{policy.qtyTolerancePct}%</dd>
        <dt>Dung sai số tiền</dt>
        <dd>{policy.amountToleranceVnd.toLocaleString('vi-VN')} ₫</dd>
        <dt>Ngưỡng OCR bắt buộc</dt>
        <dd>{policy.ocrRequiredThreshold}%</dd>
        </dl>
        <p className="mt-3 break-words text-xs text-muted-foreground">Mã ngoại lệ cho phép: {policy.exceptionCodes.map(code => exceptionLabels[code] ?? code).join(', ') || 'Không có'}</p>
        </div>)}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
    <Button type="button" disabled={busy || resource.loading} onClick={() => void save('review')}>Tôi đã xem chính sách này</Button>
    <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Đóng</Button>
    </div>
    </DialogContent>
    </DialogRoot>
  </section>;
}
