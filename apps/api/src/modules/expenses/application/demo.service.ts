import type { DemoAccountDescriptor, DemoEvaluateResponse, DemoSampleDescriptor } from '@verune/contracts';
import { BusinessError } from '../../../shared/kernel/business-error';
import { inferExpenseDocType } from '../domain/expenses';
import type { ExpenseAgentPort } from './expenses.ports';

export interface DemoConfigOptions {
  demoMode: boolean;
  adminEmail: string;
  adminPassword: string;
}

export const DEMO_ACCOUNTS_DEFAULTS = {
  accountantEmail: 'accountant@verune.vn',
  accountantPassword: 'VeruneDemo@2026',
  vendorEmail: 'vendor@verune.vn',
  vendorPassword: 'VeruneDemo@2026',
  riskyWatchlistMst: '0312345679',
} as const;

export class DemoService {
  constructor(
    private readonly agent: ExpenseAgentPort,
    private readonly config: DemoConfigOptions,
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

  async listSamples(): Promise<DemoSampleDescriptor[]> {
    return this.agent.listDemoSamples();
  }

  async downloadSample(sampleId: string) {
    const file = await this.agent.downloadDemoSample(sampleId);
    if (!file) throw new BusinessError('NOT_FOUND');
    return file;
  }

  async evaluateSample(sampleId: string): Promise<DemoEvaluateResponse> {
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
      matchStatus: match.matchStatus,
      mismatchReasons: match.mismatchReasons,
      fraudFindings: match.fraudFindings,
      withinTolerance: match.withinTolerance,
      deltaTotalVnd: match.deltaTotalVnd,
    };
  }
}
