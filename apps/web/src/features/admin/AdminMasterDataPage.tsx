import { useEffect, useState, type FormEventHandler } from 'react';
import { Plus } from 'lucide-react';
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
import { cn } from '../../shared/lib/cn';
import { formatVnd } from '../../shared/lib/format';

type MasterTab = 'vendors' | 'orders' | 'risk';

export function AdminMasterDataPage({ onNotice }: { onNotice: (text: string) => void }) {
  const [subTab, setSubTab] = useState<MasterTab>('vendors');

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

  const [polOcr, setPolOcr] = useState('85');
  const [polExceptions, setPolExceptions] = useState<string[]>([]);
  const [polName, setPolName] = useState('Chính sách chuẩn Doanh nghiệp');
  const [polPricePct, setPolPricePct] = useState('2');
  const [polQtyPct, setPolQtyPct] = useState('0');
  const [polAmountVnd, setPolAmountVnd] = useState('50000');
  useEffect(() => {
    const policy = policiesRes.data?.defaultPolicy;
    if (!policy) return;
    setPolName(policy.name); setPolPricePct(String(policy.priceTolerancePct)); setPolQtyPct(String(policy.qtyTolerancePct));
    setPolAmountVnd(String(policy.amountToleranceVnd)); setPolOcr(String(policy.ocrRequiredThreshold ?? 85)); setPolExceptions(policy.exceptionCodes ?? []);
  }, [policiesRes.data]);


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
        ocrRequiredThreshold: Number(polOcr),
        exceptionCodes: polExceptions as ('UNIT_PRICE_MISMATCH' | 'QTY_PO_MISMATCH' | 'QTY_EXCEEDS_GRN' | 'TOTAL_AMOUNT_MISMATCH')[],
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
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="m-0 text-xl font-bold tracking-tight text-foreground">Dữ liệu chuẩn doanh nghiệp</h1>
          <p className="mt-1 mb-0 text-sm text-muted-foreground">
            Quản trị Nhà cung cấp, STK ngân hàng xác thực (chống BEC), Đơn hàng PO, Phiếu nhập kho GRN, Watchlist MST và chính sách dung sai.
          </p>
        </div>

        <div role="tablist" aria-label="Nhóm dữ liệu chuẩn" className="inline-flex rounded-lg border border-border bg-muted/60 p-1">
          {[
            { id: 'vendors' as const, label: 'Nhà cung cấp & STK' },
            { id: 'orders' as const, label: 'Đơn hàng PO & GRN' },
            { id: 'risk' as const, label: 'Watchlist MST & Dung sai' },
          ].map(item => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={subTab === item.id}
              onClick={() => setSubTab(item.id)}
              className={cn(
                'h-8 cursor-pointer rounded-md px-3 text-xs font-semibold transition-colors',
                subTab === item.id
                  ? 'border border-border/70 bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <ErrorMessage message={formError} />

      {subTab === 'vendors' && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card className="rounded-xl">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Thêm Nhà cung cấp mới</CardTitle>
            </CardHeader>
            <CardContent className="text-xs">
              <form onSubmit={handleCreateVendor} className="grid gap-2.5">
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input placeholder="Mã NCC (VD: NCC-01)" value={vendorCode} onChange={e => setVendorCode(e.target.value)} required />
                  <Input placeholder="MST (10 hoặc 10-3 số)" value={vendorTaxCode} onChange={e => setVendorTaxCode(e.target.value)} required />
                </div>
                <Input placeholder="Tên công ty" value={vendorName} onChange={e => setVendorName(e.target.value)} required />
                <Input type="email" placeholder="Email liên hệ" value={vendorEmail} onChange={e => setVendorEmail(e.target.value)} required />
                <Button type="submit" size="sm" disabled={busy} className="w-fit gap-1.5">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Thêm Nhà cung cấp</span>
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="rounded-xl">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Tài khoản Ngân hàng Xác thực (Chống BEC)</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-xs">
              <div className="grid gap-1.5">
                <Label>Chọn Nhà cung cấp</Label>
                <AppSelect
                  ariaLabel="Chọn Nhà cung cấp"
                  value={selectedVendorId}
                  onValueChange={setSelectedVendorId}
                  options={[
                    { value: '', label: '— Chọn Nhà cung cấp —' },
                    ...vendors.map(v => ({ value: v.id, label: `${v.code} · ${v.name} (${v.taxCode})` })),
                  ]}
                />
              </div>

              {selectedVendorId && (
                <div className="grid gap-2.5 rounded-lg border border-border bg-muted/25 p-3">
                  <div className="grid gap-1.5">
                    {(bankAccountsRes.data?.bankAccounts ?? []).map(acc => (
                      <div key={acc.id} className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2">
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
                  <form onSubmit={handleAddBank} className="grid gap-2 border-t border-border pt-2.5">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input placeholder="Ngân hàng (VD: Vietcombank)" value={bankName} onChange={e => setBankName(e.target.value)} required />
                      <Input placeholder="Số tài khoản" value={bankAcct} onChange={e => setBankAcct(e.target.value)} required />
                    </div>
                    <Input placeholder="Tên chủ tài khoản" value={bankHolder} onChange={e => setBankHolder(e.target.value)} required />
                    <Button type="submit" size="sm" variant="outline" disabled={busy} className="w-fit">
                      Thêm STK xác thực
                    </Button>
                  </form>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {subTab === 'orders' && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card className="rounded-xl">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Đơn đặt hàng (Purchase Orders)</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-xs">
              <form onSubmit={handleCreatePo} className="grid gap-2 rounded-lg border border-border bg-muted/20 p-3">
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
                <Button type="submit" size="sm" disabled={busy || vendors.length === 0} className="w-fit">
                  Tạo PO mới
                </Button>
              </form>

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
                      <TableCell className="text-right font-mono text-xs tabular-nums">{formatVnd(po.totalVnd)}</TableCell>
                      <TableCell><Badge variant="secondary">{po.status}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card className="rounded-xl">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Phiếu nhập kho (GRN)</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-xs">
              <form onSubmit={handleCreateGrn} className="grid gap-2 rounded-lg border border-border bg-muted/20 p-3">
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
                <Button type="submit" size="sm" disabled={busy || purchaseOrders.length === 0} className="w-fit">
                  Tạo GRN mới
                </Button>
              </form>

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
                      <TableCell className="font-mono text-xs tabular-nums">{grn.lineItems.length}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      {subTab === 'risk' && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card className="rounded-xl">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Danh sách MST Rủi ro (Watchlist)</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-xs">
              <form onSubmit={handleAddWatchlist} className="grid gap-2 rounded-lg border border-border bg-muted/20 p-3">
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
                <Button type="submit" size="sm" variant="destructive" disabled={busy} className="w-fit">
                  Thêm vào Watchlist
                </Button>
              </form>

              <div className="grid gap-1.5">
                {(watchlistRes.data?.entries ?? []).map(entry => (
                  <div key={entry.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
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
                      className="h-7 px-2 text-rose-700 dark:text-rose-300"
                      onClick={() =>
                        void runAction(async () => {
                          await deleteMstWatchlistEntry(entry.id);
                          watchlistRes.reload();
                        }, 'Đã xóa MST khỏi danh sách cảnh báo.')
                      }
                    >
                      Xóa
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Chính sách Dung sai 3 chiều</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-xs">
              <form onSubmit={handleSavePolicy} className="grid gap-2.5">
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
                <Label htmlFor="policy-ocr-floor">Ngưỡng OCR bắt buộc của doanh nghiệp (%)</Label>
                <Input id="policy-ocr-floor" type="number" min={50} max={99} step={1} required value={polOcr} onChange={e => setPolOcr(e.target.value)} />
                <fieldset className="grid gap-2"><legend className="mb-2">Cho phép trình ngoại lệ khi đã xác minh căn cứ</legend>
                  {([['UNIT_PRICE_MISMATCH', 'Sai lệch đơn giá'], ['QTY_PO_MISMATCH', 'Sai lệch số lượng đặt hàng'], ['QTY_EXCEEDS_GRN', 'Vượt số lượng thực nhận'], ['TOTAL_AMOUNT_MISMATCH', 'Sai lệch tổng tiền']] as const).map(([code, label]) => <label key={code} className="flex items-center gap-2"><input type="checkbox" checked={polExceptions.includes(code)} onChange={e => setPolExceptions(current => e.target.checked ? [...current, code] : current.filter(c => c !== code))} />{label}</label>)}
                </fieldset>
                <p className="text-muted-foreground">Thiếu nguồn, OCR chưa xác nhận và cảnh báo gian lận luôn chặn cả trình thường lẫn ngoại lệ.</p>
                <Button type="submit" size="sm" variant="outline" disabled={busy} className="w-fit">
                  Lưu chính sách mặc định
                </Button>
              </form>
              <div className="grid gap-1.5">
                {(policiesRes.data?.policies ?? []).map(p => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/25 px-3 py-2 text-[11px]">
                    <span className="font-semibold">{p.name}</span>
                    <span className="font-mono tabular-nums">
                      Giá ±{p.priceTolerancePct}% · SL ±{p.qtyTolerancePct}% · Tiền ±{formatVnd(p.amountToleranceVnd)} · OCR {p.ocrRequiredThreshold ?? 85}% · {p.exceptionCodes?.length ?? 0} loại ngoại lệ
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
