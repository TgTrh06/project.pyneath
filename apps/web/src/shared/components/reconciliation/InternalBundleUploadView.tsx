import { useEffect, useId, useMemo, useRef, useState, type FormEventHandler } from 'react';
import { FileUp, UploadCloud, X } from 'lucide-react';
import type { ReconciliationBundleSummary, ReconciliationSseEvent } from '@pyneath/contracts';
import {
  listGrns,
  listPurchaseOrders,
  listVendors,
  subscribeBundleStream,
  uploadBundles,
} from '../../api/clients/reconciliation';
import { useResource } from '../../api/useResource';
import { cn } from '../../lib/cn';
import {
  AppSelect,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  ErrorMessage,
  Label,
} from '../ui';

export function InternalBundleUploadView({
  roleLabel,
  resubmitParent,
  onClearResubmit,
  onBundleCreated,
  onUploaded,
  onNotice,
}: {
  roleLabel: string;
  resubmitParent: ReconciliationBundleSummary | null;
  onClearResubmit: () => void;
  onBundleCreated?: (bundleId: string) => void;
  onUploaded: (bundleId: string) => void;
  onNotice: (text: string) => void;
}) {
  const vendorsRes = useResource(listVendors);
  const posRes = useResource(listPurchaseOrders);
  const grnsRes = useResource(listGrns);

  const [vendorId, setVendorId] = useState(resubmitParent?.vendorId ?? '');
  const [purchaseOrderId, setPurchaseOrderId] = useState(resubmitParent?.purchaseOrderId ?? '');
  const [grnId, setGrnId] = useState(resubmitParent?.grnId ?? '');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [autoBundle, setAutoBundle] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [sseEvents, setSseEvents] = useState<ReconciliationSseEvent[]>([]);
  const [sseActiveBundleId, setSseActiveBundleId] = useState<string | null>(null);
  const [lastCreatedId, setLastCreatedId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();

  useEffect(() => {
    if (!resubmitParent) return;
    setVendorId(resubmitParent.vendorId ?? '');
    setPurchaseOrderId(resubmitParent.purchaseOrderId ?? '');
    setGrnId(resubmitParent.grnId ?? '');
  }, [resubmitParent]);

  useEffect(() => {
    if (!sseActiveBundleId) return;
    const unsubscribe = subscribeBundleStream(
      sseActiveBundleId,
      event => {
        setSseEvents(prev => [...prev.slice(-11), event]);
        if (event.type === 'done') {
          setSseActiveBundleId(null);
        }
      },
      () => {
        setSseActiveBundleId(null);
      },
    );
    return unsubscribe;
  }, [sseActiveBundleId]);

  const vendors = vendorsRes.data?.vendors ?? [];
  const allPos = posRes.data?.purchaseOrders ?? [];
  const allGrns = grnsRes.data?.grns ?? [];

  const filteredPos = useMemo(
    () => (vendorId ? allPos.filter(po => po.vendorId === vendorId) : allPos),
    [allPos, vendorId],
  );

  const filteredGrns = useMemo(() => {
    if (purchaseOrderId) return allGrns.filter(g => g.purchaseOrderId === purchaseOrderId);
    if (vendorId) return allGrns.filter(g => g.vendorId === vendorId);
    return allGrns;
  }, [allGrns, purchaseOrderId, vendorId]);

  const handleVendorChange = (nextVendorId: string) => {
    setVendorId(nextVendorId);
    if (purchaseOrderId && nextVendorId) {
      const po = allPos.find(p => p.id === purchaseOrderId);
      if (po && po.vendorId !== nextVendorId) setPurchaseOrderId('');
    }
    if (grnId && nextVendorId) {
      const grn = allGrns.find(g => g.id === grnId);
      if (grn && grn.vendorId !== nextVendorId) setGrnId('');
    }
  };

  const handlePoChange = (nextPoId: string) => {
    setPurchaseOrderId(nextPoId);
    if (nextPoId) {
      const po = allPos.find(p => p.id === nextPoId);
      if (po && !vendorId) setVendorId(po.vendorId);
      if (grnId) {
        const grn = allGrns.find(g => g.id === grnId);
        if (grn && grn.purchaseOrderId !== nextPoId) setGrnId('');
      }
    }
  };

  const handleSubmit: FormEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (selectedFiles.length === 0 || uploading) {
      setUploadError('Vui lòng chọn ít nhất 1 tệp chứng từ (XML, PDF, PNG, JPG hoặc ZIP).');
      return;
    }

    setUploading(true);
    setUploadError('');
    setSseEvents([]);

    try {
      const formData = new FormData();
      selectedFiles.forEach(file => formData.append('files', file));
      formData.append('autoBundle', autoBundle ? 'true' : 'false');
      if (vendorId) formData.append('vendorId', vendorId);
      if (purchaseOrderId) formData.append('purchaseOrderId', purchaseOrderId);
      if (grnId) formData.append('grnId', grnId);
      if (resubmitParent) formData.append('parentBundleId', resubmitParent.id);

      const res = await uploadBundles(formData);
      const created = res.bundles;
      setSelectedFiles([]);
      onClearResubmit();
      if (fileInputRef.current) fileInputRef.current.value = '';

      if (created.length > 0) {
        setLastCreatedId(created[0].id);
        setSseActiveBundleId(created[0].id);
        onBundleCreated?.(created[0].id);
        onNotice(`Đã tạo ${created.length} bộ chứng từ và khởi chạy đối chiếu 3 chiều.`);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Tải lên bộ chứng từ thất bại.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="m-0 text-xl font-bold tracking-tight text-foreground">Tạo giao dịch mới</h1>
          <Badge variant="secondary">{roleLabel}</Badge>
        </div>
        <p className="mt-1 mb-0 text-sm text-muted-foreground">
          Khởi tạo bộ chứng từ trực tiếp thay mặt doanh nghiệp: chọn Nhà cung cấp, liên kết PO/GRN (tùy chọn) và tải lên XML, PDF, ảnh scan hoặc .zip.
        </p>
      </div>

      <div className="grid gap-6">
        <Card className="rounded-xl">
          <CardHeader>
            <CardTitle className="text-base">Nộp bộ chứng từ &amp; Đối chiếu tự động</CardTitle>
            <CardDescription>
              Hỗ trợ tối đa 10 tệp mỗi lần gửi · Tự động kiểm tra toàn vẹn SHA-256, chữ ký số NĐ123 và đối chiếu 3 chiều.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="grid gap-4">
              {resubmitParent && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs">
                  <span className="font-medium text-amber-900 dark:text-amber-300">
                    Đang tạo phiên bản bổ sung <strong>v{resubmitParent.version + 1}</strong> cho hồ sơ{' '}
                    <strong className="font-mono">{resubmitParent.bundleCode}</strong>
                  </span>
                  <Button type="button" variant="ghost" size="sm" onClick={onClearResubmit} className="h-7 text-xs">
                    Hủy
                  </Button>
                </div>
              )}

              {/* Optional Vendor / PO / GRN selection */}
              <div className="grid gap-3 rounded-lg border border-border bg-muted/20 p-3.5 sm:grid-cols-3">
                <div className="grid gap-1">
                  <Label>Nhà cung cấp (tùy chọn)</Label>
                  <AppSelect
                    ariaLabel="Chọn Nhà cung cấp"
                    value={vendorId}
                    onValueChange={handleVendorChange}
                    options={[
                      { value: '', label: 'Tự nhận diện từ XML / MST' },
                      ...vendors.map(v => ({ value: v.id, label: `${v.code} · ${v.name}` })),
                    ]}
                  />
                </div>
                <div className="grid gap-1">
                  <Label>Đơn đặt hàng PO (tùy chọn)</Label>
                  <AppSelect
                    ariaLabel="Chọn Đơn đặt hàng PO"
                    value={purchaseOrderId}
                    onValueChange={handlePoChange}
                    options={[
                      { value: '', label: 'Tự khớp theo số PO' },
                      ...filteredPos.map(po => ({ value: po.id, label: po.poNumber })),
                    ]}
                  />
                </div>
                <div className="grid gap-1">
                  <Label>Phiếu nhập kho GRN (tùy chọn)</Label>
                  <AppSelect
                    ariaLabel="Chọn Phiếu nhập kho GRN"
                    value={grnId}
                    onValueChange={setGrnId}
                    options={[
                      { value: '', label: 'Tự khớp theo PO / Kho' },
                      ...filteredGrns.map(g => ({ value: g.id, label: `${g.grnNumber} (${g.warehouse})` })),
                    ]}
                  />
                </div>
              </div>

              <div
                onDragOver={e => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={e => {
                  e.preventDefault();
                  setDragActive(false);
                  const files = Array.from(e.dataTransfer.files);
                  if (files.length > 0) setSelectedFiles(files.slice(0, 10));
                }}
                className={cn(
                  'grid justify-items-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors',
                  dragActive ? 'border-primary bg-accent' : 'border-border bg-muted/25 hover:border-primary/50',
                )}
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <UploadCloud className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="grid gap-1">
                  <Label
                    htmlFor={fileInputId}
                    className="cursor-pointer text-sm font-semibold text-foreground hover:text-primary"
                  >
                    Chọn tệp chứng từ hoặc kéo thả vào đây
                  </Label>
                  <p className="m-0 text-xs text-muted-foreground">XML, PDF, PNG, JPG, ZIP (tối đa 10 tệp)</p>
                </div>
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  data-testid="internal-file-input"
                  type="file"
                  multiple
                  accept=".xml,.pdf,.png,.jpg,.jpeg,.zip"
                  onChange={e => {
                    const files = Array.from(e.target.files ?? []);
                    setSelectedFiles(files.slice(0, 10));
                    setUploadError('');
                  }}
                  className="sr-only"
                />
              </div>

              {selectedFiles.length > 0 && (
                <ul className="m-0 grid list-none gap-1.5 p-0">
                  {selectedFiles.map((file, idx) => (
                    <li
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-xs"
                    >
                      <span className="truncate font-mono text-foreground">{file.name}</span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                          {(file.size / 1024).toFixed(1)} KB
                        </span>
                        <button
                          type="button"
                          aria-label={`Bỏ tệp ${file.name}`}
                          onClick={() => setSelectedFiles(prev => prev.filter((_, i) => i !== idx))}
                          className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <label className="inline-flex w-fit cursor-pointer items-center gap-2 text-xs text-foreground">
                <Checkbox
                  checked={autoBundle}
                  onCheckedChange={checked => setAutoBundle(Boolean(checked))}
                />
                <span>Auto-Bundle (tự động gom nhóm / giải nén ZIP)</span>
              </label>

              <ErrorMessage message={uploadError} />

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  type="submit"
                  size="lg"
                  disabled={uploading || selectedFiles.length === 0}
                  data-testid="internal-upload-submit"
                  className="h-10 gap-2 font-semibold"
                >
                  <FileUp className="h-4 w-4" aria-hidden="true" />
                  <span>{uploading ? 'Đang tải lên & đối chiếu…' : 'Tạo giao dịch & Đối chiếu'}</span>
                </Button>
                {lastCreatedId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    data-testid="internal-open-created-btn"
                    onClick={() => onUploaded(lastCreatedId)}
                    className="h-10"
                  >
                    Mở hồ sơ vừa tạo
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Realtime SSE Feed */}
        {(sseEvents.length > 0 || sseActiveBundleId) && (
          <Card className="rounded-xl" data-testid="internal-sse-progress">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm">Tiến trình xử lý thời gian thực (SSE)</CardTitle>
                <Badge variant={sseActiveBundleId ? 'chestnut' : 'success'} dot>
                  {sseActiveBundleId ? 'Đang đối chiếu' : 'Hoàn tất'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="grid gap-1.5 font-mono text-[11px]">
              {sseEvents.map((ev, idx) => (
                <div
                  key={`${ev.type}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/35 px-3 py-1.5"
                >
                  <span className="font-semibold text-primary">{ev.type}</span>
                  <span className="truncate text-muted-foreground">
                    {'messageVi' in ev
                      ? ev.messageVi
                      : 'message' in ev
                        ? ev.message
                        : 'filename' in ev
                          ? `${ev.filename} (${Math.round(ev.progress * 100)}%)`
                          : 'status' in ev
                            ? ev.status
                            : ''}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
