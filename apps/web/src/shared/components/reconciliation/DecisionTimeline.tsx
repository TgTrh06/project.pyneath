import { useEffect, useState } from 'react';
import type { AuditEvent } from '@pyneath/contracts';
import { request } from '../../api/transport';
import { ErrorMessage } from '../ui';
import { formatDateTimeVi } from '../../lib/format';
const labels: Record<string,string> = { BUNDLE_ADJUSTMENT_CREATED:'Tạo phiên bản điều chỉnh', APPROVAL_PROPOSED:'Trình duyệt', CHECKER_DECISION:'Quyết định hồ sơ', CONTEXTUAL_RETURN:'Trả về kế toán', CONTEXTUAL_RESOLVE_RETURN:'Hoàn tất bổ sung', CONTEXTUAL_REQUEST_RISK:'Yêu cầu xác minh', CONTEXTUAL_CONCLUDE_RISK:'Kết luận xác minh', DECISION_REVOKED:'Thu hồi quyết định', EXCEPTION_EVIDENCE_VERIFIED:'Xác minh căn cứ ngoại lệ', OCR_REVIEW_RECORDED:'Rà soát dữ liệu' };
export function DecisionTimeline({ bundleId, revision }: {bundleId:string;revision:string}) {
 const [events,setEvents]=useState<AuditEvent[]>([]),[error,setError]=useState('');
 useEffect(()=>{let active=true; setEvents([]);setError('');
   void request<{events:AuditEvent[]}>(`/reconciliation/bundles/${bundleId}/timeline`).then(result=>{if(active)setEvents(result.events??[])}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Chưa tải được lịch sử.')});
   return()=>{active=false};
 },[bundleId,revision]);
 return <details className="rounded-lg border border-border p-3"><summary className="cursor-pointer font-medium">Lịch sử xử lý</summary><ErrorMessage message={error}/>
 <ol className="mt-3 space-y-3">{events.map(e=><li className="border-l-2 border-border pl-3 text-sm" key={e.id}><strong>{labels[e.action]??e.action}</strong><p>{formatDateTimeVi(e.createdAt)} · {e.actorRole} · {e.actorId?.slice(0,8)??'Hệ thống'}</p>{typeof e.payload.reason==='string'&&<p className="break-words">{e.payload.reason}</p>}</li>)}</ol>
 {!error&&events.length===0&&<p className="mt-2 text-sm text-muted-foreground">Chưa có sự kiện để hiển thị.</p>}</details>;
}
