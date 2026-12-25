import { useEffect, useRef, useState } from 'react';
import type { ExpenseInvoiceRecord } from '@verune/contracts';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Download,
  FileText,
  Loader2,
  Maximize2,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { expensesApi } from '../../shared/api/expenses';
import { Badge, Button, CopyButton, Dialog } from '../../shared/components/ui';
import { useI18n } from '../../shared/i18n';
import { formatVnd } from '../../shared/lib/format';

function prettyFormatXml(xml: string): string {
  const normalized = xml.replace(/>\s*</g, '>\n<').trim();
  let indent = 0;
  return normalized
    .split('\n')
    .map(rawLine => {
      const line = rawLine.trim();
      if (/^<\/[^>]+>/.test(line)) indent = Math.max(0, indent - 1);
      const padded = `${'  '.repeat(indent)}${line}`;
      if (/^<[^!?/][^>]*[^/]>$/.test(line) && !/<\/[^>]+>$/.test(line)) {
        indent += 1;
      }
      return padded;
    })
    .join('\n');
}

function PdfCanvasViewer({
  expenseId,
  invoiceId,
  fileUrl,
  filename,
}: {
  expenseId: string;
  invoiceId: string;
  fileUrl: string;
  filename: string;
}) {
  const { bi } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(1);
  const [scale, setScale] = useState(1.1);
  const [rotation, setRotation] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pdfDocRef = useRef<{
    numPages: number;
    getPage: (n: number) => Promise<{
      getViewport: (opts: { scale: number; rotation?: number }) => { width: number; height: number };
      render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => {
        promise: Promise<void>;
        cancel?: () => void;
      };
    }>;
    destroy?: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    setPageNum(1);
    setRotation(0);

    async function loadPdf() {
      try {
        const [pdfjs, buffer] = await Promise.all([
          import('pdfjs-dist'),
          expensesApi.fetchInvoiceBuffer(expenseId, invoiceId),
        ]);
        if (cancelled) return;
        if (!pdfjs.GlobalWorkerOptions.workerSrc) {
          pdfjs.GlobalWorkerOptions.workerSrc = new URL(
            'pdfjs-dist/build/pdf.worker.min.mjs',
            import.meta.url,
          ).toString();
        }
        const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
        const doc = await loadingTask.promise;
        if (cancelled) {
          void loadingTask.destroy();
          return;
        }
        const destroyDoc = () => loadingTask.destroy();
        pdfDocRef.current = {
          numPages: doc.numPages,
          getPage: pageNumber => doc.getPage(pageNumber) as unknown as Promise<{
            getViewport: (opts: { scale: number; rotation?: number }) => { width: number; height: number };
            render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => {
              promise: Promise<void>;
              cancel?: () => void;
            };
          }>,
          destroy: destroyDoc,
        };
        setNumPages(doc.numPages);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setError(bi('Không thể hiển thị PDF trực tiếp — hãy mở bằng trình duyệt.', 'Unable to render PDF inline — open natively.'));
          setLoading(false);
        }
      }
    }

    void loadPdf();
    return () => {
      cancelled = true;
      void pdfDocRef.current?.destroy?.();
      pdfDocRef.current = null;
    };
  }, [bi, expenseId, invoiceId]);

  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas || loading || error) return;

    let cancelled = false;
    let renderTask: { promise: Promise<void>; cancel?: () => void } | null = null;

    async function renderPage() {
      try {
        const page = await doc!.getPage(pageNum);
        if (cancelled) return;
        const viewport = page.getViewport({ scale, rotation });
        const ctx = canvas!.getContext('2d');
        if (!ctx) return;
        const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
        canvas!.width = Math.floor(viewport.width * dpr);
        canvas!.height = Math.floor(viewport.height * dpr);
        canvas!.style.width = `${Math.floor(viewport.width)}px`;
        canvas!.style.height = `${Math.floor(viewport.height)}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch {
        // Ignore cancelled render task errors.
      }
    }

    void renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel?.();
    };
  }, [error, loading, pageNum, rotation, scale]);

  return (
    <div className="flex flex-col gap-2.5" data-testid="pdfjs-viewer">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pageNum <= 1 || loading}
            onClick={() => setPageNum(p => Math.max(1, p - 1))}
            aria-label={bi('Trang trước', 'Previous page')}
            className="h-7 px-2"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
          </Button>
          <span className="px-1.5 font-mono text-[12px] tabular-nums text-foreground">
            {pageNum} / {numPages}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pageNum >= numPages || loading}
            onClick={() => setPageNum(p => Math.min(numPages, p + 1))}
            aria-label={bi('Trang sau', 'Next page')}
            className="h-7 px-2"
          >
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setScale(s => Math.max(0.6, Number((s - 0.15).toFixed(2))))}
            aria-label={bi('Thu nhỏ', 'Zoom out')}
            className="h-7 px-2"
          >
            <ZoomOut className="size-3.5" aria-hidden="true" />
          </Button>
          <span className="min-w-[44px] text-center font-mono text-[12px] tabular-nums text-muted-foreground">
            {Math.round(scale * 100)}%
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setScale(s => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
            aria-label={bi('Phóng to', 'Zoom in')}
            className="h-7 px-2"
          >
            <ZoomIn className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setRotation(r => (r + 90) % 360)}
            aria-label={bi('Xoay 90°', 'Rotate 90°')}
            className="h-7 px-2"
          >
            <RotateCw className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {error ? (
        <div className="flex h-[360px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
          <FileText className="size-8 text-primary" aria-hidden="true" />
          <p className="m-0">{error}</p>
          <a
            href={fileUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 font-medium text-foreground hover:bg-muted"
          >
            <Download className="size-3.5" aria-hidden="true" />
            <span>{filename}</span>
          </a>
        </div>
      ) : (
        <div className="relative flex max-h-[520px] min-h-[380px] items-start justify-center overflow-auto rounded-lg border border-border bg-muted/35 p-3">
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/60 backdrop-blur-[1px]">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
                <span>{bi('Đang kết xuất PDF…', 'Rendering PDF…')}</span>
              </span>
            </div>
          )}
          <canvas ref={canvasRef} className="max-w-none rounded shadow-sm" />
        </div>
      )}
    </div>
  );
}

function ImageZoomViewer({ fileUrl, filename }: { fileUrl: string; filename: string }) {
  const { bi } = useI18n();
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  return (
    <div className="flex flex-col gap-2.5" data-testid="image-zoom-viewer">
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs">
        <span className="font-mono text-[12px] text-muted-foreground">{Math.round(zoom * 100)}%</span>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setZoom(z => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
            aria-label={bi('Thu nhỏ', 'Zoom out')}
            className="h-7 px-2"
          >
            <ZoomOut className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setZoom(z => Math.min(3, Number((z + 0.25).toFixed(2))))}
            aria-label={bi('Phóng to', 'Zoom in')}
            className="h-7 px-2"
          >
            <ZoomIn className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setRotation(r => (r + 90) % 360)}
            aria-label={bi('Xoay 90°', 'Rotate 90°')}
            className="h-7 px-2"
          >
            <RotateCw className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setLightboxOpen(true)}
            aria-label={bi('Xem toàn màn hình', 'Fullscreen lightbox')}
            className="h-7 px-2"
          >
            <Maximize2 className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="flex max-h-[500px] min-h-[340px] items-center justify-center overflow-auto rounded-lg border border-border bg-muted/30 p-3">
        <img
          src={fileUrl}
          alt={filename}
          style={{
            transform: `scale(${zoom}) rotate(${rotation}deg)`,
            transformOrigin: 'center center',
            transition: 'transform 150ms ease-out',
          }}
          className="max-h-[460px] max-w-full cursor-zoom-in rounded object-contain"
          onClick={() => setLightboxOpen(true)}
        />
      </div>

      {lightboxOpen && (
        <Dialog title={filename} onClose={() => setLightboxOpen(false)} contentClassName="max-w-5xl">
          <div className="flex max-h-[75vh] items-center justify-center overflow-auto rounded-xl border border-border bg-muted/20 p-3">
            <img
              src={fileUrl}
              alt={filename}
              style={{ transform: `rotate(${rotation}deg)` }}
              className="max-h-[70vh] max-w-full object-contain"
            />
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Decree123XmlViewer({
  expenseId,
  invoice,
  vendorName,
  organizationName,
}: {
  expenseId: string;
  invoice: ExpenseInvoiceRecord;
  vendorName?: string;
  organizationName: string;
}) {
  const { locale, bi } = useI18n();
  const [mode, setMode] = useState<'formatted' | 'raw'>('formatted');
  const [rawXml, setRawXml] = useState<string | null>(null);
  const [loadingRaw, setLoadingRaw] = useState(false);

  const loadRawXml = async () => {
    setMode('raw');
    if (rawXml !== null) return;
    setLoadingRaw(true);
    try {
      const txt = await expensesApi.fetchInvoiceText(expenseId, invoice.id);
      setRawXml(prettyFormatXml(txt));
    } catch {
      setRawXml(bi('Không thể tải nội dung XML gốc.', 'Unable to load raw XML content.'));
    } finally {
      setLoadingRaw(false);
    }
  };

  const ext = invoice.extractedFields;
  const sig = invoice.signatureDetails;
  const lines = invoice.lineItems ?? [];

  return (
    <div className="flex flex-col gap-3" data-testid="decree123-xml-viewer">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs">
        <div className="inline-flex rounded-md border border-border bg-background p-0.5">
          <button
            type="button"
            onClick={() => setMode('formatted')}
            className={`inline-flex cursor-pointer items-center gap-1 rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
              mode === 'formatted'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <FileText className="size-3" aria-hidden="true" />
            <span>{bi('Bản hiển thị NĐ123', 'Decree 123 View')}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadRawXml()}
            className={`inline-flex cursor-pointer items-center gap-1 rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
              mode === 'raw'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Code2 className="size-3" aria-hidden="true" />
            <span>{bi('XML gốc', 'Raw XML')}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {invoice.templateCode && (
            <Badge variant="outline" className="font-mono text-[11px]">
              {bi('Mẫu', 'Form')} {invoice.templateCode}
            </Badge>
          )}
          {invoice.taxAuthorityCode && (
            <Badge variant="success" className="font-mono text-[11px]">
              MCCQT: {invoice.taxAuthorityCode.slice(0, 18)}
              {invoice.taxAuthorityCode.length > 18 ? '…' : ''}
            </Badge>
          )}
        </div>
      </div>

      {mode === 'raw' ? (
        <div className="relative rounded-xl border border-border bg-[#08171b] p-3 text-[#d7edf0]">
          {rawXml && (
            <div className="absolute top-2.5 right-2.5">
              <CopyButton value={rawXml} label={bi('Sao chép XML', 'Copy XML')} compact />
            </div>
          )}
          {loadingRaw ? (
            <div className="flex h-64 items-center justify-center gap-2 text-xs text-[#9cbac1]">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              <span>{bi('Đang tải tệp XML…', 'Loading XML source…')}</span>
            </div>
          ) : (
            <pre className="m-0 max-h-[460px] overflow-auto font-mono text-[11.5px] leading-relaxed whitespace-pre">
              {rawXml}
            </pre>
          )}
        </div>
      ) : (
        <div className="space-y-4 rounded-xl border border-border bg-background p-4 text-xs shadow-xs">
          {/* Official Decree 123 E-Invoice Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
            <div>
              <div className="text-[11px] font-semibold tracking-wider text-primary uppercase">
                {invoice.templateCode === '2'
                  ? bi('HÓA ĐƠN BÁN HÀNG (MẪU 2)', 'SALES INVOICE (FORM 2)')
                  : bi('HÓA ĐƠN GIÁ TRỊ GIA TĂNG (NĐ123)', 'VALUE ADDED TAX INVOICE (DECREE 123)')}
              </div>
              <div className="mt-1 font-mono text-[13px] font-semibold text-foreground">
                {bi('Ký hiệu', 'Series')}: {ext?.invoiceSeries || '—'} · {bi('Số', 'No.')}:{' '}
                {ext?.invoiceNumber || '—'}
              </div>
              <div className="mt-0.5 text-[11.5px] text-muted-foreground">
                {bi('Ngày lập', 'Issue Date')}: <span className="font-mono text-foreground">{ext?.issueDate || '—'}</span>
              </div>
            </div>
            <div className="text-right">
              {invoice.hasDigitalSignature ? (
                <Badge variant={invoice.signatureValid ? 'success' : 'chestnut'}>
                  <ShieldCheck className="size-3" aria-hidden="true" />
                  <span>
                    {invoice.signatureValid
                      ? bi('Chữ ký số hợp lệ', 'Signed XML')
                      : bi('Có thẻ chữ ký số', 'Signature Present')}
                  </span>
                </Badge>
              ) : (
                <Badge variant="destructive">
                  <ShieldAlert className="size-3" aria-hidden="true" />
                  <span>{bi('Thiếu chữ ký số', 'Unsigned XML')}</span>
                </Badge>
              )}
            </div>
          </div>

          {/* Seller / Buyer Info Grid */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-border/75 bg-muted/25 p-2.5">
              <div className="text-[11px] font-semibold text-muted-foreground uppercase">
                {bi('Đơn vị bán hàng (NBan)', 'Seller (NBan)')}
              </div>
              <div className="mt-1 font-semibold text-foreground">{vendorName || '—'}</div>
              <div className="mt-0.5 font-mono text-[11.5px] text-muted-foreground">
                MST: <span className="text-foreground">{ext?.sellerTaxCode || '—'}</span>
              </div>
              {invoice.sellerBankAccount && (
                <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  STK: {invoice.sellerBankAccount}
                  {invoice.sellerBankName ? ` · ${invoice.sellerBankName}` : ''}
                </div>
              )}
            </div>
            <div className="rounded-lg border border-border/75 bg-muted/25 p-2.5">
              <div className="text-[11px] font-semibold text-muted-foreground uppercase">
                {bi('Đơn vị mua hàng (NMua)', 'Buyer (NMua)')}
              </div>
              <div className="mt-1 font-semibold text-foreground">{organizationName}</div>
              <div className="mt-0.5 font-mono text-[11.5px] text-muted-foreground">
                MST: <span className="text-foreground">{ext?.buyerTaxCode || '—'}</span>
              </div>
              {invoice.taxAuthorityCode && (
                <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  MCCQT: <span className="text-foreground">{invoice.taxAuthorityCode}</span>
                </div>
              )}
            </div>
          </div>

          {/* Line Items Table */}
          {lines.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[11px] text-muted-foreground">
                    <th className="px-2.5 py-2 font-medium">#</th>
                    <th className="px-2.5 py-2 font-medium">{bi('Hàng hóa / Dịch vụ', 'Item Description')}</th>
                    <th className="px-2.5 py-2 text-right font-medium">{bi('SL', 'Qty')}</th>
                    <th className="px-2.5 py-2 text-right font-medium">{bi('Đơn giá', 'Unit Price')}</th>
                    <th className="px-2.5 py-2 text-right font-medium">VAT</th>
                    <th className="px-2.5 py-2 text-right font-medium">{bi('Thành tiền', 'Line Total')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {lines.map(item => (
                    <tr key={item.lineNo}>
                      <td className="px-2.5 py-2 font-mono text-muted-foreground">{item.lineNo}</td>
                      <td className="px-2.5 py-2">
                        <div className="font-medium text-foreground">{item.description}</div>
                        {item.sku && <div className="font-mono text-[10.5px] text-muted-foreground">{item.sku}</div>}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono tabular-nums">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono tabular-nums">
                        {formatVnd(item.unitPriceVnd, locale)}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono tabular-nums text-muted-foreground">
                        {item.vatRate}%
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono font-semibold tabular-nums">
                        {formatVnd(item.lineTotalVnd, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Totals Summary */}
          <div className="flex flex-col items-end gap-1 border-t border-border pt-3 font-mono text-[12.5px] tabular-nums">
            <div className="flex w-full max-w-[260px] justify-between text-muted-foreground">
              <span>{bi('Cộng tiền hàng:', 'Subtotal:')}</span>
              <span className="text-foreground">{formatVnd(ext?.subtotalVnd ?? 0, locale)}</span>
            </div>
            <div className="flex w-full max-w-[260px] justify-between text-muted-foreground">
              <span>{bi('Tiền thuế GTGT:', 'VAT Amount:')}</span>
              <span className="text-foreground">{formatVnd(ext?.vatAmountVnd ?? 0, locale)}</span>
            </div>
            <div className="flex w-full max-w-[260px] justify-between border-t border-border pt-1.5 text-[13.5px] font-bold text-primary">
              <span>{bi('Tổng thanh toán:', 'Grand Total:')}</span>
              <span>{formatVnd(ext?.totalVnd ?? 0, locale)}</span>
            </div>
          </div>

          {/* Digital Signature Details Footer */}
          {sig && (sig.sellerSigned || sig.cqtSigned || sig.subject) && (
            <div className="rounded-lg border border-emerald/25 bg-emerald-soft/35 px-3 py-2 text-[11.5px]">
              <div className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
                <CheckCircle2 className="size-3.5 text-emerald" aria-hidden="true" />
                <span>{bi('Chi tiết chữ ký số XMLDSig', 'XMLDSig Signature Details')}</span>
                {sig.sellerSigned && <Badge variant="success">NBan</Badge>}
                {sig.cqtSigned && <Badge variant="success">CQT</Badge>}
              </div>
              {sig.subject && (
                <div className="mt-1 truncate font-mono text-[11px] text-muted-foreground" title={sig.subject}>
                  {sig.subject}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function InvoiceDocumentViewer({
  expenseId,
  invoice,
  vendorName,
  organizationName,
}: {
  expenseId: string;
  invoice: ExpenseInvoiceRecord;
  vendorName?: string;
  organizationName: string;
}) {
  const { bi } = useI18n();
  const fileUrl = expensesApi.invoiceFileUrl(expenseId, invoice.id);
  const mime = invoice.mimeType.toLowerCase();
  const lowerName = invoice.filename.toLowerCase();

  if (mime.includes('xml') || lowerName.endsWith('.xml')) {
    return (
      <Decree123XmlViewer
        expenseId={expenseId}
        invoice={invoice}
        vendorName={vendorName}
        organizationName={organizationName}
      />
    );
  }
  if (mime.includes('pdf') || lowerName.endsWith('.pdf')) {
    return (
      <PdfCanvasViewer
        expenseId={expenseId}
        invoiceId={invoice.id}
        fileUrl={fileUrl}
        filename={invoice.filename}
      />
    );
  }
  if (mime.startsWith('image/')) {
    return <ImageZoomViewer fileUrl={fileUrl} filename={invoice.filename} />;
  }

  return (
    <div className="flex h-[320px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
      <FileText className="size-8 text-primary" aria-hidden="true" />
      <p className="m-0">{invoice.filename}</p>
      <a
        href={fileUrl}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 font-medium text-foreground hover:bg-muted"
      >
        <Download className="size-3.5" aria-hidden="true" />
        <span>{bi('Tải xuống chứng từ', 'Download document')}</span>
      </a>
    </div>
  );
}
