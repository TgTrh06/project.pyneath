import {SmartUploadView} from './SmartUploadView';
import type {ReconciliationBundleSummary} from '@pyneath/contracts';
export function InternalBundleUploadView(props:{roleLabel:string;resubmitParent:ReconciliationBundleSummary|null;onClearResubmit:()=>void;onBundleCreated?:(id:string)=>void;onUploaded:(id:string)=>void;onNotice:(text:string)=>void}){return <SmartUploadView internal {...props}/>;}
