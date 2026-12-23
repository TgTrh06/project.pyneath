import { useEffect, useState } from 'react';
import type { VersionDiff } from '@pyneath/contracts';
import { getVersionDiff } from '../../api/clients/smart-upload';
import { apiUrl } from '../../api/config';
import { Badge, Button, Dialog, ErrorMessage } from '../ui';

const labels: Record<string, string> = {
  invoiceNumber: 'Số hóa đơn', vendorTaxCode: 'Mã số thuế', invoiceTotalVnd: 'Tổng hóa đơn',
  description: 'Diễn giải', unit: 'Đơn vị', quantity: 'Số lượng', unitPriceVnd: 'Đơn giá', lineTotalVnd: 'Thành tiền',
};
const lineFields = ['description', 'unit', 'quantity', 'unitPriceVnd', 'lineTotalVnd'];
function show(value: unknown) {
  return value === null || value === undefined ? '—' : typeof value === 'number' ? value.toLocaleString('vi-VN') : String(value);
}
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}
function Change({ name, before, after }: { name: string; before: unknown; after: unknown }) {
  const changed = before !== after;
  return <div className="rounded-lg border border-border p-3 text-sm">
    <div className="flex flex-wrap justify-between gap-2"><strong>{labels[name] ?? name}</strong><Badge variant={changed ? 'chestnut' : 'secondary'}>{changed ? 'Đã đổi' : 'Giữ nguyên'}</Badge></div>
    <dl className="mt-2 grid gap-3 sm:grid-cols-2">
      <div className="min-w-0"><dt className="text-muted-foreground">Trước</dt><dd className="break-words tabular-nums">{show(before)}</dd></div>
      <div className="min-w-0"><dt className="text-muted-foreground">Sau</dt><dd className="break-words tabular-nums">{show(after)}</dd></div>
    </dl>
    {changed && typeof before === 'number' && typeof after === 'number' && <p className="mt-2 text-muted-foreground">Chênh lệch: {after > before ? '+' : ''}{show(after - before)}{name.endsWith('Vnd') ? ' ₫' : ''}</p>}
  </div>;
}
export function VersionComparison({ bundleId, parentId }: { bundleId: string; parentId: string | null }) {
  const [open, setOpen] = useState(false), [diff, setDiff] = useState<VersionDiff | null>(null), [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    let active = true; setDiff(null); setError('');
    void getVersionDiff(bundleId).then(r => { if (active) setDiff(r.diff); }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [open, bundleId]);
  if (!parentId) return null;
  const sourceLink = (id: string, label: string) => <a className="break-all underline" href={`${apiUrl}/reconciliation/documents/${id}/content`} target="_blank" rel="noreferrer">{label}</a>;
  return <>
    <Button variant="outline" className="mb-3" onClick={() => setOpen(true)}>So sánh với phiên trước</Button>
    {open && <Dialog title={diff ? `So sánh v${diff.previousVersion} → v${diff.currentVersion}` : 'So sánh phiên bản'} onClose={() => setOpen(false)} contentClassName="w-[min(900px,calc(100%-2rem))]">
      <div className="space-y-5">
        <ErrorMessage message={error} />
        {!diff && !error && <p>Đang tải hai phiên bản…</p>}
        {diff && <>
          {diff.processing && <p role="status">Phiên mới đang đối chiếu. Kết quả trước thuộc phiên cũ.</p>}
          <section className="space-y-3" aria-label="Thay đổi nguồn chứng từ">
            <h3 className="font-semibold">Nguồn chứng từ</h3>
            <p className="text-sm text-muted-foreground">{diff.sources.filter(s => s.change === 'replaced').length} thay · {diff.sources.filter(s => s.change === 'retained').length} giữ · {diff.sources.filter(s => s.change === 'added').length} bổ sung · {diff.sources.filter(s => s.change === 'removed').length} bỏ</p>
            {diff.sources.map((source, index) => <div className="rounded-lg border border-border p-3 text-sm" key={index}>
              <Badge variant="secondary">{{ retained: 'Giữ lại', replaced: 'Thay thế', added: 'Bổ sung', removed: 'Đã bỏ' }[source.change]}</Badge>
              <div className="mt-2 grid gap-3 sm:grid-cols-2"><div className="min-w-0"><p className="text-muted-foreground">Trước</p>{source.previousDocumentId ? sourceLink(source.previousDocumentId, source.previousFilename ?? source.filename) : '—'}</div><div className="min-w-0"><p className="text-muted-foreground">Sau</p>{source.documentId ? sourceLink(source.documentId, source.filename) : '—'}</div></div>
            </div>)}
          </section>
          <section className="space-y-3" aria-label="Thay đổi thông tin hóa đơn"><h3 className="font-semibold">Thông tin hóa đơn</h3>{diff.fields.map(f => <Change key={f.key} name={f.key} before={f.before} after={f.after} />)}</section>
          <section className="space-y-3" aria-label="Thay đổi dòng hàng"><h3 className="font-semibold">Dòng hàng</h3>
            <p className="text-sm text-muted-foreground">Chỉ ghép khi xác định được cùng dòng PO và đơn vị. Các dòng chưa chắc chắn được giữ riêng để kiểm tra.</p>
            {diff.lines.map((line, index) => <div className="space-y-2 rounded-xl border border-border p-3" key={index}>
              <p className="text-sm font-medium">{line.confidence === 'exact' ? 'Cùng dòng tham chiếu PO' : line.before && line.after ? 'Chưa xác định được cặp dòng' : line.before ? 'Chỉ có ở phiên trước · chưa ghép cặp' : 'Chỉ có ở phiên mới · chưa ghép cặp'}</p>
              {lineFields.map(key => <Change key={key} name={key} before={record(line.before)[key] ?? null} after={record(line.after)[key] ?? null} />)}
            </div>)}
          </section>
        </>}
      </div>
    </Dialog>}
  </>;
}
