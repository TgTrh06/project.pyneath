import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../ui';
export function HybridWorkspace({ children, selection }: {
    children: ReactNode;
    selection?: string;
}) {
    useEffect(() => { if (selection && selection !== ':')
        setTab('document'); }, [selection]);
    const panels = Children.toArray(children), root = useRef<HTMLDivElement>(null);
    const [ratio, setRatio] = useState(55), [tab, setTab] = useState('result'), [expanded, setExpanded] = useState(false);
    useEffect(() => { try {
        const saved = Number(sessionStorage.getItem('pyneath:p03:ratio'));
        if (saved >= 30 && saved <= 70)
            setRatio(saved);
    }
    catch { /* unavailable storage */ } }, []);
    const change = (n: number) => { const value = Math.max(30, Math.min(70, n)); setRatio(value); try {
        sessionStorage.setItem('pyneath:p03:ratio', String(value));
    }
    catch { /* unavailable storage */ } };
    return <div ref={root} className={`hybrid-workspace ${expanded ? 'workspace-expanded' : ''}`} style={{ '--document-width': `${ratio}%` } as React.CSSProperties}>
  <div className="workspace-mobile-tabs flex gap-2" role="group" aria-label="Vùng làm việc">
   {['result', 'document'].map((v, i) => <Button key={v} size="sm" variant={tab === v ? 'default' : 'outline'} aria-pressed={tab === v} onClick={() => setTab(v)}>{i ? 'Chứng từ' : 'Kết quả và trao đổi'}</Button>)}
  </div>
  <div className={`workspace-document ${tab === 'document' ? 'mobile-active' : ''}`}>{panels[0]}</div>
  <div role="separator" tabIndex={0} aria-label="Điều chỉnh chiều rộng chứng từ" aria-orientation="vertical" aria-valuenow={ratio} aria-valuemin={30} aria-valuemax={70} className="workspace-divider" onDoubleClick={() => change(55)} onKeyDown={e => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
        e.preventDefault();
        change(e.key === 'Home' ? 30 : e.key === 'End' ? 70 : ratio + (e.key === 'ArrowLeft' ? -2 : 2));
    } }} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId) && root.current) {
        const r = root.current.getBoundingClientRect();
        change((e.clientX - r.left) / r.width * 100);
    } }} onPointerUp={e => e.currentTarget.releasePointerCapture(e.pointerId)}/>
  <div className={`workspace-result ${tab === 'result' ? 'mobile-active' : ''}`}>{panels[1]}</div>
  <Button size="sm" variant="outline" className="workspace-expand" onClick={() => setExpanded(!expanded)}>{expanded ? 'Thu gọn không gian' : 'Mở rộng không gian'}</Button>
 </div>;
}
