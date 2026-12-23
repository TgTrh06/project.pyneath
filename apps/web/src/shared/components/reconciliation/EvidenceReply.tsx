import type { ClarificationMessage } from '@pyneath/contracts';
import { formatDateTimeVi,ROLE_LABELS } from '../../lib/format';
import {useEffect,useRef,useState} from 'react';
import type {ClarificationAttachment} from '@pyneath/contracts';
import {listEvidence,sendEvidence,uploadEvidence} from '../../api/clients/smart-upload';
import {apiUrl} from '../../api/config';
import {Button,ErrorMessage,Label,Textarea} from '../ui';
export function EvidenceReply({threadId,onUpdated,internal=false,messages=[]}:{threadId:string;onUpdated:()=>void;internal?:boolean;messages?:ClarificationMessage[]}){
 const [attachments,setAttachments]=useState<Array<ClarificationAttachment&{messageId?:string}>>([]),[pending,setPending]=useState<ClarificationAttachment[]>([]),[text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const command=useRef<{signature:string;operationId:string}|null>(null);
 const load=()=>listEvidence(threadId).then(r=>setAttachments(r.attachments)).catch(e=>setError(e.message));useEffect(()=>{void load()},[threadId]);
 async function upload(files:File[]){if(!files.length||busy)return;setBusy(true);setError('');try{const result=await uploadEvidence(threadId,files);setPending(v=>[...v,...result.attachments]);}catch(e){setError(e instanceof Error?e.message:'Chưa tải được bằng chứng.')}finally{setBusy(false)}}
 async function send(resolve=false){if(busy)return;const signature=JSON.stringify([text,pending.map(f=>f.id),resolve]);const operationId=command.current?.signature===signature?command.current.operationId:crypto.randomUUID();command.current={signature,operationId};setBusy(true);setError('');try{await sendEvidence(threadId,{body:text,attachmentIds:pending.map(f=>f.id),resolve,operationId});setText('');setPending([]);command.current=null;await load();onUpdated();}catch(e){setError(e instanceof Error?e.message:'Chưa gửi được phản hồi. Nội dung được giữ lại.')}finally{setBusy(false)}}
 return <div className="mt-3 min-w-0 space-y-3 rounded-lg border border-border bg-muted/15 p-3" data-testid="evidence-reply">
 <strong className="text-sm">Bằng chứng trong trao đổi</strong><div className="space-y-2">{attachments.map(f=><div key={f.id}><a className="block break-all text-sm underline" href={`${apiUrl}/reconciliation/upload-objects/${f.id}/content`} target="_blank" rel="noreferrer">{f.filename} · {Math.ceil(f.byteSize/1024)} KiB</a><p className="mt-1 text-xs text-muted-foreground">{ROLE_LABELS[messages.find(m=>m.id===f.messageId)?.authorRole??'']??'Người tham gia'} · {formatDateTimeVi(f.createdAt)}</p></div>)}</div>
 <Label htmlFor={`evidence-text-${threadId}`}>Phản hồi kèm bằng chứng</Label><Textarea id={`evidence-text-${threadId}`} value={text} maxLength={4000} disabled={busy} onChange={e=>setText(e.target.value)}/>
 <label className="block text-sm">Đính kèm PDF, XML hoặc ảnh<input className="mt-2 block min-w-0 w-full max-w-full text-sm" type="file" multiple accept=".pdf,.xml,.png,.jpg,.jpeg" disabled={busy} aria-label="Đính kèm bằng chứng" onChange={e=>{void upload(Array.from(e.target.files??[]));e.target.value='';}}/></label>
 {pending.map(f=><div className="flex gap-2 text-sm" key={f.id}><span className="min-w-0 break-all">{f.filename}</span><Button variant="ghost" size="sm" disabled={busy} onClick={()=>setPending(v=>v.filter(x=>x.id!==f.id))}>Bỏ</Button></div>)}
 <p className="text-xs text-muted-foreground">Bằng chứng được gửi trong chủ đề này. Để thay nguồn đối chiếu, chọn Thay thế chứng từ gốc ở hồ sơ.</p><ErrorMessage message={error}/><div className="flex flex-wrap items-center justify-end gap-2"><span className="text-xs text-muted-foreground">Gửi đến {internal?'nhà cung cấp':'doanh nghiệp'}</span><Button className="h-auto min-h-9 max-w-full whitespace-normal" disabled={busy||!text.trim()} onClick={()=>void send()}>{busy?'Đang xử lý…':'Gửi phản hồi kèm bằng chứng'}</Button>{internal&&<Button className="h-auto min-h-9 max-w-full whitespace-normal" variant="outline" disabled={busy||!text.trim()} onClick={()=>void send(true)}>Gửi và đóng yêu cầu</Button>}</div>
 </div>;
}
