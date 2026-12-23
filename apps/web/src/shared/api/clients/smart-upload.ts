import type {UploadDraftView,UploadGroup,ClarificationAttachment,VersionDiff} from '@pyneath/contracts';
import {mutation,request,uploadFormData} from '../transport';
export const listUploadDrafts=()=>request<{drafts:Array<{id:string;mode:string;revision:number;expiresAt:string;updatedAt:string;expired:boolean;expiringSoon:boolean}>}>('/reconciliation/upload-drafts');
export const getUploadDraft=(id:string)=>request<{draft:UploadDraftView}>(`/reconciliation/upload-drafts/${id}`);
export const createUploadDraft=(mode:'automatic'|'manual',parentBundleId?:string)=>mutation<{draft:UploadDraftView}>('/reconciliation/upload-drafts','POST',{mode,...(parentBundleId?{parentBundleId}:{})});
export const saveUploadDraft=(id:string,expectedRevision:number,groups:UploadGroup[])=>mutation<{draft:UploadDraftView}>(`/reconciliation/upload-drafts/${id}`,'PATCH',{expectedRevision,groups});
export const uploadDraftFiles=(id:string,expectedRevision:number,files:File[])=>{const form=new FormData();form.append('expectedRevision',String(expectedRevision));files.forEach(f=>form.append('files',f));return uploadFormData<{draft:UploadDraftView}>(`/reconciliation/upload-drafts/${id}/files`,form);};
export const previewUploadDraft=(id:string,expectedRevision:number)=>mutation<{draft:UploadDraftView}>(`/reconciliation/upload-drafts/${id}/preview`,'POST',{expectedRevision});
export const confirmUploadDraft=(id:string,input:{expectedRevision:number;operationId:string;groupIds:string[]})=>mutation<{draft:UploadDraftView}>(`/reconciliation/upload-drafts/${id}/confirm`,'POST',input);
export const deleteUploadDraft=(id:string,expectedRevision:number)=>mutation<void>(`/reconciliation/upload-drafts/${id}`,'DELETE',{expectedRevision});
export const retryUploadJob=(id:string,jobId:string,expectedRevision:number)=>mutation<{draft:UploadDraftView}>(`/reconciliation/upload-drafts/${id}/jobs/${jobId}/retry`,'POST',{expectedRevision});
export const getSourceOptions=(id:string)=>request<{id:string;version:number;updatedAt:string;vendorId:string;purchaseOrderId:string|null;grnId:string|null;replacementId?:string;final:boolean;documents:Array<{id:string;filename:string;docType:string}>}>(`/reconciliation/bundles/${id}/source-options`);
export const getVersionDiff=(id:string)=>request<{diff:VersionDiff}>(`/reconciliation/bundles/${id}/version-diff`);
export const listEvidence=(id:string)=>request<{attachments:Array<ClarificationAttachment&{messageId:string}>}>(`/reconciliation/clarifications/${id}/attachments`);
export const uploadEvidence=(id:string,files:File[])=>{const form=new FormData();files.forEach(f=>form.append('files',f));return uploadFormData<{attachments:ClarificationAttachment[]}>(`/reconciliation/clarifications/${id}/attachments`,form);};
export const sendEvidence=(id:string,input:{body:string;operationId:string;attachmentIds:string[];resolve:boolean})=>mutation(`/reconciliation/clarifications/${id}/evidence-messages`,'POST',input);

export const getSharedActivity=(id:string)=>request<{entries:Array<{id:string;at:string;title:string;body:string;role:string}>;waitingOn:'history'|'vendor'|'company'|'none'}>(`/reconciliation/bundles/${id}/activity`);
