import { useEffect, useId, useRef, useState, type FormEventHandler } from 'react';
import type {
  ReconciliationBundleDetail,
  ReconciliationBundleSummary,
  ReconciliationSseEvent,
} from '@pyneath/contracts';
import {
  getBundle,
  listBundles,
  postClarificationMessage,
  subscribeBundleStream,
  uploadBundles,
} from '../../shared/api/clients/reconciliation';
import { useResource } from '../../shared/api/useResource';
import type { AuthSession } from '../../shared/auth/auth';
import { XmlPdfPreviewer } from '../../shared/components/documents/XmlPdfPreviewer';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import { WorkspaceHeader } from '../../shared/components/WorkspaceHeader';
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
  Textarea,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import {
  BUNDLE_STATUS_META,
  formatDateTimeVi,
  RISK_LEVEL_META,
  ROLE_LABELS,
} from '../../shared/lib/format';

export function VendorPortalView({
  session,
  initialBundleId,
  onNotice,
}: {
  session: AuthSession;
  initialBundleId?: string;
  onNotice: (text: string) => void;
}) {
  const bundlesRes = useResource(() => listBundles());

  const [selectedId, setSelectedId] = useState<string | null>(initialBundleId ?? null);
  const [detail, setDetail] = useState<ReconciliationBundleDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [autoBundle, setAutoBundle] = useState(true);
  const [purchaseOrderId, setPurchaseOrderId] = useState('');
  const [resubmitParent, setResubmitParent] = useState<ReconciliationBundleSummary | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const [sseEvents, setSseEvents] = useState<ReconciliationSseEvent[]>([]);
  const [sseActiveBundleId, setSseActiveBundleId] = useState<string | null>(null);
  const [replyBodies, setReplyBodies] = useState<Record<string, string>>({});
  const [replyingThreadId, setReplyingThreadId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();
  const poInputId = useId();

  const bundles = bundlesRes.data?.bundles ?? [];

  useEffect(() => {
    if (!selectedId && bundles.length > 0) {
      setSelectedId(bundles[0].id);
    }
  }, [bundles, selectedId]);

  const loadDetail = async (bundleId: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await getBundle(bundleId);
      setDetail(res.bundle);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Không thể tải chi tiết bộ chứng từ.');
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId]);

  useEffect(() => {
    if (!sseActiveBundleId) return;
    const unsubscribe = subscribeBundleStream(
      sseActiveBundleId,
      event => {
        setSseEvents(prev => [...prev.slice(-9), event]);
        if (event.type === 'match_completed' || event.type === 'done') {
          bundlesRes.reload();
          if (selectedId === event.bundleId) {
            void loadDetail(event.bundleId);
          }
          if (event.type === 'done') {
            setSseActiveBundleId(null);
          }
        }
      },
      () => {
        setSseActiveBundleId(null);
      },
    );
    return unsubscribe;
  }, [sseActiveBundleId, selectedId]);

  const handleUpload: FormEventHandler<HTMLFormElement> = async event => {
    event.preventDefault();
    if (uploading || selectedFiles.length === 0) return;

    setUploading(true);
    setUploadError('');
    setSseEvents([]);

    try {
      const formData = new FormData();
      for (const file of selectedFiles) {
        formData.append('files', file);
      }
      formData.append('autoBundle', autoBundle ? 'true' : 'false');
      if (purchaseOrderId.trim()) formData.append('purchaseOrderId', purchaseOrderId.trim());
      if (resubmitParent) formData.append('parentBundleId', resubmitParent.id);

      const res = await uploadBundles(formData);
      const created = res.bundles[0];
      setSelectedFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setResubmitParent(null);
      bundlesRes.reload();

      if (created) {
        setSelectedId(created.id);
        setDetail(created);
        setSseActiveBundleId(created.id);
      }
      onNotice(
        res.bundles.length > 1
          ? `Đã tải lên và tách tự động ${res.bundles.length} bộ chứng từ.`
          : 'Đã tải lên bộ chứng từ và khởi chạy đối chiếu.',
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Tải lên chứng từ thất bại.');
    } finally {
      setUploading(false);
    }
  };

  const handleReply = async (threadId: string) => {
    const body = (replyBodies[threadId] ?? '').trim();
    if (!body || replyingThreadId) return;
    setReplyingThreadId(threadId);
    try {
      await postClarificationMessage(threadId, { body });
      setReplyBodies(prev => ({ ...prev, [threadId]: '' }));
      if (selectedId) await loadDetail(selectedId);
      onNotice('Đã gửi phản hồi làm rõ cho Kế toán.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Chưa thể gửi phản hồi.');
    } finally {
      setReplyingThreadId(null);
    }
  };

  return (
    <section className="flex flex-1 flex-col min-w-0" aria-labelledby="vendor-heading">
      <WorkspaceHeader
        icon="upload"
        title="Cổng Nhà cung cấp"
        headingId="vendor-heading"
        badge={<Badge variant="secondary">{session.organizationName}</Badge>}
        guide={{
          summary: 'Nộp hóa đơn XML/PDF/ảnh scan hoặc file nén ZIP, theo dõi tiến trình đối chiếu và trả lời yêu cầu làm rõ.',
          steps: [
            'Chọn nhiều tệp hoặc file .zip và bật Auto-Bundle để gom theo mã hóa đơn.',
            'Theo dõi tiến trình trích xuất & đối chiếu theo thời gian thực qua SSE.',
            'Trả lời các luồng làm rõ theo từng dòng hàng hoặc nộp lại phiên bản v2 nếu cần sửa.',
          ],
        }}
      />

      <div className="mx-auto grid w-full max-w-7xl gap-5 px-3 py-5 sm:px-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* Left Column: Batch Upload + Bundle List */}
        <div className="grid content-start gap-4 min-w-0">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">
                {resubmitParent
                  ? `Nộp lại phiên bản mới (v${resubmitParent.version + 1})`
                  : 'Nộp bộ chứng từ mới (Batch Upload)'}
              </CardTitle>
              <CardDescription>
                Hỗ trợ XML NĐ123/TT78, PDF, PNG/JPG và tệp nén .zip (tối đa 10 tệp).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleUpload} className="grid gap-3">
                {resubmitParent && (
                  <div className="flex items-center justify-between gap-2 rounded-[2px] border border-primary/40 bg-primary/10 px-3 py-2 text-xs">
                    <span className="font-medium text-foreground">
                      Kế thừa từ <strong className="font-mono">{resubmitParent.bundleCode}</strong> (v{resubmitParent.version})
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => setResubmitParent(null)}
                    >
                      Hủy
                    </Button>
                  </div>
                )}

                <div className="grid gap-1.5">
                  <Label htmlFor={fileInputId}>Chọn tệp chứng từ</Label>
                  <input
                    ref={fileInputRef}
                    id={fileInputId}
                    type="file"
                    multiple
                    accept=".xml,.pdf,.png,.jpg,.jpeg,.zip"
                    onChange={e => setSelectedFiles(Array.from(e.target.files ?? []))}
                    className="block w-full cursor-pointer rounded-[2px] border border-input bg-background px-2.5 py-2 text-xs text-foreground file:mr-2.5 file:cursor-pointer file:rounded-[2px] file:border-0 file:bg-primary/12 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-primary"
                  />
                  {selectedFiles.length > 0 && (
                    <p className="m-0 font-mono text-[11px] text-muted-foreground">
                      Đã chọn {selectedFiles.length} tệp: {selectedFiles.map(f => f.name).join(', ')}
                    </p>
                  )}
                </div>

                <div className="grid gap-1">
                  <Label htmlFor={poInputId}>Mã ID Đơn đặt hàng (PO) (tùy chọn)</Label>
                  <Input
                    id={poInputId}
                    value={purchaseOrderId}
                    onChange={e => setPurchaseOrderId(e.target.value)}
                    placeholder="Để trống để hệ thống tự ghép theo chứng từ"
                    className="h-8 font-mono text-xs"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                  <Checkbox
                    checked={autoBundle}
                    onCheckedChange={checked => setAutoBundle(checked === true)}
                    data-testid="vendor-autobundle-toggle"
                  />
                  <span>Auto-Bundle (tự động gom nhóm nhiều tệp / giải nén ZIP)</span>
                </label>

                <ErrorMessage message={uploadError} />

                <Button
                  type="submit"
                  disabled={uploading || selectedFiles.length === 0}
                  data-testid="vendor-upload-submit"
                  className="w-full gap-2"
                >
                  <StaticIcon name="upload" size={14} />
                  <span>{uploading ? 'Đang tải & phân tích…' : 'Nộp bộ chứng từ'}</span>
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Live SSE Progress */}
          {(sseActiveBundleId || sseEvents.length > 0) && (
            <Card data-testid="vendor-sse-progress">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xs">Tiến trình xử lý trực tiếp (SSE)</CardTitle>
                  <Badge variant={sseActiveBundleId ? 'default' : 'success'} dot>
                    {sseActiveBundleId ? 'Đang chạy' : 'Hoàn tất'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="grid gap-1.5 font-mono text-[11px]">
                {sseEvents.map((evt, idx) => (
                  <div key={`${evt.type}-${idx}`} className="rounded-[2px] border border-border/70 bg-muted/25 px-2.5 py-1.5">
                    {evt.type === 'stage' && <span>[{evt.stage}] {evt.messageVi}</span>}
                    {evt.type === 'ocr_progress' && (
                      <span>[OCR] {evt.filename}: {Math.round(evt.progress * 100)}%</span>
                    )}
                    {evt.type === 'match_completed' && (
                      <span>[3-Way Match] {evt.overallStatus} · Rủi ro: {evt.riskLevel}</span>
                    )}
                    {evt.type === 'done' && <span className="text-primary">[Hoàn tất] Trạng thái: {evt.status}</span>}
                    {evt.type === 'error' && <span className="text-destructive">[Lỗi] {evt.message}</span>}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Submitted Bundles List */}
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">Hồ sơ đã nộp ({bundles.length})</CardTitle>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Làm mới danh sách hồ sơ"
                  title="Làm mới danh sách hồ sơ"
                  className="h-7 px-2 text-xs"
                  onClick={bundlesRes.reload}
                >
                  <StaticIcon name="refresh" size={12} />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="grid gap-2">
              <ErrorMessage message={bundlesRes.error} retry={bundlesRes.reload} />
              {bundlesRes.loading ? (
                <p className="m-0 text-xs text-muted-foreground">Đang tải danh sách hồ sơ…</p>
              ) : bundles.length === 0 ? (
                <p className="m-0 text-xs text-muted-foreground">Chưa có bộ chứng từ nào được nộp.</p>
              ) : (
                bundles.map(bundle => {
                  const statusMeta = BUNDLE_STATUS_META[bundle.status];
                  const active = selectedId === bundle.id;
                  return (
                    <button
                      key={bundle.id}
                      type="button"
                      data-testid={`vendor-bundle-${bundle.id}`}
                      onClick={() => setSelectedId(bundle.id)}
                      className={cn(
                        'grid cursor-pointer gap-1 rounded-[2px] border p-2.5 text-left transition-colors',
                        active
                          ? 'border-primary bg-primary/10'
                          : 'border-border bg-background hover:bg-muted/40',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-foreground">
                          {bundle.bundleCode} · v{bundle.version}
                        </span>
                        <Badge variant={statusMeta.variant} dot>{statusMeta.label}</Badge>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <span>HĐ: {bundle.invoiceNumber ?? 'Đang trích xuất'}</span>
                        <span>{formatDateTimeVi(bundle.updatedAt)}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Selected Bundle Detail + Clarifications */}
        <div className="grid content-start gap-4 min-w-0">
          <ErrorMessage message={detailError} />
          {detailLoading ? (
            <Card>
              <CardContent className="p-6 text-xs text-muted-foreground">Đang tải chi tiết bộ chứng từ…</CardContent>
            </Card>
          ) : !detail ? (
            <Card>
              <CardContent className="p-8 text-center text-xs text-muted-foreground">
                Chọn một bộ chứng từ ở danh sách bên trái để xem kết quả trích xuất, đối chiếu và trao đổi làm rõ.
              </CardContent>
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="grid gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="font-mono text-base">
                          {detail.bundleCode} (v{detail.version})
                        </CardTitle>
                        <Badge variant={BUNDLE_STATUS_META[detail.status].variant} dot>
                          {BUNDLE_STATUS_META[detail.status].label}
                        </Badge>
                        <Badge variant={RISK_LEVEL_META[detail.riskLevel].variant}>
                          {RISK_LEVEL_META[detail.riskLevel].label}
                        </Badge>
                      </div>
                      <CardDescription>
                        Số hóa đơn: {detail.invoiceNumber ?? '—'} · MST: {detail.vendorTaxCode ?? '—'}
                        {detail.decisionReason ? ` · Lý do quyết định: ${detail.decisionReason}` : ''}
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-testid="vendor-resubmit-btn"
                      onClick={() => {
                        setResubmitParent(detail);
                        fileInputRef.current?.focus();
                      }}
                    >
                      <StaticIcon name="upload" size={13} className="mr-1.5" />
                      <span>Nộp lại phiên bản mới (v{detail.version + 1})</span>
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <XmlPdfPreviewer documents={detail.documents} />
                </CardContent>
              </Card>

              {/* Match Summary & Alerts */}
              {detail.matchResult && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Kết quả kiểm tra &amp; Tóm tắt đối chiếu</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-3 text-xs">
                    {detail.matchResult.aiTriageSummary && (
                      <p className="m-0 rounded-[2px] border border-border bg-muted/25 p-3 leading-relaxed text-foreground">
                        {detail.matchResult.aiTriageSummary}
                      </p>
                    )}

                    {detail.matchResult.discrepancies.length > 0 && (
                      <div className="grid gap-1.5">
                        <strong className="text-foreground">Sai lệch phát hiện:</strong>
                        {detail.matchResult.discrepancies.map((item, i) => (
                          <div key={`${item.code}-${i}`} className="rounded-[2px] border border-chestnut/40 bg-chestnut/10 px-3 py-2">
                            {item.messageVi}
                          </div>
                        ))}
                      </div>
                    )}

                    {detail.matchResult.fraudFindings.length > 0 && (
                      <div className="grid gap-1.5">
                        <strong className="text-destructive">Cảnh báo bảo mật / chứng từ:</strong>
                        {detail.matchResult.fraudFindings.map((flag, i) => (
                          <div key={`${flag.code}-${i}`} className="rounded-[2px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
                            <strong>{flag.titleVi}:</strong> {flag.detailVi}
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Clarification Threads */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    Trao đổi làm rõ theo dòng hàng ({detail.clarifications.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 text-xs">
                  {detail.clarifications.length === 0 ? (
                    <p className="m-0 text-muted-foreground">Chưa có yêu cầu làm rõ nào từ bộ phận Kế toán.</p>
                  ) : (
                    detail.clarifications.map(thread => (
                      <div key={thread.id} className="grid gap-2.5 rounded-[2px] border border-border p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2">
                          <strong className="text-foreground">{thread.subject}</strong>
                          <Badge variant={thread.status === 'resolved' ? 'success' : 'chestnut'}>
                            {thread.status === 'resolved' ? 'Đã giải quyết' : thread.status === 'vendor_replied' ? 'NCC đã phản hồi' : 'Đang mở'}
                          </Badge>
                        </div>

                        <div className="grid gap-2">
                          {thread.messages.map(msg => (
                            <div
                              key={msg.id}
                              className={cn(
                                'rounded-[2px] border px-3 py-2',
                                msg.authorRole === 'vendor'
                                  ? 'border-primary/35 bg-primary/[0.06]'
                                  : 'border-border bg-muted/25',
                              )}
                            >
                              <div className="mb-1 flex items-center justify-between text-[10.5px] text-muted-foreground">
                                <span className="font-semibold">
                                  {ROLE_LABELS[msg.authorRole] ?? msg.authorRole}
                                </span>
                                <span>{formatDateTimeVi(msg.createdAt)}</span>
                              </div>
                              <p className="m-0 whitespace-pre-wrap text-foreground">{msg.body}</p>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                          <Textarea
                            rows={2}
                            placeholder="Nhập giải trình hoặc đính chính từ Nhà cung cấp…"
                            value={replyBodies[thread.id] ?? ''}
                            onChange={e => setReplyBodies(prev => ({ ...prev, [thread.id]: e.target.value }))}
                            className="flex-1 text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={replyingThreadId === thread.id || !(replyBodies[thread.id] ?? '').trim()}
                            onClick={() => void handleReply(thread.id)}
                          >
                            <StaticIcon name="send" size={12} className="mr-1" />
                            <span>Gửi phản hồi</span>
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
