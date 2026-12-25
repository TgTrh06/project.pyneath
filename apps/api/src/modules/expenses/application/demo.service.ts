import { randomBytes } from 'node:crypto';
import type {
  DemoAccountDescriptor,
  DemoEvaluateResponse,
  DemoSampleDescriptor,
  DemoSandboxResponse,
} from '@verune/contracts';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { UnitOfWork } from '../../../shared/kernel/unit-of-work';
import type { AccountProvisioning } from '../../identity/public-api';
import { inferExpenseDocType } from '../domain/expenses';
import type { ExpenseAgentPort, ExpensesRepository } from './expenses.ports';

export interface DemoConfigOptions {
  demoMode: boolean;
  adminEmail: string;
  adminPassword: string;
}

export interface DemoSandboxDeps {
  accounts: AccountProvisioning;
  repo: ExpensesRepository;
  uow: UnitOfWork;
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

    const { accounts, repo, uow } = this.sandboxDeps;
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

    const createdAdmin = await uow.run(async ctx => {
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
      await accounts.createUserInTransaction(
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
      await accounts.createUserInTransaction(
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
      return adminUser;
    });

    await repo.createWatchlistEntry({
      organizationId: org.organizationId,
      taxCode: DEMO_ACCOUNTS_DEFAULTS.riskyWatchlistMst,
      companyName: 'Công ty TNHH Thương Mại Rủi Ro Mẫu',
      riskLevel: 'critical',
      reason: 'Doanh nghiệp thuộc diện cảnh báo rủi ro hóa đơn theo thông báo cơ quan thuế.',
      createdBy: createdAdmin.id,
    });

    const seedExpenses = [
      {
        vendorId: primaryVendor.id,
        code: 'EXP-2026-1001',
        title: 'Thiết bị văn phòng & máy in Q4',
        description: 'Giao đợt 1 theo hợp đồng khung văn phòng phẩm.',
        expectedSubtotalVnd: 20000000,
        expectedVatVnd: 2000000,
        expectedTotalVnd: 22000000,
        dueDate: '2026-12-30',
      },
      {
        vendorId: primaryVendor.id,
        code: 'EXP-2026-1002',
        title: 'Vật tư tiêu hao & mực in tháng 12',
        description: 'Xuất hóa đơn XML NĐ123 kèm bản PDF đối chiếu.',
        expectedSubtotalVnd: 15000000,
        expectedVatVnd: 1500000,
        expectedTotalVnd: 16500000,
        dueDate: '2026-12-31',
      },
      {
        vendorId: secondaryVendor.id,
        code: 'EXP-2026-1003',
        title: 'Dịch vụ hạ tầng máy chủ & lưu trữ tháng 12',
        description: 'Phí duy trì hệ thống đám mây doanh nghiệp.',
        expectedSubtotalVnd: 12000000,
        expectedVatVnd: 1200000,
        expectedTotalVnd: 13200000,
        dueDate: '2027-01-05',
      },
    ];

    for (const item of seedExpenses) {
      await repo.createExpense({
        organizationId: org.organizationId,
        vendorId: item.vendorId,
        code: item.code,
        title: item.title,
        description: item.description,
        currency: 'VND',
        expectedSubtotalVnd: item.expectedSubtotalVnd,
        expectedVatVnd: item.expectedVatVnd,
        expectedTotalVnd: item.expectedTotalVnd,
        dueDate: item.dueDate,
        createdBy: createdAdmin.id,
      });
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
