import { createHash, randomBytes } from 'node:crypto';
import type {
  DemoAccountDescriptor,
  DemoEvaluateResponse,
  DemoSampleDescriptor,
  DemoSandboxResponse,
} from '@verune/contracts';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { UnitOfWork } from '../../../shared/kernel/unit-of-work';
import type { AccountProvisioning } from '../../identity/public-api';
import {
  inferAllowedExpenseMimeType,
  inferExpenseDocType,
  validateMagicBytes,
} from '../domain/expenses';
import type {
  DocumentStoragePort,
  ExpenseAgentPort,
  ExpensesRepository,
} from './expenses.ports';

function buildMinimalInvoicePdf(lines: string[]): Buffer {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const textOps = lines
    .map((line, idx) => `BT /F1 ${idx === 0 ? 15 : 11} Tf 50 ${760 - idx * 24} Td (${esc(line)}) Tj ET`)
    .join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(textOps, 'utf8')} >>\nstream\n${textOps}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function buildSeedDecree123Xml(opts: {
  series: string;
  number: string;
  issueDate: string;
  sellerName: string;
  sellerTaxCode: string;
  sellerBankAccount?: string;
  sellerBankName?: string;
  buyerName: string;
  buyerTaxCode: string;
  mccqt?: string;
  signed: boolean;
  lines: Array<{
    no: number;
    sku: string;
    name: string;
    unit: string;
    qty: number;
    unitPrice: number;
    vatRate: number;
    total: number;
  }>;
  subtotal: number;
  vat: number;
  total: number;
}): Buffer {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const itemsXml = opts.lines
    .map(
      l =>
        `<HHDVu><STT>${l.no}</STT><MHHDVu>${esc(l.sku)}</MHHDVu><THHDVu>${esc(l.name)}</THHDVu><DVTinh>${esc(l.unit)}</DVTinh><SLuong>${l.qty}</SLuong><DGia>${l.unitPrice}</DGia><ThTien>${l.total}</ThTien><TSuat>${l.vatRate}%</TSuat></HHDVu>`,
    )
    .join('');
  const sigXml = opts.signed
    ? `<DSCKS><NBan><Signature><SignatureValue>VERUNE_DEMO_XMLDSIG_VALID</SignatureValue><KeyInfo><X509Data><X509SubjectName>CN=${esc(opts.sellerName)}, MST=${opts.sellerTaxCode}</X509SubjectName><X509Certificate>VERUNE_DEMO_CERT</X509Certificate></X509Data></KeyInfo></Signature></NBan><CQT><Signature><SignatureValue>CQT_DEMO_SIG</SignatureValue></Signature></CQT></DSCKS>`
    : '';
  const xml = `<?xml version="1.0" encoding="UTF-8"?><HDon><DLHDon><TTChung><KHMSHDon>1</KHMSHDon><KHHDon>${esc(opts.series)}</KHHDon><SHDon>${esc(opts.number)}</SHDon><NLap>${esc(opts.issueDate)}</NLap><DVTTe>VND</DVTTe></TTChung><NDHDon><NBan><Ten>${esc(opts.sellerName)}</Ten><MST>${esc(opts.sellerTaxCode)}</MST>${opts.sellerBankAccount ? `<STKNHang>${esc(opts.sellerBankAccount)}</STKNHang>` : ''}${opts.sellerBankName ? `<TNHang>${esc(opts.sellerBankName)}</TNHang>` : ''}</NBan><NMua><Ten>${esc(opts.buyerName)}</Ten><MST>${esc(opts.buyerTaxCode)}</MST></NMua><DSHHDVu>${itemsXml}</DSHHDVu><TToan><TgTCThue>${opts.subtotal}</TgTCThue><TgTThue>${opts.vat}</TgTThue><TgTTTBSo>${opts.total}</TgTTTBSo></TToan></NDHDon></DLHDon>${opts.mccqt ? `<MCCQT>${esc(opts.mccqt)}</MCCQT>` : ''}${sigXml}</HDon>`;
  return Buffer.from(xml, 'utf8');
}

export interface DemoConfigOptions {
  demoMode: boolean;
  adminEmail: string;
  adminPassword: string;
}

export interface DemoSandboxDeps {
  accounts: AccountProvisioning;
  repo: ExpensesRepository;
  uow: UnitOfWork;
  storage?: DocumentStoragePort;
  sandboxRateLimitMax?: number;
  sandboxRateLimitWindowMs?: number;
}

export const DEMO_ACCOUNTS_DEFAULTS = {
  accountantEmail: 'accountant@verune.vn',
  accountantPassword: 'VeruneDemo@2026',
  vendorEmail: 'vendor@verune.vn',
  vendorPassword: 'VeruneDemo@2026',
  riskyWatchlistMst: '0312345679',
} as const;

