import { useState } from 'react';
import {
  listGrns,
  listPurchaseOrders,
  listVendors,
} from '../../shared/api/clients/reconciliation';
import { useResource } from '../../shared/api/useResource';
import {
  Badge,
  ErrorMessage,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../shared/components/ui';
import { cn } from '../../shared/lib/cn';
import { formatDateTimeVi, formatVnd } from '../../shared/lib/format';

type RefTab = 'po' | 'grn' | 'vendor';

export function AccountantReferencesPage() {
  const [tab, setTab] = useState<RefTab>('po');
  const posRes = useResource(listPurchaseOrders);
  const grnsRes = useResource(listGrns);
  const vendorsRes = useResource(listVendors);

  const pos = posRes.data?.purchaseOrders ?? [];
  const grns = grnsRes.data?.grns ?? [];
  const vendors = vendorsRes.data?.vendors ?? [];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="m-0 text-xl font-bold tracking-tight text-foreground">Tra cứu PO, GRN &amp; Nhà cung cấp</h1>
          <p className="mt-1 mb-0 text-sm text-muted-foreground">
            Dữ liệu tham chiếu chỉ đọc phục vụ Kế toán đối chiếu 3 chiều. Để thêm hoặc chỉnh sửa, vui lòng liên hệ Quản trị viên.
          </p>
        </div>

        <div role="tablist" aria-label="Loại dữ liệu tham chiếu" className="inline-flex rounded-lg border border-border bg-muted/60 p-1">
          {[
            { id: 'po' as const, label: `Đơn đặt hàng (${pos.length})` },
            { id: 'grn' as const, label: `Phiếu nhập kho (${grns.length})` },
            { id: 'vendor' as const, label: `Nhà cung cấp (${vendors.length})` },
          ].map(item => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={cn(
                'h-8 cursor-pointer rounded-md px-3 text-xs font-semibold transition-colors',
                tab === item.id
                  ? 'border border-border/70 bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'po' && (
        <>
          <ErrorMessage message={posRes.error} retry={posRes.reload} />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Số PO</TableHead>
                <TableHead>Số dòng hàng</TableHead>
                <TableHead className="text-right">Tổng giá trị</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead>Ngày tạo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pos.map(po => (
                <TableRow key={po.id}>
                  <TableCell className="font-mono text-xs font-semibold text-primary">{po.poNumber}</TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">{po.lineItems.length}</TableCell>
                  <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">{formatVnd(po.totalVnd)}</TableCell>
                  <TableCell><Badge variant="secondary">{po.status}</Badge></TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums">{formatDateTimeVi(po.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}

      {tab === 'grn' && (
        <>
          <ErrorMessage message={grnsRes.error} retry={grnsRes.reload} />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Số GRN</TableHead>
                <TableHead>Kho nhận</TableHead>
                <TableHead>Số dòng hàng</TableHead>
                <TableHead>Ngày nhận</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {grns.map(grn => (
                <TableRow key={grn.id}>
                  <TableCell className="font-mono text-xs font-semibold text-primary">{grn.grnNumber}</TableCell>
                  <TableCell className="text-xs">{grn.warehouse}</TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">{grn.lineItems.length}</TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums">{formatDateTimeVi(grn.receivedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}

      {tab === 'vendor' && (
        <>
          <ErrorMessage message={vendorsRes.error} retry={vendorsRes.reload} />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mã NCC</TableHead>
                <TableHead>Tên doanh nghiệp</TableHead>
                <TableHead>Mã số thuế</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Trạng thái</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {vendors.map(vendor => (
                <TableRow key={vendor.id}>
                  <TableCell className="font-mono text-xs font-semibold text-primary">{vendor.code}</TableCell>
                  <TableCell className="text-xs font-medium">{vendor.name}</TableCell>
                  <TableCell className="font-mono text-xs">{vendor.taxCode}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{vendor.email}</TableCell>
                  <TableCell>
                    <Badge variant={vendor.status === 'active' ? 'success' : 'destructive'}>
                      {vendor.status === 'active' ? 'Đang hoạt động' : 'Tạm ngưng'}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </div>
  );
}
