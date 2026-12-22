import { useEffect, useMemo, useRef, useState, type FormEventHandler } from 'react';
import { Check } from 'lucide-react';
import type { OcrFieldEditInput, ReconciliationBundleDetail } from '@pyneath/contracts';
import { editOcrFields } from '../../api/clients/reconciliation';
import { cn } from '../../lib/cn';
import { formatPct } from '../../lib/format';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorMessage,
  Input,
  Label,
} from '../ui';

interface EditableLineDraft {
  lineNo: number;
  description: string;
  quantity: string;
  unitPriceVnd: string;
  vatRate: string;
  lineTotalVnd: string;
}

interface OcrFormDraft {
  invoiceNumber: string;
  invoiceSeries: string;
  issueDate: string;
  vendorTaxCode: string;
  sellerBankAccount: string;
  subtotalVnd: string;
  vatAmountVnd: string;
  totalVnd: string;
  lineItems: EditableLineDraft[];
}

function buildOcrDraft(bundle: ReconciliationBundleDetail): OcrFormDraft {
  const xml = bundle.documents.find(d => d.xmlParsedFields)?.xmlParsedFields;
  const firstOcr = bundle.documents.find(d => d.ocrPayload)?.ocrPayload as Record<string, unknown> | undefined;
  const str = (val: unknown) => (typeof val === 'string' ? val : '');
  const numStr = (val: unknown) => (typeof val === 'number' && !Number.isNaN(val) ? String(val) : '');

  const subtotalFromLines = bundle.lineItems.reduce((acc, item) => acc + item.lineTotalVnd, 0);
  const vatFromLines = bundle.lineItems.reduce((acc, item) => acc + item.vatAmountVnd, 0);

  return {
    invoiceNumber: bundle.invoiceNumber ?? xml?.invoiceNumber ?? str(firstOcr?.invoiceNumber),
    invoiceSeries: bundle.invoiceSeries ?? xml?.invoiceSeries ?? str(firstOcr?.invoiceSeries),
    issueDate: xml?.issueDate ?? str(firstOcr?.issueDate),
    vendorTaxCode: bundle.vendorTaxCode ?? xml?.sellerTaxCode ?? str(firstOcr?.sellerTaxCode),
    sellerBankAccount: xml?.sellerBankAccount ?? str(firstOcr?.sellerBankAccount),
    subtotalVnd: numStr(xml?.subtotalVnd ?? bundle.matchResult?.threeWaySummary.invoiceSubtotalVnd ?? subtotalFromLines),
    vatAmountVnd: numStr(xml?.vatAmountVnd ?? bundle.matchResult?.threeWaySummary.invoiceVatVnd ?? vatFromLines),
    totalVnd: numStr(xml?.totalVnd ?? bundle.matchResult?.threeWaySummary.invoiceTotalVnd ?? (subtotalFromLines + vatFromLines)),
    lineItems: bundle.lineItems.map(line => ({
      lineNo: line.lineNo,
      description: line.description,
      quantity: String(line.quantity),
      unitPriceVnd: String(line.unitPriceVnd),
      vatRate: String(line.vatRate),
      lineTotalVnd: String(line.lineTotalVnd),
    })),
  };
}