export class DemoService {
  private readonly sandboxHits = new Map<string, number[]>();
  private readonly evaluateHits = new Map<string, number[]>();

  constructor(
    private readonly agent: ExpenseAgentPort,
    private readonly config: DemoConfigOptions,
    private readonly sandboxDeps?: DemoSandboxDeps,
  ) {}

  getConfig(): { demoMode: boolean; accounts: DemoAccountDescriptor[] } {
    if (!this.config.demoMode) {
      return { demoMode: false, accounts: [] };
    }
    return {
      demoMode: true,
      accounts: [
        {
          role: 'admin',
          labelVi: 'Quản trị doanh nghiệp (Admin)',
          email: this.config.adminEmail,
          password: this.config.adminPassword,
        },
        {
          role: 'accountant',
          labelVi: 'Kế toán kiểm tra (Accountant)',
          email: DEMO_ACCOUNTS_DEFAULTS.accountantEmail,
          password: DEMO_ACCOUNTS_DEFAULTS.accountantPassword,
        },
        {
          role: 'vendor',
          labelVi: 'Nhà cung cấp (Vendor)',
          email: DEMO_ACCOUNTS_DEFAULTS.vendorEmail,
          password: DEMO_ACCOUNTS_DEFAULTS.vendorPassword,
        },
      ],
    };
  }

