import {SmartUploadView} from '../../shared/components/reconciliation/SmartUploadView';
import type {ReconciliationBundleSummary} from '@verune/contracts';
export function VendorUploadPage(props:{resubmitParent:ReconciliationBundleSummary|null;onClearResubmit:()=>void;onBundleCreated?:(id:string)=>void;onUploaded:(id:string)=>void;onNotice:(text:string)=>void}){return <SmartUploadView {...props}/>;}
