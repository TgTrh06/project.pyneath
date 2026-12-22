import { useEffect, useId, useRef, useState, type FormEventHandler } from 'react';
import { FileUp, UploadCloud } from 'lucide-react';
import type { ReconciliationBundleSummary, ReconciliationSseEvent } from '@pyneath/contracts';
import { subscribeBundleStream, uploadBundles } from '../../shared/api/clients/reconciliation';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  ErrorMessage,
  Input,
  Label,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';

export function VendorUploadPage({
  resubmitParent,
  onClearResubmit,
  onBundleCreated,
  onUploaded,
  onNotice,
}: {
  resubmitParent: ReconciliationBundleSummary | null;
  onClearResubmit: () => void;
  onBundleCreated?: (bundleId: string) => void;
  onUploaded: (bundleId: string) => void;
  onNotice: (text: string) => void;
}) {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [autoBundle, setAutoBundle] = useState(true);
  const [purchaseOrderId, setPurchaseOrderId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [sseEvents, setSseEvents] = useState<ReconciliationSseEvent[]>([]);
  const [sseActiveBundleId, setSseActiveBundleId] = useState<string | null>(null);
  const [lastCreatedId, setLastCreatedId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();
  const poInputId = useId();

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
      if (purchaseOrderId.trim()) formData.append('purchaseOrderId', purchaseOrderId.trim());
      if (resubmitParent) formData.append('parentBundleId', resubmitParent.id);

      const res = await uploadBundles(formData);
      const created = res.bundles;
      setSelectedFiles([]);
      setPurchaseOrderId('');
      onClearResubmit();
      if (fileInputRef.current) fileInputRef.current.value = '';

      if (created.length > 0) {
        setLastCreatedId(created[0].id);
        setSseActiveBundleId(created[0].id);
        onBundleCreated?.(created[0].id);
        onNotice(`Đã nộp ${created.length} bộ chứng từ và khởi chạy đối chiếu 3 chiều.`);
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
        <h1 className="m-0 text-xl font-bold tracking-tight text-foreground">Nộp chứng từ mới</h1>
        <p className="mt-1 mb-0 text-sm text-muted-foreground">
          Kéo thả lô chứng từ hỗn tạp (XML NĐ123/TT78, PDF, ảnh scan hoặc .zip). Hệ thống tự phân loại và gom nhóm theo PO.
        </p>
      </div>

      <div className="grid gap-6">
        <Card className="rounded-xl">
          <CardHeader>
            <CardTitle className="text-base">Tải lên lô chứng từ (Batch Upload)</CardTitle>
            <CardDescription>
              Hỗ trợ tối đa 10 tệp mỗi lần gửi · Tự động kiểm tra toàn vẹn SHA-256 và đối chiếu 3 chiều.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="grid gap-4">
              {resubmitParent && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs">
                  <span className="font-medium text-amber-900 dark:text-amber-300">
                    Đang nộp phiên bản bổ sung <strong>v{resubmitParent.version + 1}</strong> cho hồ sơ{' '}
                    <strong className="font-mono">{resubmitParent.bundleCode}</strong>
                  </span>
                  <Button type="button" variant="ghost" size="sm" onClick={onClearResubmit} className="h-7 text-xs">
                    Hủy
                  </Button>
                </div>
              )}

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
                  if (files.length > 0) setSelectedFiles(files);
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
                  <Label htmlFor={fileInputId} className="cursor-pointer text-sm font-semibold text-foreground hover:text-primary">
                    Chọn tệp chứng từ hoặc kéo thả vào đây
                  </Label>
                  <p className="m-0 text-xs text-muted-foreground">XML, PDF, PNG, JPG, ZIP</p>
                </div>
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  data-testid="vendor-file-input"
                  type="file"
                  multiple
                  accept=".xml,.pdf,.png,.jpg,.jpeg,.zip,application/xml,text/xml,application/pdf,image/png,image/jpeg,application/zip"
                  onChange={e => setSelectedFiles(Array.from(e.target.files ?? []))}
                  className="sr-only"
                />
                {selectedFiles.length > 0 && (
                  <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                    {selectedFiles.map(file => (
                      <Badge key={`${file.name}-${file.size}`} variant="secondary" className="font-mono text-[11px]">
                        {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor={poInputId}>Mã ID Đơn đặt hàng (PO — tùy chọn)</Label>
                  <Input
                    id={poInputId}
                    value={purchaseOrderId}
                    onChange={e => setPurchaseOrderId(e.target.value)}
                    placeholder="Để trống để hệ thống tự khớp PO"
                    className="font-mono text-xs"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-foreground">
                    <Checkbox
                      checked={autoBundle}
                      onCheckedChange={checked => setAutoBundle(Boolean(checked))}
                    />
                    <span>Auto-Bundle (tự động gom nhóm / giải nén ZIP)</span>
                  </label>
                </div>
              </div>

              <ErrorMessage message={uploadError} />

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  type="submit"
                  size="lg"
                  disabled={uploading || selectedFiles.length === 0}
                  data-testid="vendor-upload-submit"
                  className="h-10 font-semibold"
                >
                  <FileUp className="h-4 w-4" aria-hidden="true" />
                  <span>{uploading ? 'Đang tải lên & đối chiếu…' : 'Nộp bộ chứng từ'}</span>
                </Button>
                {lastCreatedId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => onUploaded(lastCreatedId)}
                    className="h-10"
                  >
                    Mở hồ sơ vừa nộp
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Realtime SSE Feed */}
        {(sseEvents.length > 0 || sseActiveBundleId) && (
          <Card className="rounded-xl" data-testid="vendor-sse-progress">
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
                <div key={`${ev.type}-${idx}`} className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/35 px-3 py-1.5">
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