  async createSandboxOrganization(clientIp: string): Promise<DemoSandboxResponse> {
    if (!this.sandboxDeps) {
      throw new BusinessError('STATE_CONFLICT');
    }
    this.enforceSandboxRateLimit(clientIp);

    const { accounts, repo, uow, storage } = this.sandboxDeps;
    const tag = randomBytes(3).toString('hex');
    const code = tag.toUpperCase();
    const orgName = `Verune Demo Corp #${code}`;
    const taxCode = '0109998883';

    const adminPassword = `VrA-${randomBytes(5).toString('hex')}!9`;
    const accountantPassword = `VrK-${randomBytes(5).toString('hex')}!9`;
    const vendorPassword = `VrN-${randomBytes(5).toString('hex')}!9`;

    const adminEmail = `admin.${tag}@demo.verune.vn`;
    const accountantEmail = `ketoan.${tag}@demo.verune.vn`;
    const vendorEmail = `ncc.${tag}@demo.verune.vn`;

    const org = await uow.run(ctx =>
      accounts.createOrganization({ organizationName: orgName, taxCode }, ctx),
    );

    const primaryVendor = await repo.createVendor({
      organizationId: org.organizationId,
      code: 'NCC-001',
      name: 'Công ty TNHH Thiết Bị Văn Phòng Minh An',
      taxCode: '0312456782',
      email: vendorEmail,
    });
    const secondaryVendor = await repo.createVendor({
      organizationId: org.organizationId,
      code: 'NCC-002',
      name: 'Công ty Cổ phần Hạ Tầng Số Sao Việt',
      taxCode: '0100109106',
      email: `saoviet.${tag}@demo.verune.vn`,
    });

    const { adminUser: createdAdmin, accountantUser, vendorUser } = await uow.run(async ctx => {
      const adminUser = await accounts.createUserInTransaction(
        {
          organizationId: org.organizationId,
          email: adminEmail,
          fullName: 'Quản trị viên doanh nghiệp',
          password: adminPassword,
          role: 'admin',
          vendorId: null,
        },
        ctx,
      );
      const accountant = await accounts.createUserInTransaction(
        {
          organizationId: org.organizationId,
          email: accountantEmail,
          fullName: 'Nguyễn Minh Anh',
          password: accountantPassword,
          role: 'accountant',
          vendorId: null,
        },
        ctx,
      );
      const vendorAcc = await accounts.createUserInTransaction(
        {
          organizationId: org.organizationId,
          email: vendorEmail,
          fullName: 'Trần Hoàng Nam',
          password: vendorPassword,
          role: 'vendor',
          vendorId: primaryVendor.id,
        },
        ctx,
      );
      return { adminUser, accountantUser: accountant, vendorUser: vendorAcc };
    });

    await repo.createWatchlistEntry({
      organizationId: org.organizationId,
      taxCode: DEMO_ACCOUNTS_DEFAULTS.riskyWatchlistMst,
      companyName: 'Công ty TNHH Thương Mại Rủi Ro Mẫu',
      riskLevel: 'critical',
      reason: 'Doanh nghiệp thuộc diện cảnh báo rủi ro hóa đơn theo thông báo cơ quan thuế.',
      createdBy: createdAdmin.id,
    });

    const addDaysVnIso = (deltaDays: number): string => {
      const ms = Date.now() + 7 * 60 * 60 * 1000 + deltaDays * 86_400_000;
      return new Date(ms).toISOString().slice(0, 10);
    };

    const todayIso = addDaysVnIso(0);
    const seedExpenses = [
      {
        vendorId: primaryVendor.id,
        code: 'EXP-2026-1001',
        title: 'Thiết bị văn phòng & máy in đa năng Q4',
        description: 'Giao đợt 1 theo hợp đồng khung văn phòng phẩm (đã duyệt TT80).',
        expectedSubtotalVnd: 20000000,
        expectedVatVnd: 2000000,
        expectedTotalVnd: 22000000,
        vatRatePct: 10,
        dueDate: addDaysVnIso(10),
        kind: 'approved_clean' as const,
      },
      {
        vendorId: primaryVendor.id,
        code: 'EXP-2026-1002',
        title: 'Vật tư tiêu hao & mực in laser tháng này',
        description: 'Hóa đơn XML NĐ123 đã đối chiếu khớp 8 trường, chờ Quản trị viên phê duyệt.',
        expectedSubtotalVnd: 15000000,
        expectedVatVnd: 1200000,
        expectedTotalVnd: 16200000,
        vatRatePct: 8,
        dueDate: addDaysVnIso(6),
        kind: 'proposed_clean' as const,
      },
      {
        vendorId: secondaryVendor.id,
        code: 'EXP-2026-1003',
        title: 'Dịch vụ hạ tầng máy chủ & sao lưu Cloud',
        description: 'Phát hiện chênh lệch phí lưu trữ so với báo giá gốc.',
        expectedSubtotalVnd: 12000000,
        expectedVatVnd: 1200000,
        expectedTotalVnd: 13200000,
        vatRatePct: 10,
        dueDate: addDaysVnIso(4),
        kind: 'mismatch_amount' as const,
      },
      {
        vendorId: secondaryVendor.id,
        code: 'EXP-2026-1004',
        title: 'Gói tư vấn chuyển đổi số (Cảnh báo Watchlist MST)',
        description: 'Hóa đơn điện tử có dấu hiệu MST rủi ro & thiếu chữ ký số XML.',
        expectedSubtotalVnd: 18000000,
        expectedVatVnd: 1800000,
        expectedTotalVnd: 19800000,
        vatRatePct: 10,
        dueDate: addDaysVnIso(2),
        kind: 'fraud_watchlist' as const,
      },
      {
        vendorId: primaryVendor.id,
        code: 'EXP-2026-1005',
        title: 'Bảo trì hệ thống mạng nội bộ (Quá hạn nộp HĐ)',
        description: 'Cần nhà cung cấp Minh An bổ sung hóa đơn XML/PDF ngay.',
        expectedSubtotalVnd: 8500000,
        expectedVatVnd: 850000,
        expectedTotalVnd: 9350000,
        vatRatePct: 10,
        dueDate: addDaysVnIso(-12),
        kind: 'assigned_overdue' as const,
      },
      {
        vendorId: primaryVendor.id,
        code: 'EXP-2026-1006',
        title: 'Cung cấp giấy in & văn phòng phẩm đợt 2',
        description: 'Kéo thả hóa đơn XML/PDF ở Cổng Đối tác để kiểm tra trước NĐ123.',
        expectedSubtotalVnd: 6000000,
        expectedVatVnd: 480000,
        expectedTotalVnd: 6480000,
        vatRatePct: 8,
        dueDate: addDaysVnIso(5),
        kind: 'assigned_upcoming' as const,
      },
    ];

    const storeSeedFile = async (
      expenseId: string,
      filename: string,
      mimeType: string,
      content: Buffer,
      fallbackSeedTag: string,
    ): Promise<{
      byteSize: number;
      sha256: string;
      storageKey: string;
      storageBackend: 's3' | 'local';
    }> => {
      if (storage) {
        const stored = await storage.putObject({
          organizationId: org.organizationId,
          scope: `expense-${expenseId}`,
          filename,
          mimeType,
          content,
        });
        return {
          byteSize: stored.byteSize,
          sha256: stored.sha256,
          storageKey: stored.storageKey,
          storageBackend: stored.storageBackend,
        };
      }
      return {
        byteSize: content.byteLength,
        sha256: createHash('sha256').update(content).digest('hex'),
        storageKey: `${org.organizationId}/seed/${fallbackSeedTag}`,
        storageBackend: 'local',
      };
    };

    for (const item of seedExpenses) {
      const exp = await repo.createExpense({
        organizationId: org.organizationId,
        vendorId: item.vendorId,
        code: item.code,
        title: item.title,
        description: item.description,
        currency: 'VND',
        expectedSubtotalVnd: item.expectedSubtotalVnd,
        expectedVatVnd: item.expectedVatVnd,
        expectedTotalVnd: item.expectedTotalVnd,
        vatRatePct: item.vatRatePct,
        dueDate: item.dueDate,
        createdBy: createdAdmin.id,
      });

      if (item.kind === 'approved_clean') {
        const xmlBuf = buildSeedDecree123Xml({
          series: '1C26TMA',
          number: '00001001',
          issueDate: todayIso,
          sellerName: primaryVendor.name,
          sellerTaxCode: primaryVendor.taxCode,
          sellerBankAccount: '19036812345001',
          sellerBankName: 'Techcombank CN Hoàn Kiếm',
          buyerName: org.organizationName,
          buyerTaxCode: taxCode,
          mccqt: 'M1-26-VRUNE-00001001',
          signed: true,
          lines: [
            {
              no: 1,
              sku: 'PRN-HP404',
              name: 'Máy in laser đa năng HP LaserJet Pro',
              unit: 'Chiếc',
              qty: 2,
              unitPrice: 8000000,
              vatRate: 10,
              total: 16000000,
            },
            {
              no: 2,
              sku: 'TON-CF276',
              name: 'Hộp mực in laser chính hãng',
              unit: 'Hộp',
              qty: 4,
              unitPrice: 1000000,
              vatRate: 10,
              total: 4000000,
            },
          ],
          subtotal: 20000000,
          vat: 2000000,
          total: 22000000,
        });
        const stored = await storeSeedFile(
          exp.id,
          'HD-1C26TMA-00001001.xml',
          'application/xml',
          xmlBuf,
          '1001.xml',
        );
        const inv = await repo.createInvoiceVersion({
          organizationId: org.organizationId,
          expenseId: exp.id,
          filename: 'HD-1C26TMA-00001001.xml',
          mimeType: 'application/xml',
          ...stored,
          submittedBy: vendorUser.id,
        });
        await repo.updateInvoice(org.organizationId, inv.id, {
          extractedFields: {
            invoiceNumber: '00001001',
            invoiceSeries: '1C26TMA',
            issueDate: todayIso,
            sellerTaxCode: primaryVendor.taxCode,
            buyerTaxCode: taxCode,
            subtotalVnd: 20000000,
            vatAmountVnd: 2000000,
            totalVnd: 22000000,
          },
          templateCode: '1',
          taxAuthorityCode: 'M1-26-VRUNE-00001001',
          sellerBankAccount: '19036812345001',
          sellerBankName: 'Techcombank CN Hoàn Kiếm',
          hasDigitalSignature: true,
          signatureValid: true,
          signatureDetails: {
            sellerSigned: true,
            cqtSigned: true,
            signatureValid: true,
            subject: 'CN=CONG TY TNHH THIET BI VAN PHONG MINH AN, MST=0312456782',
          },
          lineItems: [
            {
              lineNo: 1,
              sku: 'PRN-HP404',
              description: 'Máy in laser đa năng HP LaserJet Pro',
              unit: 'Chiếc',
              quantity: 2,
              unitPriceVnd: 8000000,
              vatRate: 10,
              vatAmountVnd: 1600000,
              lineTotalVnd: 16000000,
              confidence: 0.99,
            },
            {
              lineNo: 2,
              sku: 'TON-CF276',
              description: 'Hộp mực in laser chính hãng',
              unit: 'Hộp',
              quantity: 4,
              unitPriceVnd: 1000000,
              vatRate: 10,
              vatAmountVnd: 400000,
              lineTotalVnd: 4000000,
              confidence: 0.99,
            },
          ],
          fieldConfidences: {
            invoiceNumber: 1,
            invoiceSeries: 1,
            issueDate: 1,
            sellerTaxCode: 1,
            buyerTaxCode: 1,
            subtotalVnd: 1,
            vatAmountVnd: 1,
            totalVnd: 1,
          },
          extractionProvider: 'xml_parser',
          matchStatus: 'matched',
          mismatchReasons: [],
          fraudFindings: [],
        });
        await repo.updateExpense(org.organizationId, exp.id, {
          activeInvoiceId: inv.id,
          status: 'approved',
          proposedBy: accountantUser.id,
          proposedAt: new Date(Date.now() - 3 * 3600_000),
          proposalNote: 'Đã đối chiếu XML NĐ123 & chứng từ giao hàng đầy đủ.',
          decidedBy: createdAdmin.id,
          decisionReason: 'Phê duyệt đủ điều kiện khấu trừ TT80.',
          decidedAt: new Date(Date.now() - 2 * 3600_000),
        });
      } else if (item.kind === 'proposed_clean') {
        const xmlBuf = buildSeedDecree123Xml({
          series: '1C26TMA',
          number: '00001002',
          issueDate: todayIso,
          sellerName: primaryVendor.name,
          sellerTaxCode: primaryVendor.taxCode,
          buyerName: org.organizationName,
          buyerTaxCode: taxCode,
          mccqt: 'M1-26-VRUNE-00001002',
          signed: true,
          lines: [
            {
              no: 1,
              sku: 'SUP-INK12',
              name: 'Bộ vật tư tiêu hao & mực in tháng 12 (VAT 8%)',
              unit: 'Gói',
              qty: 1,
              unitPrice: 15000000,
              vatRate: 8,
              total: 15000000,
            },
          ],
          subtotal: 15000000,
          vat: 1200000,
          total: 16200000,
        });
        const stored = await storeSeedFile(
          exp.id,
          'HD-1C26TMA-00001002.xml',
          'application/xml',
          xmlBuf,
          '1002.xml',
        );
        const inv = await repo.createInvoiceVersion({
          organizationId: org.organizationId,
          expenseId: exp.id,
          filename: 'HD-1C26TMA-00001002.xml',
          mimeType: 'application/xml',
          ...stored,
          submittedBy: vendorUser.id,
        });
        await repo.updateInvoice(org.organizationId, inv.id, {
          extractedFields: {
            invoiceNumber: '00001002',
            invoiceSeries: '1C26TMA',
            issueDate: todayIso,
            sellerTaxCode: primaryVendor.taxCode,
            buyerTaxCode: taxCode,
            subtotalVnd: 15000000,
            vatAmountVnd: 1200000,
            totalVnd: 16200000,
          },
          templateCode: '1',
          taxAuthorityCode: 'M1-26-VRUNE-00001002',
          hasDigitalSignature: true,
          signatureValid: true,
          signatureDetails: {
            sellerSigned: true,
            cqtSigned: true,
            signatureValid: true,
            subject: 'CN=CONG TY TNHH THIET BI VAN PHONG MINH AN, MST=0312456782',
          },
          lineItems: [
            {
              lineNo: 1,
              sku: 'SUP-INK12',
              description: 'Bộ vật tư tiêu hao & mực in tháng 12 (VAT 8%)',
              unit: 'Gói',
              quantity: 1,
              unitPriceVnd: 15000000,
              vatRate: 8,
              vatAmountVnd: 1200000,
              lineTotalVnd: 15000000,
              confidence: 0.99,
            },
          ],
          extractionProvider: 'xml_parser',
          matchStatus: 'matched',
          mismatchReasons: [],
          fraudFindings: [],
        });
        await repo.updateExpense(org.organizationId, exp.id, {
          activeInvoiceId: inv.id,
          status: 'proposed',
          proposedBy: accountantUser.id,
          proposedAt: new Date(Date.now() - 45 * 60_000),
          proposalNote: 'Khớp sạch 8/8 trường NĐ123 (thuế suất 8%). Đề xuất Quản trị viên duyệt chi.',
        });
      } else if (item.kind === 'mismatch_amount') {
        const pdfBuf = buildMinimalInvoicePdf([
          'HOA DON GIA TRI GIA TANG (BAN HIEN THI PDF MAU)',
          `Ky hieu: 1C26TSV  |  So hoa don: 00004819  |  Ngay lap: ${todayIso}`,
          `Ben ban: Cong ty Co phan Ha Tang So Sao Viet  |  MST: ${secondaryVendor.taxCode}`,
          `Ben mua: ${org.organizationName}  |  MST: ${taxCode}`,
          '---------------------------------------------------------------------',
          '1. Dich vu ha tang may chu & sao luu Cloud (thang 12) : 12,500,000 VND',
          'Thue suat GTGT: 10%  |  Tien thue GTGT               :  1,250,000 VND',
          'TONG TIEN THANH TOAN                                  : 13,750,000 VND',
          '---------------------------------------------------------------------',
          'Luu y: Chenh +550,000 VND so voi du kien 13,200,000 VND (Verune Demo).',
        ]);
        const stored = await storeSeedFile(
          exp.id,
          'HD-SaoViet-Cloud-1003.pdf',
          'application/pdf',
          pdfBuf,
          '1003.pdf',
        );
        const inv = await repo.createInvoiceVersion({
          organizationId: org.organizationId,
          expenseId: exp.id,
          filename: 'HD-SaoViet-Cloud-1003.pdf',
          mimeType: 'application/pdf',
          ...stored,
          submittedBy: accountantUser.id,
        });
        await repo.updateInvoice(org.organizationId, inv.id, {
          extractedFields: {
            invoiceNumber: '00004819',
            invoiceSeries: '1C26TSV',
            issueDate: todayIso,
            sellerTaxCode: secondaryVendor.taxCode,
            buyerTaxCode: taxCode,
            subtotalVnd: 12500000,
            vatAmountVnd: 1250000,
            totalVnd: 13750000,
          },
          fieldConfidences: {
            invoiceNumber: 0.96,
            invoiceSeries: 0.95,
            issueDate: 0.94,
            sellerTaxCode: 0.97,
            buyerTaxCode: 0.95,
            subtotalVnd: 0.78,
            vatAmountVnd: 0.81,
            totalVnd: 0.79,
          },
          extractionProvider: 'pdf_text',
          matchStatus: 'mismatch',
          mismatchReasons: [
            {
              code: 'SUBTOTAL_MISMATCH',
              field: 'subtotalVnd',
              expected: 12000000,
              actual: 12500000,
              deltaVnd: 500000,
              messageVi: 'Tiền trước thuế trên hóa đơn (12.500.000 ₫) chênh +500.000 ₫ so với dự kiến.',
            },
            {
              code: 'TOTAL_MISMATCH',
              field: 'totalVnd',
              expected: 13200000,
              actual: 13750000,
              deltaVnd: 550000,
              messageVi: 'Tổng thanh toán chênh +550.000 ₫ vượt ngưỡng dung sai.',
            },
          ],
          fraudFindings: [],
        });
        await repo.updateExpense(org.organizationId, exp.id, {
          activeInvoiceId: inv.id,
          status: 'mismatch',
        });
        if (repo.createComment) {
          await repo.createComment({
            organizationId: org.organizationId,
            expenseId: exp.id,
            authorId: accountantUser.id,
            authorName: accountantUser.fullName,
            authorRole: 'accountant',
            body: 'Hóa đơn chênh +550.000 ₫ so với hợp đồng tháng 12, nhờ đối tác kiểm tra lại phụ lục băng thông.',
          });
        }
      } else if (item.kind === 'fraud_watchlist') {
        const xmlBuf = buildSeedDecree123Xml({
          series: '1C26TRR',
          number: '00009901',
          issueDate: todayIso,
          sellerName: 'Công ty TNHH Thương Mại Rủi Ro Mẫu',
          sellerTaxCode: DEMO_ACCOUNTS_DEFAULTS.riskyWatchlistMst,
          buyerName: org.organizationName,
          buyerTaxCode: taxCode,
          signed: false,
          lines: [
            {
              no: 1,
              sku: 'ADV-DX01',
              name: 'Gói tư vấn chuyển đổi số (Mẫu cảnh báo Fraud Shield)',
              unit: 'Gói',
              qty: 1,
              unitPrice: 18000000,
              vatRate: 10,
              total: 18000000,
            },
          ],
          subtotal: 18000000,
          vat: 1800000,
          total: 19800000,
        });
        const stored = await storeSeedFile(
          exp.id,
          'HD-RuiRo-Watchlist-1004.xml',
          'application/xml',
          xmlBuf,
          '1004.xml',
        );
        const inv = await repo.createInvoiceVersion({
          organizationId: org.organizationId,
          expenseId: exp.id,
          filename: 'HD-RuiRo-Watchlist-1004.xml',
          mimeType: 'application/xml',
          ...stored,
          submittedBy: accountantUser.id,
        });
        await repo.updateInvoice(org.organizationId, inv.id, {
          extractedFields: {
            invoiceNumber: '00009901',
            invoiceSeries: '1C26TRR',
            issueDate: todayIso,
            sellerTaxCode: DEMO_ACCOUNTS_DEFAULTS.riskyWatchlistMst,
            buyerTaxCode: taxCode,
            subtotalVnd: 18000000,
            vatAmountVnd: 1800000,
            totalVnd: 19800000,
          },
          templateCode: '1',
          hasDigitalSignature: false,
          signatureValid: false,
          extractionProvider: 'xml_parser',
          matchStatus: 'mismatch',
          mismatchReasons: [
            {
              code: 'SELLER_TAX_CODE_MISMATCH',
              field: 'sellerTaxCode',
              expected: secondaryVendor.taxCode,
              actual: DEMO_ACCOUNTS_DEFAULTS.riskyWatchlistMst,
              messageVi: `MST người bán (${DEMO_ACCOUNTS_DEFAULTS.riskyWatchlistMst}) không khớp NCC đã đăng ký.`,
            },
          ],
          fraudFindings: [
            {
              code: 'MST_WATCHLIST_HIT',
              severity: 'critical',
              titleVi: 'MST nằm trong Watchlist rủi ro',
              detailVi: `MST ${DEMO_ACCOUNTS_DEFAULTS.riskyWatchlistMst} nằm trong Watchlist doanh nghiệp rủi ro về hóa đơn.`,
              evidence: { taxCode: DEMO_ACCOUNTS_DEFAULTS.riskyWatchlistMst },
            },
            {
              code: 'MISSING_DIGITAL_SIGNATURE',
              severity: 'high',
              titleVi: 'Thiếu chữ ký số điện tử XML',
              detailVi: 'Tệp XML không có thẻ chữ ký số điện tử hợp lệ (<DSCKS>/<Signature>).',
              evidence: { hasDigitalSignature: false },
            },
          ],
        });
        await repo.updateExpense(org.organizationId, exp.id, {
          activeInvoiceId: inv.id,
          status: 'mismatch',
        });
      }
    }

    await repo.appendAuditEvent({
      organizationId: org.organizationId,
      actorId: createdAdmin.id,
      actorRole: 'admin',
      action: 'ORGANIZATION_INITIALIZED',
      targetType: 'organization',
      targetId: org.organizationId,
      payload: { seededVendors: 2, seededExpenses: seedExpenses.length },
    });

    return {
      organizationId: org.organizationId,
      organizationName: org.organizationName,
      taxCode: org.taxCode,
      seededVendorsCount: 2,
      seededExpensesCount: seedExpenses.length,
      accounts: [
        {
          role: 'admin',
          labelVi: 'Quản trị viên (Admin)',
          email: adminEmail,
          password: adminPassword,
        },
        {
          role: 'accountant',
          labelVi: 'Kế toán (Accountant)',
          email: accountantEmail,
          password: accountantPassword,
        },
        {
          role: 'vendor',
          labelVi: 'Nhà cung cấp (Vendor)',
          email: vendorEmail,
          password: vendorPassword,
        },
      ],
    };
  }

