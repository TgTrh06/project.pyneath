import { useEffect, useMemo, useRef, useState } from 'react';
import { canonicalFieldKey, type ReconciliationBundleDetail, type ReviewCommand } from '@pyneath/contracts';
import { getBundle, reviewOcrFields } from '../../api/clients/reconciliation';
import { formatPct } from '../../lib/format';
import { cn } from '../../lib/cn';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, ErrorMessage, Input, Label } from '../ui';

export function OcrInlineEditorCard({ detail, confidenceThreshold, selectedFieldKey, selectedDocId, onSelectDoc, onSelectField, onUpdated, onReloadList, onNotice }: {
  detail: ReconciliationBundleDetail; confidenceThreshold: number; selectedFieldKey: string | null; selectedDocId?: string | null;
  onSelectDoc?: (id: string) => void; onSelectField?: (documentId: string, fieldKey: string) => void;
  onUpdated: (bundle: ReconciliationBundleDetail) => void; onReloadList: () => void; onNotice: (text: string) => void;
}) {
  const review = detail.smartReview;
  const documents = detail.documents.filter(d => d.docType.startsWith('invoice_') || ['po_pdf', 'grn_pdf'].includes(d.docType));
  const [localDoc, setLocalDoc] = useState(documents[0]?.id ?? '');
  const docId = documents.some(d => d.id === selectedDocId) ? selectedDocId! : localDoc;
  const [filter, setFilter] = useState<'required' | 'suggested' | 'all' | 'confirmed'>('required');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const retry = useRef<{ signature: string; command: ReviewCommand } | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const final = !!detail.replacementId || ['approved', 'rejected', 'overridden', 'uploaded', 'processing'].includes(detail.status);
  const fields = review?.fields.filter(f => f.documentId === docId) ?? [];
  const threshold = Math.max(confidenceThreshold, (review?.policy.ocrRequiredThreshold ?? 85) / 100);
  const visible = fields.filter(f => filter === 'all' || filter === 'confirmed' ? filter === 'all' || f.confirmed :
    !f.confirmed && (filter === 'required' ? f.required : !f.required && f.confidence !== null && f.confidence < threshold));
  const dirty = Object.keys(draft).length > 0;
  useEffect(() => { setDraft({}); setSelected([]); setError(''); retry.current = null; }, [detail.id, detail.version]);
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
    window.addEventListener('beforeunload', guard); return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);
  useEffect(() => {
    if (!selectedFieldKey) return;
    setFilter('all');
    const timer = window.setTimeout(() => inputs.current[canonicalFieldKey(selectedFieldKey)]?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [selectedFieldKey, docId]);
  const counts = useMemo(() => ({ required: fields.filter(f => f.required && !f.confirmed).length,
    suggested: fields.filter(f => !f.required && !f.confirmed && f.confidence !== null && f.confidence < threshold).length,
    all: fields.length, confirmed: fields.filter(f => f.confirmed).length }), [fields, threshold]);

  async function save(items: ReviewCommand['items'], group = false, recheck = false) {
    if (!review || saving || final || !docId) return;
    setSaving(true); setError('');
    const signature = JSON.stringify({ items, group, recheck, docId, updatedAt: detail.updatedAt, revision: review.policy.revision });
    const command: ReviewCommand = retry.current?.signature === signature ? retry.current.command : {
      documentId: docId, expectedUpdatedAt: detail.updatedAt, expectedPolicyRevision: review.policy.revision,
      operationId: crypto.randomUUID(), group, items, ...(recheck ? { recheck: true } : {}),
    };
    retry.current = { signature, command };
    try {
      const result = await reviewOcrFields(detail.id, command);
      setDraft(current => { const next = { ...current }; for (const item of items) delete next[`${docId}:${item.fieldKey}`]; return next; });
      setSelected([]); retry.current = null; onUpdated(result.bundle); onReloadList();
      onNotice(recheck ? 'Đã cập nhật đối chiếu theo chính sách hiện tại.' : 'Đã ghi nhận rà soát và cập nhật điều kiện trình duyệt.');
    } catch (cause) { setError(`${cause instanceof Error ? cause.message : 'Không thể lưu rà soát.'} Bản sửa đang nhập được giữ lại. Nếu hồ sơ đã thay đổi, tải lại để đối chiếu trước khi thử lại.`); }
    finally { setSaving(false); }
  }
  return <Card className="rounded-xl" data-testid="smart-review">
    <CardHeader className="pb-3">
      <div className="flex flex-wrap items-start justify-between gap-2"><CardTitle className="text-sm">Smart Review</CardTitle><Badge variant="outline">{final ? 'Chỉ xem' : `${review?.requiredRemaining ?? '—'} cần rà soát`}</Badge></div>
      <p className="text-xs leading-relaxed text-muted-foreground">Kiểm tra từng giá trị với chứng từ gốc. Xác nhận giữ nguyên dữ liệu và độ tin cậy OCR.</p>
      <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-3 text-xs">
        <div><span className="text-muted-foreground">Sàn doanh nghiệp</span><strong className="block font-mono">{review?.policy.ocrRequiredThreshold ?? 85}%</strong></div>
        <div><span className="text-muted-foreground">Tỷ lệ hiệu chỉnh</span><strong className="block font-mono" data-testid="smart-correction-rate">{review?.correctionRate == null ? 'Chưa đủ dữ liệu' : `${formatPct(review.correctionRate)} (${review.changedCount}/${review.comparableCount})`}</strong></div>
      </div>
    </CardHeader>
    <CardContent className="grid gap-3">
      {!review && <p className="text-sm text-muted-foreground">Tải lại hồ sơ để lấy danh sách rà soát từ máy chủ.</p>}
      <Label htmlFor="review-document">Tài liệu đang rà soát</Label>
      <select id="review-document" className="h-9 min-w-0 w-full rounded-md border border-border bg-background px-2 text-sm" value={docId} disabled={saving} onChange={e => { setLocalDoc(e.target.value); onSelectDoc?.(e.target.value); setSelected([]); }}>
        {documents.map(doc => <option key={doc.id} value={doc.id}>{doc.filename} · {review?.fields.filter(f => f.documentId === doc.id && f.required && !f.confirmed).length ?? '—'} cần rà</option>)}
      </select>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc trường rà soát">
        {(['required', 'suggested', 'all', 'confirmed'] as const).map(key => <Button key={key} size="sm" variant={filter === key ? 'default' : 'outline'} aria-pressed={filter === key} onClick={() => setFilter(key)}>{({ required: 'Bắt buộc', suggested: 'Gợi ý thêm', all: 'Tất cả', confirmed: 'Đã xác nhận' })[key]} · {counts[key]}</Button>)}
      </div>
      <p className="text-xs text-muted-foreground">Trường trọng yếu và trường có cảnh báo cần xác nhận riêng. Gợi ý cá nhân không chặn trình duyệt.</p>
      <form data-dirty={dirty ? 'true' : 'false'} onSubmit={e => e.preventDefault()} className="grid gap-2">
        {visible.map(field => {
          const draftKey = `${docId}:${field.fieldKey}`, value = draft[draftKey] ?? String(field.value ?? '');
          const edited = draft[draftKey] !== undefined && value !== String(field.value ?? '');
          return <div key={field.id} className={cn('grid gap-2 rounded-lg border p-3', field.required && !field.confirmed ? 'border-warning/40 bg-warning/5' : 'border-border', selectedFieldKey && canonicalFieldKey(selectedFieldKey) === field.fieldKey && 'ring-2 ring-primary')} data-testid="review-field" data-field={field.fieldKey}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor={`ocr-${field.fieldKey}`} className="text-xs">{field.label}</Label>
              <div className="flex flex-wrap gap-1"><Badge variant="outline">{field.confidence === null ? 'Chưa rõ độ tin cậy' : `${(field.confidence * 100).toFixed(2)}%`}</Badge>{field.critical && <Badge variant="outline">Trọng yếu</Badge>}{field.warning && <Badge variant="chestnut">Cảnh báo</Badge>}{field.confirmed && <Badge variant="outline">Đã xác nhận</Badge>}</div>
            </div>
            {field.fieldKey !== '$document' && <Input id={`ocr-${field.fieldKey}`} ref={el => { inputs.current[field.fieldKey] = el; }} value={value} disabled={saving || final} inputMode={typeof field.value === 'number' ? 'decimal' : undefined} onChange={e => { const nextValue = e.target.value; setDraft(current => { const next = { ...current }; if (nextValue === String(field.value ?? '')) delete next[draftKey]; else next[draftKey] = nextValue; return next; }); }} />}
            <p className="break-words text-[11px] text-muted-foreground">Gốc: {field.hasBaseline ? String(field.original) : 'Chưa đủ dữ liệu gốc để so sánh'}{field.reviewedAt ? ` · Xác nhận ${new Date(field.reviewedAt).toLocaleString('vi-VN')}` : ''}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => onSelectField?.(docId, field.fieldKey)}>Xem nguồn</Button>
              {!final && <>
                {field.groupable && !edited && !field.confirmed && <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={selected.includes(field.fieldKey)} disabled={saving} onChange={e => setSelected(current => e.target.checked ? [...current, field.fieldKey] : current.filter(k => k !== field.fieldKey))} aria-label={`Chọn ${field.label}`} />Chọn nhóm</label>}
                <Button type="button" size="sm" disabled={saving || field.confirmed && !edited} onClick={() => void save([{ fieldKey: field.fieldKey, action: edited ? 'edit' : 'confirm', ...(edited ? { value: value } : {}) }])}>{edited ? 'Lưu và xác nhận' : 'Xác nhận đúng'}</Button>
                {draft[draftKey] !== undefined && <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={() => setDraft(current => { const next = { ...current }; delete next[draftKey]; return next; })}>Bỏ bản sửa</Button>}
                {field.changed && <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={() => void save([{ fieldKey: field.fieldKey, action: 'revert' }])}>Hoàn nguyên</Button>}
              </>}
            </div>
          </div>;
        })}
        {review && visible.length === 0 && <p className="rounded-lg bg-muted/30 p-4 text-sm">Không còn trường trong bộ lọc này. Bạn có thể xem toàn bộ dữ liệu hoặc chuyển tài liệu.</p>}
      </form>
      {selected.length > 0 && <Button disabled={saving || final || selected.some(key => draft[`${docId}:${key}`] !== undefined)} onClick={() => void save(selected.map(fieldKey => ({ fieldKey, action: 'confirm' })), true)}>Xác nhận {selected.length} trường đã chọn</Button>}
      <ErrorMessage message={error} />
      {error && <Button size="sm" variant="outline" disabled={saving} onClick={async () => {
        setSaving(true);
        try { const result = await getBundle(detail.id); onUpdated(result.bundle); setError(''); onNotice('Đã tải phiên mới. Bản sửa đang nhập được giữ lại để bạn đối chiếu.'); }
        catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa thể tải lại hồ sơ.'); }
        finally { setSaving(false); }
      }}>Tải phiên mới và giữ bản sửa</Button>}
      {!final && review && <Button variant="outline" size="sm" disabled={saving || dirty} onClick={() => void save([], false, true)}>{saving ? 'Đang đối chiếu…' : 'Chạy lại đối chiếu theo chính sách hiện tại'}</Button>}
    </CardContent>
  </Card>;
}
