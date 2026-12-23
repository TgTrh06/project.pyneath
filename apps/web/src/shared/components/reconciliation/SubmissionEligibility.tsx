import { useState } from 'react';
import type { ReconciliationBundleDetail } from '@pyneath/contracts';
import { verifyExceptionEvidence } from '../../api/clients/reconciliation';
import { Button, Card, CardContent, CardHeader, CardTitle, ErrorMessage, Label, Textarea } from '../ui';

export function SubmissionEligibility({ detail, admin = false, onUpdated, onReloadList, onSelectField }: {
  detail: ReconciliationBundleDetail; admin?: boolean; onUpdated: (detail: ReconciliationBundleDetail) => void;
  onReloadList: () => void; onSelectField: (documentId: string, fieldKey: string) => void;
}) {
  const [expanded, setExpanded] = useState(false), [reason, setReason] = useState('');
  const [documents, setDocuments] = useState<string[]>([]), [messages, setMessages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const eligibility = detail.eligibility;
  if (!eligibility || detail.replacementId || ['approved', 'rejected', 'overridden'].includes(detail.status)) return null;
  const blockers = expanded ? eligibility.blockers : eligibility.blockers.slice(0, 4);
  const proof = detail.smartReview?.exceptionEvidence;
  async function verify() {
    if (!detail.smartReview || busy) return;
    setBusy(true); setError('');
    try {
      const result = await verifyExceptionEvidence(detail.id, { reason: reason.trim(), documentIds: documents, messageIds: messages,
        expectedUpdatedAt: detail.updatedAt, expectedPolicyRevision: detail.smartReview.policy.revision });
      onUpdated(result.bundle); onReloadList(); setReason(''); setDocuments([]); setMessages([]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa thể xác minh căn cứ.'); }
    finally { setBusy(false); }
  }
  return <Card className="rounded-xl" data-testid="submission-eligibility">
    <CardHeader className="pb-2"><CardTitle className="text-sm">{detail.proposedBy && eligibility.ready ? 'Đã trình · Chờ Admin quyết định' : eligibility.normalAllowed ? 'Đủ điều kiện trình thường' : eligibility.exceptionAllowed ? 'Đủ điều kiện trình ngoại lệ' : 'Điều kiện trình duyệt'}</CardTitle></CardHeader>
    <CardContent className="grid gap-3 text-xs">
      <p className="text-muted-foreground">{detail.proposedBy ? 'Hồ sơ đã có người trình.' : 'Kết quả đối chiếu là khuyến nghị. Hồ sơ chỉ vào Chờ duyệt sau thao tác trình thành công.'}</p>
      <ul className="grid gap-2" aria-label="Điều kiện còn thiếu">{blockers.map((blocker, index) => <li key={`${blocker.code}:${index}`} className="rounded-md bg-muted/35 px-3 py-2">{blocker.message}{blocker.documentId && blocker.fieldId && <Button variant="ghost" size="sm" onClick={() => { const field = detail.smartReview?.fields.find(f => f.id === blocker.fieldId); if (field) onSelectField(field.documentId, field.fieldKey); }}>Mở trường</Button>}</li>)}</ul>
      {eligibility.blockers.length > 4 && <Button variant="ghost" size="sm" onClick={() => setExpanded(!expanded)}>{expanded ? 'Thu gọn' : `Xem đủ ${eligibility.blockers.length} điều kiện`}</Button>}
      {proof && <div className="grid gap-1 rounded-md border border-border p-3"><strong>Căn cứ ngoại lệ đã xác minh</strong><p className="break-words">{proof.reason}</p><p className="text-muted-foreground">{proof.documentIds.length} tài liệu · {proof.messageIds.length} trao đổi · {new Date(proof.verifiedAt).toLocaleString('vi-VN')}</p></div>}
      {eligibility.exceptionCandidate && !eligibility.exceptionAllowed && (admin ? <form className="grid gap-3 border-t border-border pt-3" onSubmit={e => { e.preventDefault(); void verify(); }}>
        <strong>Xác minh căn cứ ngoại lệ</strong>
        <Label htmlFor="exception-reason">Lý do chấp nhận sai lệch</Label>
        <Textarea id="exception-reason" value={reason} onChange={e => setReason(e.target.value)} minLength={5} maxLength={2000} required disabled={busy} />
        <fieldset className="grid gap-2"><legend className="mb-2 font-medium">Tài liệu làm căn cứ</legend>{detail.documents.filter(d => d.extractionStatus === 'extracted').map(doc => <label className="flex items-start gap-2" key={doc.id}><input type="checkbox" disabled={busy} checked={documents.includes(doc.id)} onChange={e => setDocuments(current => e.target.checked ? [...current, doc.id] : current.filter(id => id !== doc.id))} />{doc.filename}</label>)}</fieldset>
        {detail.clarifications.filter(t => t.status === 'resolved').some(t => t.messages.length) && <fieldset className="grid gap-2"><legend className="mb-2 font-medium">Trao đổi đã giải quyết</legend>{detail.clarifications.filter(t => t.status === 'resolved').flatMap(t => t.messages).map(message => <label className="flex items-start gap-2" key={message.id}><input type="checkbox" disabled={busy} checked={messages.includes(message.id)} onChange={e => setMessages(current => e.target.checked ? [...current, message.id] : current.filter(id => id !== message.id))} /><span className="line-clamp-3">{message.body}</span></label>)}</fieldset>}
        <p className="text-muted-foreground">Xác minh căn cứ và quyết định phê duyệt là hai thao tác riêng, đều được ghi vào lịch sử hồ sơ.</p>
        <ErrorMessage message={error} />
        <Button size="sm" type="submit" disabled={busy || reason.trim().length < 5 || documents.length + messages.length === 0}>{busy ? 'Đang xác minh…' : 'Xác minh căn cứ'}</Button>
      </form> : <p className="rounded-md bg-muted p-3">Sai lệch thuộc chính sách ngoại lệ. Cần Admin xác minh căn cứ trước khi trình.</p>)}
    </CardContent>
  </Card>;
}
