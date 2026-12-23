import { listUploadDrafts } from '../../shared/api/clients/smart-upload';
import { vendorStatusLabel } from '../../shared/lib/format';
import { AdaptiveFilterToolbar } from '../../shared/components/AdaptiveFilterToolbar';
import { matchesSearch, matchesWork } from '../../shared/lib/workFilters';
import { TruncatedText } from '../../shared/components/TruncatedText';
import { useEffect, useState } from 'react';
import { FileUp, MessagesSquare, RefreshCw } from 'lucide-react';
import type { ReconciliationBundleSummary } from '@pyneath/contracts';
import {
  Badge,
  Button,
  Card,
  CardContent,
  ErrorMessage,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../shared/components/ui';
import { BUNDLE_STATUS_META, formatDateTimeVi, RISK_LEVEL_META } from '../../shared/lib/format';


export function VendorBundlesPage({
  bundles,
  loading,
  error,
  onReload,
  onSelectBundle,
  onGoUpload,
  onClarifications,
}: {
  bundles: ReconciliationBundleSummary[];
  loading: boolean;
  error: string;
  onReload: () => void;
  onSelectBundle: (id: string) => void;
  onGoUpload: () => void;
  onClarifications: () => void;
}) {
  const [draftCount, setDraftCount] = useState<number|null>(null);
  useEffect(()=>{let active=true;void listUploadDrafts().then(r=>{if(active)setDraftCount(r.drafts.filter(d=>!d.expired).length)}).catch(()=>undefined);return()=>{active=false}},[bundles]);
  const current=bundles.filter(b=>!b.replacementId);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const filtered = bundles.filter(b => matchesWork(b, filter, 'vendor') && matchesSearch(b, query));

  return (
    <div className="@container mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="m-0 text-2xl font-semibold tracking-tight text-foreground">Hồ sơ đã nộp</h1>
          <p className="mt-1 mb-0 text-sm text-muted-foreground">
            Theo dõi tiến độ đối chiếu và phản hồi yêu cầu từ doanh nghiệp.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Làm mới danh sách hồ sơ"
            title="Làm mới danh sách hồ sơ"
            onClick={onReload}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button variant="secondary" onClick={onClarifications}>
            <MessagesSquare size={16} aria-hidden="true" /> Giải trình
          </Button>
          <Button type="button" onClick={onGoUpload}>
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Nộp chứng từ mới</span>
          </Button>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Trung tâm việc cần làm">
        {[{label:'Cần bạn phản hồi',count:current.filter(b=>b.workReasons?.includes('reply_required')).length,action:onClarifications,hint:'Mở yêu cầu từ doanh nghiệp'},
          {label:'Chờ doanh nghiệp',count:current.filter(b=>b.workGroup==='waiting').length,action:()=>setFilter('waiting'),hint:'Đã gửi, đang xử lý'},
          {label:'Đã hoàn tất',count:current.filter(b=>b.workGroup==='completed').length,action:()=>setFilter('completed'),hint:'Xem kết quả và lịch sử'},
          {label:'Nháp đang lưu',count:draftCount,action:onGoUpload,hint:'Tiếp tục trước ngày hết hạn'}].map(item=><button type="button" onClick={item.action} key={item.label} className="min-w-0 rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40"><span className="text-xs font-medium text-muted-foreground">{item.label}</span><strong className="my-1 block text-2xl tabular-nums">{item.count??'—'}</strong><span className="text-xs text-muted-foreground">{item.hint}</span></button>)}
      </div>
      <AdaptiveFilterToolbar bundles={bundles} role="vendor" value={filter} onChange={setFilter} query={query} onQueryChange={setQuery} loading={loading} />

      <ErrorMessage message={error} retry={onReload} />

      <Card className="overflow-hidden rounded-xl">
        <CardContent className="p-0">
          {loading ? (
            <p className="m-0 p-8 text-center text-sm text-muted-foreground">Đang tải danh sách hồ sơ…</p>
          ) : filtered.length === 0 ? (
            <div className="grid justify-items-center gap-3 p-10 text-center">
              <p className="m-0 text-sm text-muted-foreground">Chưa có bộ chứng từ nào trong bộ lọc này.</p>
              <Button type="button" size="sm" onClick={onGoUpload}>Nộp chứng từ đầu tiên</Button>
            </div>
          ) : (
            <Table className="vendor-table" aria-label="Hồ sơ đã nộp">
              <TableHeader>
                <TableRow>
                  <TableHead>Mã hồ sơ</TableHead>
                  <TableHead>Số hóa đơn</TableHead>
                  <TableHead>Phiên bản</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Mức rủi ro</TableHead>
                  <TableHead>Cập nhật</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(bundle => {
                  const statusMeta = BUNDLE_STATUS_META[bundle.status];
                  const riskMeta = RISK_LEVEL_META[bundle.riskLevel];
                  return (
                    <TableRow
                      key={bundle.id}
                      data-testid={`vendor-bundle-${bundle.id}`}
                      onClick={() => onSelectBundle(bundle.id)}
                      className="cursor-pointer hover:bg-muted/50"
                    >
                      <TableCell className="font-mono font-semibold text-primary whitespace-nowrap tabular-nums">
                        <button type="button" className="cursor-pointer hover:underline" onClick={event => {
                          event.stopPropagation();
                          onSelectBundle(bundle.id);
                        }}>{bundle.bundleCode}</button>
                      </TableCell>
                      <TableCell data-label="Số hóa đơn" className="font-mono text-xs text-foreground">
                        <TruncatedText text={bundle.invoiceNumber ?? 'Đang trích xuất'} />
                      </TableCell>
                      <TableCell data-label="Phiên bản" className="font-mono text-xs tabular-nums">v{bundle.version}</TableCell>
                      <TableCell>
                        <Badge variant={bundle.replacementId?'secondary':statusMeta.variant} dot>{bundle.replacementId?'Đã có phiên mới':vendorStatusLabel(bundle.status)}</Badge>
                      </TableCell>
                      <TableCell data-label="Rủi ro">
                        <Badge variant={riskMeta.variant}>{riskMeta.label}</Badge>
                      </TableCell>
                      <TableCell data-label="Cập nhật" className="text-xs text-muted-foreground tabular-nums">
                        {formatDateTimeVi(bundle.updatedAt)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