export function OcrInlineEditorCard({
  detail,
  confidenceThreshold,
  selectedFieldKey,
  onUpdated,
  onReloadList,
  onNotice,
}: {
  detail: ReconciliationBundleDetail;
  confidenceThreshold: number;
  selectedFieldKey: string | null;
  onUpdated: (bundle: ReconciliationBundleDetail) => void;
  onReloadList: () => void;
  onNotice: (text: string) => void;
}) {
  const editorDocument = detail.documents.find(d=>d.xmlParsedFields) ?? detail.documents.find(d=>d.docType.startsWith('invoice_'));
  const [ocrDraft, setOcrDraft] = useState<OcrFormDraft>(() => buildOcrDraft(detail));
  const [savingOcr, setSavingOcr] = useState(false);
  const [ocrError, setOcrError] = useState('');
  useEffect(()=>{
    const guard=(event:BeforeUnloadEvent)=>{if(document.querySelector('form[data-dirty="true"]'))event.preventDefault();};
    window.addEventListener('beforeunload',guard);
    return()=>window.removeEventListener('beforeunload',guard);
  },[]);
  const fieldRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    setOcrDraft(buildOcrDraft(detail));
    setOcrError('');
  }, [detail]);

  const lowConfidenceKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const doc of detail.documents) {
      for (const box of doc.boundingBoxes) {
        if (box.needsReview || box.confidence < confidenceThreshold) {
          keys.add(box.fieldKey);
        }
      }
    }
    return keys;
  }, [detail.documents, confidenceThreshold]);

  useEffect(() => {
    if (!selectedFieldKey) return;
    const timer = window.setTimeout(() => {
      const inputEl = fieldRefs.current[selectedFieldKey];
      if (inputEl) {
        inputEl.focus();
        inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 40);
    return () => window.clearTimeout(timer);
  }, [selectedFieldKey]);

  const handleSaveOcr: FormEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (savingOcr || !editorDocument) return;

    const form = event.currentTarget;
    setSavingOcr(true);
    setOcrError('');
    try {
      const toInt = (value: string) => {
        const parsed = Number.parseInt(value.replace(/[^\d-]/g, ''), 10);
        return Number.isNaN(parsed) ? undefined : Math.max(0, parsed);
      };

      const payload: OcrFieldEditInput = {
        documentId: (detail.documents.find(d=>d.xmlParsedFields) ?? detail.documents.find(d=>d.docType.startsWith('invoice_')))?.id,
        invoiceNumber: ocrDraft.invoiceNumber.trim() || undefined,
        invoiceSeries: ocrDraft.invoiceSeries.trim() || undefined,
        issueDate: ocrDraft.issueDate.trim() || undefined,
        vendorTaxCode: ocrDraft.vendorTaxCode.trim() || undefined,
        sellerBankAccount: ocrDraft.sellerBankAccount.trim() || undefined,
        subtotalVnd: toInt(ocrDraft.subtotalVnd),
        vatAmountVnd: toInt(ocrDraft.vatAmountVnd),
        totalVnd: toInt(ocrDraft.totalVnd),
        lineItems: ocrDraft.lineItems.map(line => ({
          lineNo: line.lineNo,
          description: line.description.trim() || undefined,
          quantity: Number.isNaN(Number(line.quantity)) ? undefined : Math.max(0, Number(line.quantity)),
          unitPriceVnd: toInt(line.unitPriceVnd),
          vatRate: Number.isNaN(Number(line.vatRate)) ? undefined : Math.min(100, Math.max(0, Number(line.vatRate))),
          lineTotalVnd: toInt(line.lineTotalVnd),
        })),
      };

      const res = await editOcrFields(detail.id, payload);
      form.dataset.dirty = "false";
      onUpdated(res.bundle);
      onReloadList();
      onNotice(
        `Đã lưu hiệu chỉnh OCR & chạy lại đối chiếu 3 chiều (Tỷ lệ sửa: ${formatPct(res.bundle.fieldCorrectionRate)}).`,
      );
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Không thể lưu chỉnh sửa OCR.');
    } finally {
      setSavingOcr(false);
    }
  };

  const fieldInputClass = (key: string) =>
    cn(
      lowConfidenceKeys.has(key) && 'border-amber-500 bg-amber-400/15',
      selectedFieldKey === key && 'ring-2 ring-primary',
    );

  return (
    <Card className="rounded-xl">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm">Rà soát &amp; Hiệu chỉnh OCR nội tuyến</CardTitle>
            <CardDescription>
              Chỉnh sửa các trường tô vàng và lưu để tính lại 3-Way Match ngay lập tức.
            </CardDescription>
          </div>
          <Badge variant={lowConfidenceKeys.size > 0 ? 'chestnut' : 'success'}>
            {lowConfidenceKeys.size > 0 ? `${lowConfidenceKeys.size} trường cần chú ý` : detail.documents.some(d=>d.boundingBoxes.length>0)?'Không có cảnh báo theo ngưỡng hiện tại':'Chưa đủ dữ liệu độ tin cậy'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <form aria-label={`Hiệu chỉnh tài liệu ${editorDocument?.filename ?? "Chưa có hóa đơn"}`} onChangeCapture={event=>{event.currentTarget.dataset.dirty="true";}} onSubmit={handleSaveOcr} className="grid gap-3">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="grid gap-1">
              <Label htmlFor="ocr-invoiceNumber">Số hóa đơn</Label>
              <Input
                id="ocr-invoiceNumber"
                ref={el => { fieldRefs.current.invoiceNumber = el; }}
                value={ocrDraft.invoiceNumber}
                onChange={e => setOcrDraft(prev => ({ ...prev, invoiceNumber: e.target.value }))}
                className={fieldInputClass('invoiceNumber')}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="ocr-invoiceSeries">Ký hiệu hóa đơn</Label>
              <Input
                id="ocr-invoiceSeries"
                ref={el => { fieldRefs.current.invoiceSeries = el; }}
                value={ocrDraft.invoiceSeries}
                onChange={e => setOcrDraft(prev => ({ ...prev, invoiceSeries: e.target.value }))}
                className={fieldInputClass('invoiceSeries')}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="ocr-vendorTaxCode">MST Người bán</Label>
              <Input
                id="ocr-vendorTaxCode"
                ref={el => { fieldRefs.current.vendorTaxCode = el; }}
                value={ocrDraft.vendorTaxCode}
                onChange={e => setOcrDraft(prev => ({ ...prev, vendorTaxCode: e.target.value }))}
                className={fieldInputClass('vendorTaxCode')}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="ocr-sellerBankAccount">Số tài khoản NCC</Label>
              <Input
                id="ocr-sellerBankAccount"
                ref={el => { fieldRefs.current.sellerBankAccount = el; }}
                value={ocrDraft.sellerBankAccount}
                onChange={e => setOcrDraft(prev => ({ ...prev, sellerBankAccount: e.target.value }))}
                className={fieldInputClass('sellerBankAccount')}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="ocr-issueDate">Ngày lập</Label>
              <Input
                id="ocr-issueDate"
                ref={el => { fieldRefs.current.issueDate = el; }}
                value={ocrDraft.issueDate}
                onChange={e => setOcrDraft(prev => ({ ...prev, issueDate: e.target.value }))}
                className={fieldInputClass('issueDate')}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="ocr-subtotalVnd">Tiền hàng (VND)</Label>
              <Input
                id="ocr-subtotalVnd"
                ref={el => { fieldRefs.current.subtotalVnd = el; }}
                value={ocrDraft.subtotalVnd}
                onChange={e => setOcrDraft(prev => ({ ...prev, subtotalVnd: e.target.value }))}
                className={cn('font-mono tabular-nums', fieldInputClass('subtotalVnd'))}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="ocr-vatAmountVnd">Thuế GTGT (VND)</Label>
              <Input
                id="ocr-vatAmountVnd"
                ref={el => { fieldRefs.current.vatAmountVnd = el; }}
                value={ocrDraft.vatAmountVnd}
                onChange={e => setOcrDraft(prev => ({ ...prev, vatAmountVnd: e.target.value }))}
                className={cn('font-mono tabular-nums', fieldInputClass('vatAmountVnd'))}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="ocr-totalVnd">Tổng thanh toán (VND)</Label>
              <Input
                id="ocr-totalVnd"
                ref={el => { fieldRefs.current.totalVnd = el; }}
                value={ocrDraft.totalVnd}
                onChange={e => setOcrDraft(prev => ({ ...prev, totalVnd: e.target.value }))}
                className={cn('font-mono tabular-nums', fieldInputClass('totalVnd'))}
              />
            </div>
          </div>

          {ocrDraft.lineItems.length > 0 && (
            <div className="grid gap-2">
              <Label>Chi tiết dòng hàng hóa đơn</Label>
              <div className="grid gap-2">
                {ocrDraft.lineItems.map((line, idx) => (
                  <div
                    key={line.lineNo}
                    className="grid gap-2 rounded-lg border border-border bg-muted/25 p-2.5 sm:grid-cols-[minmax(0,2fr)_72px_100px_110px]"
                  >
                    <Input
                      aria-label={`Mô tả dòng ${line.lineNo}`}
                      value={line.description}
                      onChange={e =>
                        setOcrDraft(prev => {
                          const next = [...prev.lineItems];
                          next[idx] = { ...next[idx], description: e.target.value };
                          return { ...prev, lineItems: next };
                        })
                      }
                      className={cn('h-8 text-xs', fieldInputClass(`line_${line.lineNo}_description`))}
                    />
                    <Input
                      aria-label={`Số lượng dòng ${line.lineNo}`}
                      value={line.quantity}
                      onChange={e =>
                        setOcrDraft(prev => {
                          const next = [...prev.lineItems];
                          next[idx] = { ...next[idx], quantity: e.target.value };
                          return { ...prev, lineItems: next };
                        })
                      }
                      className={cn('h-8 font-mono text-xs tabular-nums', fieldInputClass(`line_${line.lineNo}_quantity`))}
                    />
                    <Input
                      aria-label={`Đơn giá dòng ${line.lineNo}`}
                      value={line.unitPriceVnd}
                      onChange={e =>
                        setOcrDraft(prev => {
                          const next = [...prev.lineItems];
                          next[idx] = { ...next[idx], unitPriceVnd: e.target.value };
                          return { ...prev, lineItems: next };
                        })
                      }
                      className={cn('h-8 font-mono text-xs tabular-nums', fieldInputClass(`line_${line.lineNo}_unitPriceVnd`))}
                    />
                    <Input
                      aria-label={`Thành tiền dòng ${line.lineNo}`}
                      value={line.lineTotalVnd}
                      onChange={e =>
                        setOcrDraft(prev => {
                          const next = [...prev.lineItems];
                          next[idx] = { ...next[idx], lineTotalVnd: e.target.value };
                          return { ...prev, lineItems: next };
                        })
                      }
                      className={cn('h-8 font-mono text-xs tabular-nums', fieldInputClass(`line_${line.lineNo}_lineTotalVnd`))}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <ErrorMessage message={ocrError} />

          <Button type="submit" size="sm" disabled={savingOcr} data-testid="save-ocr-edits-btn" className="gap-1.5">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{savingOcr ? 'Đang lưu & đối chiếu lại…' : 'Lưu hiệu chỉnh OCR & Tính lại 3-Way Match'}</span>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