  async listSamples(): Promise<DemoSampleDescriptor[]> {
    return this.agent.listDemoSamples();
  }

  async downloadSample(sampleId: string) {
    const file = await this.agent.downloadDemoSample(sampleId);
    if (!file) throw new BusinessError('NOT_FOUND');
    return file;
  }

  async evaluateSample(sampleId: string, clientIp = 'unknown'): Promise<DemoEvaluateResponse> {
    this.enforceEvaluateRateLimit(clientIp);
    const samples = await this.agent.listDemoSamples();
    const sample = samples.find(item => item.id === sampleId);
    if (!sample) throw new BusinessError('NOT_FOUND');
    const file = await this.agent.downloadDemoSample(sampleId);
    if (!file) throw new BusinessError('NOT_FOUND');

    const docType = inferExpenseDocType(file.filename, file.mimeType);
    const extracted = await this.agent.extract({
      filename: file.filename,
      mimeType: file.mimeType,
      docType,
      content: file.content,
    });
    const match = await this.agent.match({
      expected: {
        code: sample.id,
        expectedSubtotalVnd: sample.expectedSubtotalVnd,
        expectedVatVnd: sample.expectedVatVnd,
        expectedTotalVnd: sample.expectedTotalVnd,
        vendorTaxCode: sample.vendorTaxCode,
        buyerTaxCode: sample.buyerTaxCode,
        currency: 'VND',
      },
      extracted: extracted.fields,
      runFraudShield: true,
      hasDigitalSignature: extracted.hasDigitalSignature,
      watchlistTaxCodes: [DEMO_ACCOUNTS_DEFAULTS.riskyWatchlistMst],
    });

    return {
      sample,
      extractionProvider: extracted.provider,
      extractedFields: extracted.fields,
      templateCode: extracted.templateCode ?? null,
      taxAuthorityCode: extracted.taxAuthorityCode ?? null,
      hasDigitalSignature: extracted.hasDigitalSignature,
      signatureValid: extracted.signatureValid ?? null,
      signatureDetails: extracted.signatureDetails ?? null,
      lineItems: extracted.lineItems ?? [],
      fieldConfidences: extracted.fieldConfidences ?? {},
      matchStatus: match.matchStatus,
      mismatchReasons: match.mismatchReasons,
      fraudFindings: match.fraudFindings,
      withinTolerance: match.withinTolerance,
      deltaTotalVnd: match.deltaTotalVnd,
    };
  }

