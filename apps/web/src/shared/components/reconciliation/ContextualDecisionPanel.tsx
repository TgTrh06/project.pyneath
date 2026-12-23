import { DecisionTimeline } from './DecisionTimeline';
import { useState } from 'react';
import { findingKey, riskFingerprint, type ContextualCommand, type ReconciliationBundleDetail } from '@pyneath/contracts';
import { mutation } from '../../api/transport';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Dialog, ErrorMessage, Label, Textarea } from '../ui';
import { FRAUD_CODE_LABELS } from '../../lib/format';

export function ContextualDecisionPanel({ detail, admin = false, onUpdated, onReloadList }: {
  detail: ReconciliationBundleDetail; admin?: boolean; onUpdated: (bundle: ReconciliationBundleDetail) => void; onReloadList: () => void;
}) {
  const [revoking, setRevoking] = useState(false);
  const [action, setAction] = useState<ContextualCommand['action'] | null>(null);
  const [selectedFinding, setSelectedFinding] = useState('');
  const [reason, setReason] = useState('');
  const [messages,setMessages]=useState<string[]>([]);
  const [documents, setDocuments] = useState<string[]>([]);
  const [conclusion, setConclusion] = useState<'cleared'|'needs_evidence'|'confirmed'>('needs_evidence');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const revoked = !!detail.replacementId;
  const final = revoked || ['approved','rejected','overridden'].includes(detail.status);
  const title = action === 'return' ? 'Trả về kế toán' : action === 'resolve_return' ? 'Hoàn tất bổ sung nội bộ' : action === 'conclude_risk' ? 'Lưu kết luận xác minh' : 'Yêu cầu xác minh';
  async function submit() {
    if (busy) return;
    if (revoking) {
      setBusy(true); setError('');
      try {
        const result = await mutation<{bundle: ReconciliationBundleDetail}>(`/reconciliation/bundles/${detail.id}/revoke-decision`, 'POST', { operationId: crypto.randomUUID(), expectedUpdatedAt: detail.updatedAt, reason });
        setRevoking(false); onUpdated(result.bundle); onReloadList(); window.location.hash = `#admin/bundles/${result.bundle.id}`;
      } catch(e) { setError(e instanceof Error ? e.message : 'Không thể thu hồi quyết định.'); }
      finally { setBusy(false); }
      return;
    }
    if (!action || !detail.smartReview) return;
    setBusy(true); setError('');
    try {
      const result = await mutation<{ bundle: ReconciliationBundleDetail }>(`/reconciliation/bundles/${detail.id}/contextual-actions`, 'POST', {
        operationId: crypto.randomUUID(), expectedUpdatedAt: detail.updatedAt, expectedPolicyRevision: detail.smartReview.policy.revision,
        action, reason, documentIds: documents, ...(messages.length?{messageIds:messages}:{}), ...(action === 'conclude_risk' ? { findingKey: selectedFinding, conclusion } : {}),
      });
      onUpdated(result.bundle); onReloadList(); setAction(null); setReason(''); setDocuments([]);setMessages([]);
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được. Vui lòng tải lại trạng thái trước khi thử tiếp.'); }
    finally { setBusy(false); }
  }
  function open(next: ContextualCommand['action'], key = '') { setAction(next); setSelectedFinding(key); setReason(''); setError(''); setDocuments([]);setMessages([]); }
  return <Card data-testid="contextual-panel">
    <CardHeader><CardTitle>Xác minh và xử lý nội bộ</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      {revoked && <p role="status">{['approved','rejected','overridden'].includes(detail.status)?'Quyết định đã thu hồi.':'Hồ sơ đã có phiên nguồn mới.'} Phiên bản này được giữ để tra cứu. <a className="underline" href={`#${admin ? 'admin' : 'accountant'}/bundles/${detail.replacementId}`}>Mở phiên bản điều chỉnh</a></p>}
      {admin && final && !revoked && <Button variant="outline" onClick={() => { setRevoking(true); setReason(''); setError(''); }}>Thu hồi và tạo phiên bản điều chỉnh</Button>}
      {!final && detail.eligibility?.blockers.some(b => b.code === 'reevaluation') && <Button disabled={busy} onClick={async () => {
        if (!detail.smartReview || !detail.documents[0]) return;
        setBusy(true); setError('');
        try { const result = await mutation<{bundle: ReconciliationBundleDetail}>(`/reconciliation/bundles/${detail.id}/ocr-review`, 'POST', { documentId: detail.documents[0].id, expectedUpdatedAt: detail.updatedAt, expectedPolicyRevision: detail.smartReview.policy.revision, operationId: crypto.randomUUID(), recheck: true, group: false, items: [] }); onUpdated(result.bundle); onReloadList(); }
        catch(e) { setError(e instanceof Error ? e.message : 'Đánh giá lại chưa hoàn tất.'); } finally { setBusy(false); }
      }}>Đánh giá lại hồ sơ</Button>}
      {!action && !revoking && <ErrorMessage message={error} />}
      {detail.contextual?.returned && <div role="status" className="rounded-lg border border-border p-3"><Badge>Trả về kế toán</Badge><p className="mt-2 break-words">{detail.contextual.returned.reason}</p>
        {!final && <Button variant="outline" onClick={() => open('resolve_return')}>Hoàn tất bổ sung</Button>}</div>}
      {detail.matchResult?.fraudFindings.map(f => {
        const key = findingKey(f), verification = detail.contextual?.verifications.find(v => v.findingKey === key && detail.smartReview && v.fingerprint === riskFingerprint(detail, detail.smartReview.policy.revision,v.messageIds));
        return <div className="rounded-lg border border-border p-3 space-y-2" key={key}>
          <p className="font-medium">{FRAUD_CODE_LABELS[f.code] ?? f.code}</p>
          <p className="text-sm">{verification ? `Kết luận gần nhất · ${verification.conclusion === 'cleared' ? 'Đã làm rõ' : verification.conclusion === 'confirmed' ? 'Xác nhận có vấn đề' : 'Cần bổ sung'}` : 'Chờ xác minh'}</p>
          {verification && <p className="text-sm break-words">{verification.reason}</p>}
          {admin && !final && <Button variant="outline" onClick={() => open('conclude_risk', key)}>Xem và xác minh</Button>}
        </div>;
      })}
      {!final && <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => open('request_risk')}>Yêu cầu xác minh</Button>
        {admin && !detail.contextual?.returned && <Button variant="outline" onClick={() => open('return')}>Trả về kế toán</Button>}
      </div>}
      {detail.contextual?.requests.map((r, i) => <p className="text-sm break-words" key={`${r.at}-${i}`}>Yêu cầu xác minh · {r.reason}</p>)}
      <DecisionTimeline bundleId={detail.id} revision={detail.updatedAt} />
      {(action || revoking) && <Dialog onClose={() => { if (!busy) { setAction(null); setRevoking(false); } }} title={revoking ? 'Thu hồi và tạo phiên bản điều chỉnh' : title}>
        <div className="space-y-4">
          <p>{detail.bundleCode} · v{detail.version} · {detail.invoiceNumber ?? 'Chưa có số hóa đơn'}</p>
          {revoking && <p>Quyết định hiện tại sẽ hết hiệu lực. Phiên bản mới cần rà soát và đánh giá lại từ nguồn gốc. Không kế thừa lần trình hoặc xác minh.</p>}
          <Label htmlFor="contextual-reason">Lý do và việc cần xử lý</Label>
          <Textarea id="contextual-reason" value={reason} maxLength={2000} onChange={e => setReason(e.target.value)} />
          {action === 'conclude_risk' && <>
            <Label htmlFor="verification-conclusion">Kết luận</Label>
            <select id="verification-conclusion" className="w-full rounded border border-input bg-background p-2" value={conclusion} onChange={e => setConclusion(e.target.value as typeof conclusion)}>
              <option value="needs_evidence">Cần bổ sung căn cứ</option><option value="confirmed">Xác nhận có vấn đề</option><option value="cleared">Đã làm rõ cảnh báo</option>
            </select>
            <fieldset className="space-y-2"><legend>Căn cứ trong hồ sơ</legend>{detail.documents.filter(d => d.extractionStatus === 'extracted').map(d =>
              <label className="flex gap-2 break-all" key={d.id}><input type="checkbox" checked={documents.includes(d.id)} onChange={e => setDocuments(e.target.checked ? [...documents,d.id] : documents.filter(id => id !== d.id))} />{d.filename}</label>)}</fieldset>
            <fieldset className="space-y-2"><legend>Trao đổi và bằng chứng đã giải quyết</legend>{detail.clarifications.filter(t=>t.status==='resolved').flatMap(t=>t.messages).map(m=><label className="flex gap-2 break-words" key={m.id}><input type="checkbox" checked={messages.includes(m.id)} onChange={e=>setMessages(e.target.checked?[...messages,m.id]:messages.filter(id=>id!==m.id))}/><span className="line-clamp-3">{m.body}</span></label>)}</fieldset>
            <p className="text-sm">Lưu kết luận sẽ kiểm tra lại điều kiện. Quyết định phê duyệt được thực hiện ở bước riêng.</p>
          </>}
          <ErrorMessage message={error} />
          <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => { setAction(null); setRevoking(false); }}>Hủy</Button><Button disabled={busy || reason.trim().length < 5 || action === 'conclude_risk' && documents.length+messages.length === 0} onClick={() => void submit()}>{busy ? 'Đang lưu…' : revoking ? 'Xác nhận thu hồi' : title}</Button></div>
        </div>
      </Dialog>}
    </CardContent>
  </Card>;
}
