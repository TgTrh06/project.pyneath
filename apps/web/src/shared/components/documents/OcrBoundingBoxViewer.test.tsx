import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ReconciliationDocument } from '@pyneath/contracts';
import { OcrBoundingBoxViewer } from './OcrBoundingBoxViewer';

const fixtureDoc: ReconciliationDocument = {
  id: '12345678-1234-1234-1234-123456789abc',
  bundleId: '22345678-1234-1234-1234-123456789abc',
  docType: 'invoice_image',
  filename: 'S4_scan_invoice.png',
  mimeType: 'image/png',
  byteSize: 20480,
  sha256: 'a'.repeat(64),
  storageBackend: 'local',
  extractionStatus: 'extracted',
  extractionProvider: 'tesseract-vie+eng',
  ocrPayload: null,
  boundingBoxes: [
    {
      id: 'b1',
      fieldKey: 'invoiceNumber',
      page: 1,
      text: '0000889',
      bbox: [0.65, 0.12, 0.2, 0.04],
      confidence: 0.94,
      needsReview: false,
    },
    {
      id: 'b2',
      fieldKey: 'totalVnd',
      page: 1,
      text: '24.500.000',
      bbox: [0.62, 0.78, 0.25, 0.05],
      confidence: 0.72,
      needsReview: true,
    },
  ],
  xmlParsedFields: null,
  editedFields: null,
  createdAt: '2026-12-19T08:00:00Z',
};

describe('OcrBoundingBoxViewer', () => {
  it('renders bounding boxes and highlights low-confidence (<85%) fields in yellow', () => {
    const html = renderToStaticMarkup(
      <OcrBoundingBoxViewer
        document={fixtureDoc}
        contentUrl="/api/v1/reconciliation/documents/doc1/content"
        confidenceThreshold={0.85}
        selectedFieldKey="totalVnd"
        onSelectField={vi.fn()}
      />,
    );

    expect(html).toContain('data-testid="ocr-bbox-viewer"');
    expect(html).toContain('data-testid="low-confidence-count"');
    expect(html).toContain('1 vùng &lt; 85% cần rà soát');
    expect(html).toContain('data-testid="ocr-bbox-invoiceNumber"');
    expect(html).toContain('data-needs-review="false"');
    expect(html).toContain('data-testid="ocr-bbox-totalVnd"');
    expect(html).toContain('data-needs-review="true"');
    expect(html).toContain('border-amber-500');
    expect(html).toContain('tesseract-vie+eng');
  });
});