  async evaluateUpload(
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    clientIp = 'unknown',
  ): Promise<DemoEvaluateResponse> {
    this.enforceEvaluateRateLimit(clientIp);
    const safeMime = inferAllowedExpenseMimeType(file.originalname, file.mimetype);
    if (!safeMime) {
      throw new BusinessError('VALIDATION_FAILED', {
        message: 'Chỉ hỗ trợ định dạng hóa đơn XML, PDF, JPG hoặc PNG.',
      });
    }
    if (file.size <= 0 || file.size > 25 * 1024 * 1024) {
      throw new BusinessError('VALIDATION_FAILED', {
        message: 'Kích thước tệp phải lớn hơn 0 byte và không vượt quá 25 MB.',
      });
    }
    if (!validateMagicBytes(safeMime, file.buffer)) {
      throw new BusinessError('VALIDATION_FAILED', {
        message: 'Nội dung tệp không khớp định dạng XML/PDF/JPG/PNG hợp lệ.',
      });
    }

    const docType = inferExpenseDocType(file.originalname, safeMime);
    const extracted = await this.agent.extract({
      filename: file.originalname,
      mimeType: safeMime,
      docType,
      content: file.buffer,
    });

    const ext = extracted.fields;
    const match = await this.agent.match({
      expected: {
        code: 'USER-UPLOAD',
        expectedSubtotalVnd: ext.subtotalVnd,
        expectedVatVnd: ext.vatAmountVnd,
        expectedTotalVnd: ext.totalVnd || ext.subtotalVnd + ext.vatAmountVnd,
        vendorTaxCode: ext.sellerTaxCode,
        buyerTaxCode: ext.buyerTaxCode,
        currency: 'VND',
      },
      extracted: ext,
      runFraudShield: true,
      hasDigitalSignature: extracted.hasDigitalSignature,
      watchlistTaxCodes: [DEMO_ACCOUNTS_DEFAULTS.riskyWatchlistMst],
    });

    const syntheticSample: DemoSampleDescriptor = {
      id: 'user-upload',
      filename: file.originalname,
      mimeType: safeMime,
      titleVi: file.originalname,
      subtitleVi: 'Tệp hóa đơn người dùng tải lên trực tiếp để kiểm tra tạm thời (không lưu trữ).',
      category:
        match.fraudFindings.length > 0
          ? 'fraud'
          : match.matchStatus === 'mismatch'
            ? 'mismatch'
            : 'clean',
      expectedSubtotalVnd: ext.subtotalVnd,
      expectedVatVnd: ext.vatAmountVnd,
      expectedTotalVnd: ext.totalVnd,
      vendorTaxCode: ext.sellerTaxCode,
      buyerTaxCode: ext.buyerTaxCode,
    };

    return {
      sample: syntheticSample,
      extractionProvider: extracted.provider,
      extractedFields: ext,
      templateCode: extracted.templateCode ?? null,
      taxAuthorityCode: extracted.taxAuthorityCode ?? null,
      hasDigitalSignature: extracted.hasDigitalSignature,
      signatureValid: extracted.signatureValid ?? null,
      signatureDetails: extracted.signatureDetails ?? null,
      lineItems: extracted.lineItems ?? [],
      fieldConfidences: extracted.fieldConfidences ?? {},
      matchStatus: match.matchStatus,
      mismatchReasons: match.mismatchReasons,
      fraudFindings: match.fraudFindings,
      withinTolerance: match.withinTolerance,
      deltaTotalVnd: match.deltaTotalVnd,
    };
  }

