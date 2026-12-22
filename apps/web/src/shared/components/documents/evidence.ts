import type { OcrBoundingBox } from '@pyneath/contracts';
export function trustedBox(box: OcrBoundingBox) {
    const [x, y, w, h] = box.bbox;
    return box.source === 'measured' && box.mapping === 'unique' && box.coordinateSpace === 'normalized-top-left' && box.rotation === 0 && box.page >= 1 && [x, y, w, h].every(Number.isFinite) && x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1 && y + h <= 1;
}
