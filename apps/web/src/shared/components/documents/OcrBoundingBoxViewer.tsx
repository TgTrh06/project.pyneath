import type { OcrBoundingBox, ReconciliationDocument } from '@pyneath/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../ui';
import { PdfPage } from './PdfPage';
import { trustedBox } from './evidence';
export function OcrBoundingBoxViewer({ document: doc, contentUrl, selectedFieldKey, onSelectField }: {
    document: ReconciliationDocument | null;
    contentUrl?: string;
    confidenceThreshold?: number;
    selectedFieldKey?: string | null;
    onSelectField?: (key: string, box: OcrBoundingBox) => void;
}) {
    const [page, setPage] = useState(1), [pages, setPages] = useState(1), [zoom, setZoom] = useState(1);
    const [ready, setReady] = useState(false), [error, setError] = useState(false), [rotation, setRotation] = useState<number | null>(null);
    const region = useRef<HTMLDivElement>(null);
    const isPdf = doc?.mimeType === 'application/pdf';
    const measured = (doc?.boundingBoxes ?? []).filter(trustedBox);
    const boxes = measured.filter(box => measured.filter(other => other.fieldKey === box.fieldKey).length === 1);
    const selected = boxes.filter(b => b.fieldKey === selectedFieldKey);
    useEffect(() => { if (selected.length === 1)
        setPage(selected[0].page); }, [selectedFieldKey, doc]);
    useEffect(() => { setReady(false); }, [page]);
    const loaded = useCallback((angle: number) => { setRotation(angle); setReady(true); }, []);
    const failed = useCallback(() => { setError(true); setReady(false); }, []);
    useEffect(() => {
        if (ready && selectedFieldKey)
            region.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, [ready, selectedFieldKey]);
    if (!doc)
        return <p>Chọn chứng từ để xem.</p>;
    const visible = ready && !error ? boxes.filter(b => b.page === page && b.rotation === rotation) : [];
    return <div className="grid min-w-0 gap-3" data-testid="ocr-bbox-viewer">
  <div className="flex flex-wrap items-center gap-2 text-xs">
   <span className="min-w-0 flex-1 truncate" title={doc.filename}>{doc.filename}</span>
   <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</Button>
   <span aria-live="polite">{page}/{pages}</span>
   <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Sau</Button>
   <Button size="sm" variant="outline" aria-label="Thu nhỏ tài liệu" disabled={zoom <= .5} onClick={() => setZoom(z => z - .25)}>−</Button>
   <span>{Math.round(zoom * 100)}%</span>
   <Button size="sm" variant="outline" aria-label="Phóng to tài liệu" disabled={zoom >= 3} onClick={() => setZoom(z => z + .25)}>+</Button>
   <Button size="sm" variant="ghost" onClick={() => setZoom(1)}>Vừa rộng</Button>
   <Button size="sm" variant="ghost" onClick={() => { if (!document.fullscreenElement)
        void region.current?.requestFullscreen?.();
    else
        void document.exitFullscreen(); }}>Toàn màn hình</Button>
  </div>
  {contentUrl && <a href={contentUrl} target="_blank" rel="noreferrer" className="text-xs underline">Mở tệp gốc ↗</a>}
  {(!visible.length || error) && <p role="status" className="m-0 rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">{error ? 'Chưa tải được bản xem trước. Hãy mở tệp gốc.' : 'Chưa xác định được vị trí đáng tin cậy. Đọc bản gốc để kiểm tra.'}</p>}
  <div ref={region} role="region" tabIndex={0} aria-label="Vùng xem chứng từ gốc" className="max-h-[65dvh] min-w-0 overflow-auto rounded-lg border border-border bg-muted p-2">
   <div className="relative mx-auto bg-white" style={{ width: `${zoom * 100}%` }}>
    {isPdf && contentUrl ? <PdfPage url={contentUrl} page={page} onPages={setPages} onReady={loaded} onFailure={failed}/> : doc.mimeType.startsWith('image/') && contentUrl ? <img src={contentUrl} alt={doc.filename} onLoad={() => loaded(0)} onError={failed} className="block h-auto w-full"/> : <p className="p-4 text-sm text-zinc-800">Mở tệp gốc để đọc nội dung.</p>}
    {visible.map(box => <button key={box.id} type="button" data-testid={`ocr-bbox-${box.fieldKey}`} aria-pressed={box.fieldKey === selectedFieldKey} aria-label={`Trường ${box.fieldKey}, ${box.text}`} onClick={() => onSelectField?.(box.fieldKey, box)} className="absolute border-2 border-amber-600 bg-amber-300/20 focus-visible:ring-2 focus-visible:ring-black aria-pressed:ring-2 aria-pressed:ring-black" style={{ left: `${box.bbox[0] * 100}%`, top: `${box.bbox[1] * 100}%`, width: `${box.bbox[2] * 100}%`, height: `${box.bbox[3] * 100}%` }}/>)}
   </div>
  </div>
 </div>;
}