  private enforceEvaluateRateLimit(clientIp: string): void {
    const max = 30;
    const windowMs = 60 * 1000;
    const now = Date.now();
    const cutoff = now - windowMs;
    const key = clientIp || 'unknown';
    const existing = (this.evaluateHits.get(key) ?? []).filter(ts => ts > cutoff);
    if (existing.length >= max) {
      throw new BusinessError('RATE_LIMITED');
    }
    existing.push(now);
    this.evaluateHits.set(key, existing);
    if (this.evaluateHits.size > 500) {
      for (const [ip, hits] of this.evaluateHits.entries()) {
        const recent = hits.filter(ts => ts > cutoff);
        if (recent.length === 0) this.evaluateHits.delete(ip);
        else this.evaluateHits.set(ip, recent);
      }
    }
  }

  private enforceSandboxRateLimit(clientIp: string): void {
    const max = this.sandboxDeps?.sandboxRateLimitMax ?? 5;
    const windowMs = this.sandboxDeps?.sandboxRateLimitWindowMs ?? 15 * 60 * 1000;
    const now = Date.now();
    const cutoff = now - windowMs;
    const key = clientIp || 'unknown';
    const existing = (this.sandboxHits.get(key) ?? []).filter(ts => ts > cutoff);
    if (existing.length >= max) {
      throw new BusinessError('RATE_LIMITED');
    }
    existing.push(now);
    this.sandboxHits.set(key, existing);
    if (this.sandboxHits.size > 500) {
      for (const [ip, hits] of this.sandboxHits.entries()) {
        const recent = hits.filter(ts => ts > cutoff);
        if (recent.length === 0) this.sandboxHits.delete(ip);
        else this.sandboxHits.set(ip, recent);
      }
    }
  }
}
