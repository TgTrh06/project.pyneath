import { useMemo, useState } from 'react';
import type { OcrBoundingBox, ReconciliationDocument } from '@pyneath/contracts';
import { formatPct } from '../../lib/format';
import { cn } from '../../lib/cn';
import { StaticIcon } from '../icons/StaticIcons';
import { Badge, Button } from '../ui';

const ZOOM_STEPS = [0.75, 1, 1.25, 1.5, 2] as const;

export function OcrBoundingBoxViewer({
  document,
  contentUrl,
  confidenceThreshold = 0.85,
  selectedFieldKey,
  onSelectField,
}: {
  document: ReconciliationDocument | null;
  contentUrl?: string;
  confidenceThreshold?: number;
  selectedFieldKey?: string | null;
  onSelectField?: (fieldKey: string, box: OcrBoundingBox) => void;
}) {
  const [zoom, setZoom] = useState<number>(1);
  const [page, setPage] = useState<number>(1);
  const [imageError, setImageError] = useState(false);

  const boxes = useMemo(() => document?.boundingBoxes ?? [], [document?.boundingBoxes]);
  const totalPages = useMemo(
    () => Math.max(1, ...boxes.map(box => box.page)),
    [boxes],
  );
  const safePage = Math.min(page, totalPages);
  const pageBoxes = useMemo(
    () => boxes.filter(box => box.page === safePage),
    [boxes, safePage],
  );

  const lowConfidenceBoxes = useMemo(
    () => boxes.filter(box => box.needsReview || box.confidence < confidenceThreshold),
    [boxes, confidenceThreshold],
  );

  if (!document) {
    return (
      <div className="rounded-[2px] border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
        Chọn một chứng từ để xem khung định vị OCR.
      </div>
    );
  }

  const isImage = document.mimeType.startsWith('image/');
  const isPdf = document.mimeType === 'application/pdf' || document.filename.toLowerCase().endsWith('.pdf');

  const handleBoxClick = (box: OcrBoundingBox) => {
    if (zoom < 1.25) setZoom(1.5);
    setPage(box.page);
    onSelectField?.(box.fieldKey, box);
  };

  return (
    <div className="grid gap-3" data-testid="ocr-bbox-viewer">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-border bg-muted/35 px-3 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <StaticIcon name="scan" size={14} className="shrink-0 text-primary" />
          <span className="truncate text-xs font-semibold text-foreground">{document.filename}</span>
          {document.extractionProvider && (
            <Badge variant="outline" className="font-mono text-[10px]">
              {document.extractionProvider}
            </Badge>
          )}
          {lowConfidenceBoxes.length > 0 && (
            <Badge variant="chestnut" dot data-testid="low-confidence-count">
              {lowConfidenceBoxes.length} vùng &lt; {Math.round(confidenceThreshold * 100)}% cần rà soát
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {totalPages > 1 && (
            <div className="mr-2 flex items-center gap-1 text-xs">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
                disabled={safePage <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
              >
                Trước
              </Button>
              <span className="font-mono text-[11px] text-muted-foreground">
                {safePage}/{totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
                disabled={safePage >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              >
                Sau
              </Button>
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-7 w-7"
            aria-label="Thu nhỏ tài liệu"
            disabled={zoom <= ZOOM_STEPS[0]}
            onClick={() => {
              const idx = ZOOM_STEPS.findIndex(z => z >= zoom);
              setZoom(ZOOM_STEPS[Math.max(0, (idx === -1 ? 1 : idx) - 1)]);
            }}
          >
            <StaticIcon name="zoomOut" size={13} />
          </Button>
          <span className="min-w-10 text-center font-mono text-[11px] font-medium text-foreground">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-7 w-7"
            aria-label="Phóng to tài liệu"
            disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
            onClick={() => {
              const idx = ZOOM_STEPS.findIndex(z => z >= zoom);
              setZoom(ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, (idx === -1 ? 1 : idx) + 1)]);
            }}
          >
            <StaticIcon name="zoomIn" size={13} />
          </Button>
          {zoom !== 1 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => setZoom(1)}
            >
              100%
            </Button>
          )}
        </div>
      </div>

      {/* Scrollable Bounding-Box Canvas */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Vùng xem và phóng to khung nhận diện OCR"
        className="relative max-h-[520px] overflow-auto rounded-[2px] border border-border bg-muted/25 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        <div
          className="relative mx-auto origin-top-left border border-border bg-white text-zinc-900 shadow-xs transition-[width] duration-150"
          style={{
            width: `${Math.round(zoom * 100)}%`,
            minWidth: '320px',
            aspectRatio: '1 / 1.414',
          }}
        >
          {isImage && contentUrl && !imageError ? (
            <img
              src={contentUrl}
              alt={`Bản xem trước ${document.filename}`}
              onError={() => setImageError(true)}
              className="block h-full w-full object-contain select-none"
            />
          ) : (
            <div className="flex h-full w-full flex-col justify-between bg-gradient-to-b from-zinc-50 to-white p-4 text-[11px] text-zinc-500">
              <div className="flex items-center justify-between border-b border-zinc-200 pb-2">
                <span className="font-mono font-semibold text-zinc-700">
                  {isPdf ? 'PDF VECTOR / SCAN LAYER' : 'TÀI LIỆU ĐỐI CHIẾU'} · Trang {safePage}
                </span>
                <span className="font-mono text-[10px]">{document.filename}</span>
              </div>
              {pageBoxes.length === 0 && (
                <div className="my-auto text-center text-xs text-zinc-400">
                  Không có vùng bounding box ở trang này.
                </div>
              )}
              <div className="border-t border-zinc-200 pt-1 text-right font-mono text-[10px] text-zinc-400">
                Pyneath OCR Overlay · Tọa độ chuẩn hóa [x, y, w, h]
              </div>
            </div>
          )}

          {/* Bounding-Box Overlays */}
          {pageBoxes.map(box => {
            const [x, y, w, h] = box.bbox;
            const isLow = box.needsReview || box.confidence < confidenceThreshold;
            const isSelected = selectedFieldKey === box.fieldKey;
            return (
              <button
                key={box.id}
                type="button"
                data-testid={`ocr-bbox-${box.fieldKey}`}
                data-needs-review={isLow ? 'true' : 'false'}
                onClick={() => handleBoxClick(box)}
                aria-label={`Trường ${box.fieldKey}: ${box.text} (độ tin cậy ${formatPct(box.confidence)})${isLow ? ' — cần rà soát' : ''}`}
                title={`${box.fieldKey}: ${box.text} (${formatPct(box.confidence)})`}
                style={{
                  left: `${Math.max(0, Math.min(1, x)) * 100}%`,
                  top: `${Math.max(0, Math.min(1, y)) * 100}%`,
                  width: `${Math.max(0.02, Math.min(1 - x, w)) * 100}%`,
                  height: `${Math.max(0.02, Math.min(1 - y, h)) * 100}%`,
                }}
                className={cn(
                  'group absolute flex cursor-pointer items-center justify-start overflow-hidden rounded-[2px] border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isLow
                    ? 'border-amber-500 bg-amber-300/30 text-amber-950 hover:bg-amber-300/45'
                    : 'border-emerald-600/70 bg-emerald-500/12 text-emerald-950 hover:bg-emerald-500/22',
                  isSelected && 'z-20 ring-2 ring-primary ring-offset-1',
                )}
              >
                <span
                  className={cn(
                    'truncate px-1 font-mono text-[10px] font-semibold leading-none',
                    isImage && !imageError ? 'bg-white/85 py-0.5 text-zinc-900 shadow-2xs' : '',
                  )}
                >
                  {box.text}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Jump Pills for Low-Confidence & Extracted Regions */}
      {boxes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Danh sách vùng OCR đã phát hiện">
          {boxes.slice(0, 12).map(box => {
            const isLow = box.needsReview || box.confidence < confidenceThreshold;
            const isSelected = selectedFieldKey === box.fieldKey;
            return (
              <button
                key={box.id}
                type="button"
                onClick={() => handleBoxClick(box)}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] border px-2 py-1 text-[11px] transition-colors',
                  isLow
                    ? 'border-amber-500/60 bg-amber-500/12 text-amber-900 dark:text-amber-200 hover:bg-amber-500/20'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                  isSelected && 'border-primary ring-1 ring-primary',
                )}
              >
                <span className="font-mono font-semibold">{box.fieldKey}</span>
                <span className="tabular-nums opacity-85">{formatPct(box.confidence)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
