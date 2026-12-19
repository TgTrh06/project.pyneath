import { useState, type FormEventHandler } from 'react';
import {
  addMstWatchlistEntry,
  addVendorBankAccount,
  createGrn,
  createPurchaseOrder,
  createVendor,
  deleteMstWatchlistEntry,
  listMstWatchlist,
  listTolerancePolicies,
  listVendorBankAccounts,
  upsertTolerancePolicy,
} from '../../shared/api/clients/admin';
import {
  listGrns,
  listPurchaseOrders,
  listVendors,
} from '../../shared/api/clients/reconciliation';
import { useResource } from '../../shared/api/useResource';
import { StaticIcon } from '../../shared/components/icons/StaticIcons';
import {
  AppSelect,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ErrorMessage,
  Input,
  Label,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../shared/components/ui';
import { formatVnd } from '../../shared/lib/format';

export function AdminMasterDataTab({ onNotice }: { onNotice: (text: string) => void }) {
  const vendorsRes = useResource(listVendors);
  const watchlistRes = useResource(listMstWatchlist);
  const policiesRes = useResource(listTolerancePolicies);
  const posRes = useResource(listPurchaseOrders);
  const grnsRes = useResource(listGrns);

  const [selectedVendorId, setSelectedVendorId] = useState('');
  const bankAccountsRes = useResource(
    () => (selectedVendorId ? listVendorBankAccounts(selectedVendorId) : Promise.resolve({ bankAccounts: [] })),
    [selectedVendorId],
  );

  // Forms
  const [vendorCode, setVendorCode] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [vendorTaxCode, setVendorTaxCode] = useState('');
  const [vendorEmail, setVendorEmail] = useState('');

  const [bankName, setBankName] = useState('');
  const [bankAcct, setBankAcct] = useState('');
  const [bankHolder, setBankHolder] = useState('');

  const [watchMst, setWatchMst] = useState('');
  const [watchCompany, setWatchCompany] = useState('');
  const [watchRisk, setWatchRisk] = useState<'high' | 'critical'>('critical');
  const [watchReason, setWatchReason] = useState('');

  const [polName, setPolName] = useState('Chính sách chuẩn Doanh nghiệp');
  const [polPricePct, setPolPricePct] = useState('2');
  const [polQtyPct, setPolQtyPct] = useState('0');
  const [polAmountVnd, setPolAmountVnd] = useState('50000');

  const [poVendorId, setPoVendorId] = useState('');
  const [poNumber, setPoNumber] = useState('');
  const [poDesc, setPoDesc] = useState('');
  const [poQty, setPoQty] = useState('10');
  const [poPrice, setPoPrice] = useState('1000000');

  const [grnPoId, setGrnPoId] = useState('');
  const [grnNumber, setGrnNumber] = useState('');
  const [grnWarehouse, setGrnWarehouse] = useState('Kho Trung Tâm');
  const [grnDesc, setGrnDesc] = useState('');
  const [grnQty, setGrnQty] = useState('10');

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const vendors = vendorsRes.data?.vendors ?? [];
  const purchaseOrders = posRes.data?.purchaseOrders ?? [];

  const runAction = async (fn: () => Promise<void>, successMsg: string) => {
    if (busy) return;
    setBusy(true);
    setFormError('');
    try {
      await fn();
      onNotice(successMsg);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Thao tác thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateVendor: FormEventHandler<HTMLFormElement> = e => {
    e.preventDefault();
    void runAction(async () => {
      await createVendor({
        code: vendorCode.trim(),
        name: vendorName.trim(),
        taxCode: vendorTaxCode.trim(),
        email: vendorEmail.trim(),
      });
      setVendorCode('');
      setVendorName('');
      setVendorTaxCode('');
      setVendorEmail('');
      vendorsRes.reload();
    }, 'Đã thêm Nhà cung cấp mới.');
  };

  const handleAddBank: FormEventHandler<HTMLFormElement> = e => {
    e.preventDefault();
    if (!selectedVendorId) return;
    void runAction(async () => {
      await addVendorBankAccount(selectedVendorId, {
        bankName: bankName.trim(),
        accountNumber: bankAcct.trim(),
        accountHolder: bankHolder.trim(),
        isVerified: true,
        isPrimary: true,
      });
      setBankName('');
      setBankAcct('');
      setBankHolder('');
      bankAccountsRes.reload();
    }, 'Đã lưu tài khoản ngân hàng xác thực cho Nhà cung cấp.');
  };

  const handleAddWatchlist: FormEventHandler<HTMLFormElement> = e => {
    e.preventDefault();
    void runAction(async () => {
      await addMstWatchlistEntry({
        taxCode: watchMst.trim(),
        companyName: watchCompany.trim(),
        riskLevel: watchRisk,
        reason: watchReason.trim(),
      });
      setWatchMst('');
      setWatchCompany('');
      setWatchReason('');
      watchlistRes.reload();
    }, 'Đã cập nhật MST vào danh sách cảnh báo.');
  };

  const handleSavePolicy: FormEventHandler<HTMLFormElement> = e => {
    e.preventDefault();
    void runAction(async () => {
      await upsertTolerancePolicy({
        name: polName.trim(),
        priceTolerancePct: Number(polPricePct) || 0,
        qtyTolerancePct: Number(polQtyPct) || 0,
        amountToleranceVnd: Number.parseInt(polAmountVnd, 10) || 0,
        autoApproveMaxVnd: 0,
        isDefault: true,
      });
      policiesRes.reload();
    }, 'Đã lưu chính sách dung sai đối chiếu.');
  };

  const handleCreatePo: FormEventHandler<HTMLFormElement> = e => {
    e.preventDefault();
    const targetVendor = poVendorId || vendors[0]?.id;
    if (!targetVendor) return;
    void runAction(async () => {
      await createPurchaseOrder({
        vendorId: targetVendor,
        poNumber: poNumber.trim(),
        currency: 'VND',
        lineItems: [
          {
            lineNo: 1,
            sku: 'SKU-01',
            description: poDesc.trim(),
            unit: 'cái',
            quantity: Number(poQty) || 1,
            unitPriceVnd: Number.parseInt(poPrice, 10) || 0,
            vatRate: 10,
          },
        ],
      });
      setPoNumber('');
      setPoDesc('');
      posRes.reload();
    }, 'Đã tạo Đơn đặt hàng (PO) mới.');
  };

  const handleCreateGrn: FormEventHandler<HTMLFormElement> = e => {
    e.preventDefault();
    const targetPo = grnPoId || purchaseOrders[0]?.id;
    if (!targetPo) return;
    void runAction(async () => {
      await createGrn({
        purchaseOrderId: targetPo,
        grnNumber: grnNumber.trim(),
        warehouse: grnWarehouse.trim(),
        lineItems: [
          {
            lineNo: 1,
            description: grnDesc.trim(),
            receivedQty: Number(grnQty) || 0,
            unit: 'cái',
          },
        ],
      });
      setGrnNumber('');
      setGrnDesc('');
      grnsRes.reload();
    }, 'Đã ghi nhận Phiếu nhập kho (GRN).');
  };

  return (
    <div className="grid gap-5">
      <ErrorMessage message={formError} />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Vendors & Verified Bank Accounts */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Nhà cung cấp &amp; Tài khoản Ngân hàng Xác thực</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 text-xs">
            <form onSubmit={handleCreateVendor} className="grid gap-2 rounded-[2px] border border-border p-3">
              <strong className="text-foreground">Thêm Nhà cung cấp</strong>
              <div className="grid gap-2 sm:grid-cols-2">
                <Input placeholder="Mã NCC (VD: NCC-01)" value={vendorCode} onChange={e => setVendorCode(e.target.value)} required />
                <Input placeholder="MST (10 hoặc 10-3 số)" value={vendorTaxCode} onChange={e => setVendorTaxCode(e.target.value)} required />
              </div>
              <Input placeholder="Tên công ty" value={vendorName} onChange={e => setVendorName(e.target.value)} required />
              <Input type="email" placeholder="Email liên hệ" value={vendorEmail} onChange={e => setVendorEmail(e.target.value)} required />
              <Button type="submit" size="sm" disabled={busy}>
                <StaticIcon name="plus" size={13} className="mr-1" />
                <span>Thêm Nhà cung cấp</span>
              </Button>
            </form>

            <div className="grid gap-2">
              <Label>Chọn Nhà cung cấp để quản lý STK ngân hàng (Chống BEC)</Label>
              <AppSelect
                ariaLabel="Chọn Nhà cung cấp"
                value={selectedVendorId}
                onValueChange={setSelectedVendorId}
                options={[
                  { value: '', label: '— Chọn Nhà cung cấp —' },
                  ...vendors.map(v => ({ value: v.id, label: `${v.code} · ${v.name} (${v.taxCode})` })),
                ]}
              />

              {selectedVendorId && (
                <div className="grid gap-2 rounded-[2px] border border-border bg-muted/20 p-3">
                  <div className="grid gap-1.5">
                    {(bankAccountsRes.data?.bankAccounts ?? []).map(acc => (
                      <div key={acc.id} className="flex items-center justify-between rounded-[2px] border border-border bg-background px-2.5 py-1.5">
                        <div>
                          <div className="font-mono font-semibold">{acc.accountNumber} · {acc.bankName}</div>
                          <div className="text-[11px] text-muted-foreground">{acc.accountHolder}</div>
                        </div>
                        <Badge variant={acc.isVerified ? 'success' : 'chestnut'}>
                          {acc.isVerified ? 'Đã xác minh' : 'Chưa xác minh'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleAddBank} className="grid gap-2 border-t border-border pt-2">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input placeholder="Ngân hàng (VD: Vietcombank)" value={bankName} onChange={e => setBankName(e.target.value)} required />
                      <Input placeholder="Số tài khoản" value={bankAcct} onChange={e => setBankAcct(e.target.value)} required />
                    </div>
                    <Input placeholder="Tên chủ tài khoản" value={bankHolder} onChange={e => setBankHolder(e.target.value)} required />
                    <Button type="submit" size="sm" variant="outline" disabled={busy}>
                      Thêm STK xác thực
                    </Button>
                  </form>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* MST Watchlist & Tolerance Policy */}
        <div className="grid content-start gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Danh sách MST Rủi ro (Watchlist)</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-xs">
              <form onSubmit={handleAddWatchlist} className="grid gap-2 rounded-[2px] border border-border p-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input placeholder="Mã số thuế" value={watchMst} onChange={e => setWatchMst(e.target.value)} required />
                  <AppSelect
                    ariaLabel="Mức độ rủi ro MST"
                    value={watchRisk}
                    onValueChange={v => setWatchRisk(v as 'high' | 'critical')}
                    options={[
                      { value: 'critical', label: 'Nghiêm trọng (Critical)' },
                      { value: 'high', label: 'Cao (High)' },
                    ]}
                  />
                </div>
                <Input placeholder="Tên đơn vị (nếu có)" value={watchCompany} onChange={e => setWatchCompany(e.target.value)} />
                <Input placeholder="Lý do đưa vào danh sách cảnh báo" value={watchReason} onChange={e => setWatchReason(e.target.value)} required />
                <Button type="submit" size="sm" variant="destructive" disabled={busy}>
                  Thêm vào Watchlist
                </Button>
              </form>

              <div className="grid gap-1.5">
                {(watchlistRes.data?.entries ?? []).map(entry => (
                  <div key={entry.id} className="flex items-center justify-between gap-2 rounded-[2px] border border-border px-2.5 py-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold">{entry.taxCode}</span>
                        <Badge variant="destructive">{entry.riskLevel}</Badge>
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">{entry.reason}</div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-destructive"
                      onClick={() => void runAction(async () => {
                        await deleteMstWatchlistEntry(entry.id);
                        watchlistRes.reload();
                      }, 'Đã xóa MST khỏi danh sách cảnh báo.')}
                    >
                      Xóa
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Chính sách Dung sai 3 chiều</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-xs">
              <form onSubmit={handleSavePolicy} className="grid gap-2">
                <Input placeholder="Tên chính sách" value={polName} onChange={e => setPolName(e.target.value)} required />
                <div className="grid grid-cols-3 gap-2">
                  <div className="grid gap-1">
                    <Label>Lệch giá (%)</Label>
                    <Input value={polPricePct} onChange={e => setPolPricePct(e.target.value)} />
                  </div>
                  <div className="grid gap-1">
                    <Label>Lệch SL (%)</Label>
                    <Input value={polQtyPct} onChange={e => setPolQtyPct(e.target.value)} />
                  </div>
                  <div className="grid gap-1">
                    <Label>Lệch tiền (VND)</Label>
                    <Input value={polAmountVnd} onChange={e => setPolAmountVnd(e.target.value)} />
                  </div>
                </div>
                <Button type="submit" size="sm" variant="outline" disabled={busy}>
                  Lưu chính sách mặc định
                </Button>
              </form>
              {(policiesRes.data?.policies ?? []).map(p => (
                <div key={p.id} className="flex items-center justify-between rounded-[2px] border border-border bg-muted/20 px-2.5 py-1.5 text-[11px]">
                  <span className="font-semibold">{p.name}</span>
                  <span className="font-mono">
                    Giá ±{p.priceTolerancePct}% · SL ±{p.qtyTolerancePct}% · Tiền ±{formatVnd(p.amountToleranceVnd)}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Purchase Orders & GRNs */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Đơn đặt hàng (Purchase Orders)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-xs">
            <form onSubmit={handleCreatePo} className="grid gap-2 rounded-[2px] border border-border p-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <AppSelect
                  ariaLabel="Nhà cung cấp cho PO"
                  value={poVendorId || vendors[0]?.id || ''}
                  onValueChange={setPoVendorId}
                  options={
                    vendors.length > 0
                      ? vendors.map(v => ({ value: v.id, label: `${v.code} · ${v.name}` }))
                      : [{ value: '', label: 'Chưa có NCC' }]
                  }
                />
                <Input placeholder="Số PO (VD: PO-2026-001)" value={poNumber} onChange={e => setPoNumber(e.target.value)} required />
              </div>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_80px_110px]">
                <Input placeholder="Mô tả hàng hóa dòng 1" value={poDesc} onChange={e => setPoDesc(e.target.value)} required />
                <Input placeholder="SL" value={poQty} onChange={e => setPoQty(e.target.value)} required />
                <Input placeholder="Đơn giá VND" value={poPrice} onChange={e => setPoPrice(e.target.value)} required />
              </div>
              <Button type="submit" size="sm" disabled={busy || vendors.length === 0}>
                Tạo PO mới
              </Button>
            </form>

            <div
              tabIndex={0}
              className="overflow-x-auto rounded-[2px] border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Số PO</TableHead>
                    <TableHead className="text-right">Tổng tiền</TableHead>
                    <TableHead>Trạng thái</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {purchaseOrders.map(po => (
                    <TableRow key={po.id}>
                      <TableCell className="font-mono text-xs font-semibold">{po.poNumber}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{formatVnd(po.totalVnd)}</TableCell>
                      <TableCell><Badge variant="secondary">{po.status}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Phiếu nhập kho (GRN)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-xs">
            <form onSubmit={handleCreateGrn} className="grid gap-2 rounded-[2px] border border-border p-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <AppSelect
                  ariaLabel="PO liên kết cho GRN"
                  value={grnPoId || purchaseOrders[0]?.id || ''}
                  onValueChange={setGrnPoId}
                  options={
                    purchaseOrders.length > 0
                      ? purchaseOrders.map(po => ({ value: po.id, label: po.poNumber }))
                      : [{ value: '', label: 'Chưa có PO' }]
                  }
                />
                <Input placeholder="Số GRN (VD: GRN-2026-001)" value={grnNumber} onChange={e => setGrnNumber(e.target.value)} required />
              </div>
              <div className="grid gap-2 sm:grid-cols-[120px_minmax(0,1fr)_80px]">
                <Input placeholder="Kho nhận" value={grnWarehouse} onChange={e => setGrnWarehouse(e.target.value)} required />
                <Input placeholder="Mô tả hàng nhận" value={grnDesc} onChange={e => setGrnDesc(e.target.value)} required />
                <Input placeholder="SL thực nhận" value={grnQty} onChange={e => setGrnQty(e.target.value)} required />
              </div>
              <Button type="submit" size="sm" disabled={busy || purchaseOrders.length === 0}>
                Tạo GRN mới
              </Button>
            </form>

            <div
              tabIndex={0}
              className="overflow-x-auto rounded-[2px] border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Số GRN</TableHead>
                    <TableHead>Kho</TableHead>
                    <TableHead>Dòng hàng</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(grnsRes.data?.grns ?? []).map(grn => (
                    <TableRow key={grn.id}>
                      <TableCell className="font-mono text-xs font-semibold">{grn.grnNumber}</TableCell>
                      <TableCell className="text-xs">{grn.warehouse}</TableCell>
                      <TableCell className="font-mono text-xs">{grn.lineItems.length}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
