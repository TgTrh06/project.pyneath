import { useState } from 'react';
import type { OcrBoundingBox, ReconciliationDocument } from '@pyneath/contracts';
import { getDocumentContentUrl } from '../../api/clients/reconciliation';
import { cn } from '../../lib/cn';
import { formatVnd } from '../../lib/format';
import { StaticIcon } from '../icons/StaticIcons';
import {
  Badge,
  buttonVariants,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui';
import { OcrBoundingBoxViewer } from './OcrBoundingBoxViewer';

export function XmlPdfPreviewer({
  documents,
  selectedDocId,
  onSelectDoc,
  confidenceThreshold = 0.85,
  selectedFieldKey,
  onSelectOcrField,
}: {
  documents: ReconciliationDocument[];
  selectedDocId?: string | null;
  onSelectDoc?: (docId: string) => void;
  confidenceThreshold?: number;
  selectedFieldKey?: string | null;
  onSelectOcrField?: (fieldKey: string, box: OcrBoundingBox) => void;
}) {
  const [internalDocId, setInternalDocId] = useState<string | null>(documents[0]?.id ?? null);
  const [viewMode, setViewMode] = useState<'ocr' | 'xml' | 'raw'>('ocr');

  const activeDocId = selectedDocId ?? internalDocId ?? documents[0]?.id ?? null;
  const activeDoc = documents.find(doc => doc.id === activeDocId) ?? documents[0] ?? null;
  const xmlDoc = documents.find(doc => doc.xmlParsedFields) ?? activeDoc;
  const xmlFields = activeDoc?.xmlParsedFields ?? xmlDoc?.xmlParsedFields ?? null;

  const selectDoc = (docId: string) => {
    setInternalDocId(docId);
    onSelectDoc?.(docId);
  };

  if (documents.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
        Chưa có chứng từ nào trong bộ hồ sơ.
      </div>
    );
  }

  return (
    <div className="grid gap-3" data-testid="xml-pdf-previewer">
      {/* Document selector tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Danh sách chứng từ">
          {documents.map(doc => {
            const active = activeDoc?.id === doc.id;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectDoc(doc.id)}
                className={cn(
                  'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors',
                  active
                    ? 'border-primary bg-primary/12 text-foreground'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                <StaticIcon name="fileText" size={13} className={active ? 'text-primary' : ''} />
                <span className="max-w-44 truncate">{doc.filename}</span>
                <span className="rounded-md bg-muted px-1 font-mono text-[10px]">
                  {doc.docType}
                </span>
              </button>
            );
          })}
        </div>

        {/* Mode switch */}
        <div className="inline-flex rounded-md border border-border bg-muted/50 p-0.5">
          {[
            { id: 'ocr' as const, label: 'OCR & BBox' },
            { id: 'xml' as const, label: 'XML NĐ123' },
            { id: 'raw' as const, label: 'Tệp gốc' },
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={cn(
                'cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors',
                viewMode === tab.id
                  ? 'bg-background text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mode 1: OCR Bounding-Box Viewer */}
      {viewMode === 'ocr' && activeDoc && (
        <OcrBoundingBoxViewer
          key={activeDoc.id}
          document={activeDoc}
          contentUrl={getDocumentContentUrl(activeDoc.id)}
          confidenceThreshold={confidenceThreshold}
          selectedFieldKey={selectedFieldKey}
          onSelectField={onSelectOcrField}
        />
      )}

      {/* Mode 2: NĐ123/TT78 XML Metadata & Signature View */}
      {viewMode === 'xml' && (
        <div className="grid gap-3 rounded-lg border border-border bg-card p-4" data-testid="xml-metadata-panel">
          {!xmlFields ? (
            <p className="m-0 text-xs text-muted-foreground">
              Bộ chứng từ này chưa có dữ liệu XML hóa đơn điện tử NĐ123/TT78.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={xmlFields.hasDigitalSignature && xmlFields.signatureValid ? 'success' : 'destructive'} dot>
                  {xmlFields.hasDigitalSignature
                    ? xmlFields.signatureValid
                      ? 'Chữ ký số <DSCKS> hợp lệ'
                      : 'Chữ ký số <DSCKS> không hợp lệ'
                    : 'Thiếu chữ ký số <DSCKS>'}
                </Badge>
                <Badge variant={xmlFields.vatFormulaValid ? 'success' : 'destructive'} dot>
                  {xmlFields.vatFormulaValid ? 'Công thức VAT khớp chuẩn' : 'Sai công thức tính thuế GTGT'}
                </Badge>
                {xmlFields.signatureSubject && (
                  <span className="font-mono text-[11px] text-muted-foreground">
                    CN: {xmlFields.signatureSubject}
                  </span>
                )}
              </div>

              <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-border/80 bg-muted/20 p-3 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-[11px] text-muted-foreground">Số / Ký hiệu HĐ</dt>
                  <dd className="m-0 font-mono font-semibold text-foreground">
                    {xmlFields.invoiceNumber ?? '—'} ({xmlFields.invoiceSeries ?? '—'})
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">Ngày lập</dt>
                  <dd className="m-0 font-mono text-foreground">{xmlFields.issueDate ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">MST Người bán</dt>
                  <dd className="m-0 font-mono font-semibold text-foreground">{xmlFields.sellerTaxCode ?? '—'}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[11px] text-muted-foreground">Đơn vị bán hàng</dt>
                  <dd className="m-0 font-medium text-foreground">{xmlFields.sellerName ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">Số tài khoản</dt>
                  <dd className="m-0 font-mono text-foreground">
                    {xmlFields.sellerBankAccount ?? '—'} {xmlFields.sellerBankName ? `(${xmlFields.sellerBankName})` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">Tiền hàng trước thuế</dt>
                  <dd className="m-0 font-mono text-foreground">{formatVnd(xmlFields.subtotalVnd)}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">Thuế GTGT ({xmlFields.vatRate ?? 0}%)</dt>
                  <dd className="m-0 font-mono text-foreground">{formatVnd(xmlFields.vatAmountVnd)}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">Tổng thanh toán</dt>
                  <dd className="m-0 font-mono font-bold text-primary">{formatVnd(xmlFields.totalVnd)}</dd>
                </div>
              </dl>

              {xmlFields.lineItems.length > 0 && (
                <div
                  tabIndex={0}
                  className="overflow-x-auto rounded-lg border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">#</TableHead>
                        <TableHead>Hàng hóa / Dịch vụ (XML)</TableHead>
                        <TableHead className="text-right">SL</TableHead>
                        <TableHead className="text-right">Đơn giá</TableHead>
                        <TableHead className="text-right">Thành tiền</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {xmlFields.lineItems.map(item => (
                        <TableRow key={item.lineNo}>
                          <TableCell className="font-mono text-xs">{item.lineNo}</TableCell>
                          <TableCell className="text-xs font-medium">{item.description}</TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            {item.quantity} {item.unit}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">{formatVnd(item.unitPriceVnd)}</TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold">
                            {formatVnd(item.lineTotalVnd)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Mode 3: Binary Document Stream Preview */}
      {viewMode === 'raw' && activeDoc && (
        <div className="grid gap-2.5 rounded-lg border border-border bg-card p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              Lưu trữ: <span className="font-mono text-foreground">{activeDoc.storageBackend.toUpperCase()}</span> · SHA-256:{' '}
              <span className="font-mono text-[11px]">{activeDoc.sha256.slice(0, 16)}…</span>
            </span>
            <a
              href={getDocumentContentUrl(activeDoc.id)}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-7 gap-1.5 text-xs')}
            >
              <StaticIcon name="externalLink" size={12} />
              <span>Mở tệp gốc</span>
            </a>
          </div>
          {activeDoc.mimeType.startsWith('image/') ? (
            <img
              src={getDocumentContentUrl(activeDoc.id)}
              alt={activeDoc.filename}
              className="max-h-[440px] w-full rounded-lg border border-border object-contain bg-white"
            />
          ) : (
            <iframe
              title={`Xem tệp ${activeDoc.filename}`}
              src={getDocumentContentUrl(activeDoc.id)}
              className="h-[420px] w-full rounded-lg border border-border bg-white"
            />
          )}
        </div>
      )}
    </div>
  );
}
