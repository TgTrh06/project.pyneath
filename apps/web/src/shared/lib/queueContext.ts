import { useEffect, useRef, useState } from 'react';
import type { AccountRole, ReconciliationBundleSummary } from '@pyneath/contracts';
import { matchesSearch, matchesWork } from './workFilters';

type QueueState = {work?:string;query?:string;selected?:string;index?:number;ids?:string[];scroll?:number};
export function useQueueContext(key:string,bundles:ReconciliationBundleSummary[],role:AccountRole,loading=false){
 const read=():QueueState=>{try{return JSON.parse(sessionStorage.getItem(key)||'{}');}catch{return {};}};
 const save=(extra:QueueState)=>{try{sessionStorage.setItem(key,JSON.stringify({...read(),...extra}));}catch{/* storage disabled */}};
 const [work,setWorkState]=useState(()=>read().work||'all');
 const [query,setQueryState]=useState(()=>read().query||'');
 const [message,setMessage]=useState('');
 const restored=useRef(false);
 const ids=bundles.filter(b=>matchesWork(b,work,role)&&matchesSearch(b,query)).map(b=>b.id);
 useEffect(()=>{restored.current=false;setWorkState(read().work||'all');setQueryState(read().query||'');},[key]);
 useEffect(()=>{
  if(loading||restored.current||!bundles.length)return;
  const state=read();if(!state.selected)return;
  restored.current=true;
  const present=ids.includes(state.selected);
  const id=present?state.selected:ids[Math.min(state.index||0,Math.max(0,ids.length-1))];
  if(!present)setMessage('Hồ sơ vừa xem đã rời bộ lọc. Danh sách đã được cập nhật.');
  const timer=setTimeout(()=>{
   window.scrollTo(0,state.scroll||0);
   const target=id?document.querySelector<HTMLElement>(`[data-testid="queue-bundle-${id}"] button, [data-testid="admin-bundle-${id}"] button`):null;
   const heading=document.querySelector<HTMLElement>('main h1');
   if(!target&&heading)heading.tabIndex=-1;
   (target??heading)?.focus({preventScroll:true});
  },50);
  return()=>clearTimeout(timer);
 },[key,loading,bundles.length,ids.join('|')]);
 return {work,query,message,setWork:(value:string)=>{setWorkState(value);save({work:value});},setQuery:(value:string)=>{setQueryState(value);save({query:value});},remember:(id:string)=>save({selected:id,index:ids.indexOf(id),ids,scroll:window.scrollY})};
}
