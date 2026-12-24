import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { API_CONFIG, type ApiConfig } from '../../../platform/config/api-config';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import { ACCOUNT_PROVISIONING, type AccountProvisioning } from '../../identity/public-api';
import { DEMO_ACCOUNTS_DEFAULTS } from '../application/demo.service';
import { EXPENSES_REPOSITORY, type ExpensesRepository } from '../application/expenses.ports';

@Injectable()
export class EnterpriseBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(EnterpriseBootstrapService.name);

  constructor(
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Inject(ACCOUNT_PROVISIONING) private readonly accounts: AccountProvisioning,
    @Inject(EXPENSES_REPOSITORY) private readonly expensesRepo: ExpensesRepository,
    private readonly uow: PostgresUnitOfWork,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === 'test' || !this.config.API_DATABASE_URL) {
      return;
    }
    try {
      await this.bootstrapEnterprise();
    } catch (err) {
      this.logger.warn({
        event: 'enterprise_bootstrap_skipped',
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  async bootstrapEnterprise(): Promise<{ organizationId: string; createdOrg: boolean; createdAdmin: boolean }> {
    let createdOrg = false;
    let createdAdmin = false;

    const org = await this.uow.run(async ctx => {
      let existing = await this.accounts.findPrimaryOrganization(ctx);
      if (!existing) {
        existing = await this.accounts.createOrganization(
          {
            organizationName: this.config.BOOTSTRAP_ORG_NAME,
            taxCode: this.config.BOOTSTRAP_ORG_TAX_CODE,
          },
          ctx,
        );
        createdOrg = true;
      }

      const admins = await this.accounts.listAccountsByRole(existing.organizationId, 'admin', ctx);
      if (admins.length === 0) {
        const existingEmail = await this.accounts.findAccountByEmail(this.config.BOOTSTRAP_ADMIN_EMAIL, ctx);
        if (!existingEmail) {
          await this.accounts.createUserInTransaction(
            {
              organizationId: existing.organizationId,
              email: this.config.BOOTSTRAP_ADMIN_EMAIL,
              fullName: 'Quản trị viên doanh nghiệp',
              password: this.config.BOOTSTRAP_ADMIN_PASSWORD,
              role: 'admin',
              vendorId: null,
            },
            ctx,
          );
          createdAdmin = true;
        }
      }
      return existing;
    });

    if (createdOrg || createdAdmin) {
      this.logger.log({
        event: 'enterprise_bootstrapped',
        organizationId: org.organizationId,
        organizationName: org.organizationName,
        adminEmail: this.config.BOOTSTRAP_ADMIN_EMAIL,
      });
      if (this.config.BOOTSTRAP_ADMIN_PASSWORD === 'VeruneAdmin@2026') {
        this.logger.warn({
          event: 'default_admin_password_in_use',
          message:
            'Default bootstrap admin password is active. Change password immediately in Settings or set BOOTSTRAP_ADMIN_PASSWORD.',
        });
      }
    }

    if (this.config.DEMO_MODE === 'true') {
      await this.ensureDemoData(org.organizationId);
    }

    return { organizationId: org.organizationId, createdOrg, createdAdmin };
  }

  private async ensureDemoData(organizationId: string): Promise<void> {
    const existingVendors = await this.expensesRepo.listVendors(organizationId);
    let primaryVendor = existingVendors.find(v => v.taxCode === '0312456782') ?? existingVendors[0];
    if (!primaryVendor) {
      primaryVendor = await this.expensesRepo.createVendor({
        organizationId,
        code: 'NCC-001',
        name: 'Công ty TNHH Thiết Bị Văn Phòng Minh An',
        taxCode: '0312456782',
        email: DEMO_ACCOUNTS_DEFAULTS.vendorEmail,
      });
    }
    let secondaryVendor = existingVendors.find(v => v.taxCode === '0100109106');
    if (!secondaryVendor && existingVendors.length < 2) {
      secondaryVendor = await this.expensesRepo.createVendor({
        organizationId,
        code: 'NCC-002',
        name: 'Công ty Cổ phần Hạ Tầng Số Sao Việt',
        taxCode: '0100109106',
        email: 'billing@saoviet.vn',
      });
    }

    await this.uow.run(async ctx => {
      const existingAcc = await this.accounts.findAccountByEmail(DEMO_ACCOUNTS_DEFAULTS.accountantEmail, ctx);
      if (!existingAcc) {
        await this.accounts.createUserInTransaction(
          {
            organizationId,
            email: DEMO_ACCOUNTS_DEFAULTS.accountantEmail,
            fullName: 'Nguyễn Minh Anh (Kế toán)',
            password: DEMO_ACCOUNTS_DEFAULTS.accountantPassword,
            role: 'accountant',
            vendorId: null,
          },
          ctx,
        );
      }
      const existingVen = await this.accounts.findAccountByEmail(DEMO_ACCOUNTS_DEFAULTS.vendorEmail, ctx);
      if (!existingVen) {
        await this.accounts.createUserInTransaction(
          {
            organizationId,
            email: DEMO_ACCOUNTS_DEFAULTS.vendorEmail,
            fullName: 'Trần Hoàng Nam (Minh An)',
            password: DEMO_ACCOUNTS_DEFAULTS.vendorPassword,
            role: 'vendor',
            vendorId: primaryVendor.id,
          },
          ctx,
        );
      }
    });

    const watchlist = await this.expensesRepo.listWatchlist(organizationId);
    if (!watchlist.some(w => w.taxCode === DEMO_ACCOUNTS_DEFAULTS.riskyWatchlistMst)) {
      await this.expensesRepo.createWatchlistEntry({
        organizationId,
        taxCode: DEMO_ACCOUNTS_DEFAULTS.riskyWatchlistMst,
        companyName: 'Doanh nghiệp Rủi Ro Mẫu',
        riskLevel: 'critical',
        reason: 'Cảnh báo hóa đơn bất thường theo danh sách rủi ro nội bộ.',
        createdBy: (await this.accounts.listAccountsByRole(organizationId, 'admin'))[0]?.id ?? '',
      }).catch(() => undefined);
    }

    const existingExpenses = await this.expensesRepo.listExpenses(organizationId);
    if (existingExpenses.length === 0) {
      const adminUser = (await this.accounts.listAccountsByRole(organizationId, 'admin'))[0];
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
          description: 'Xuất hóa đơn XML NĐ123 kèm bản PDF.',
          expectedSubtotalVnd: 15000000,
          expectedVatVnd: 1500000,
          expectedTotalVnd: 16500000,
          dueDate: '2026-12-31',
        },
        {
          vendorId: (secondaryVendor ?? primaryVendor).id,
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
        await this.expensesRepo.createExpense({
          organizationId,
          vendorId: item.vendorId,
          code: item.code,
          title: item.title,
          description: item.description,
          currency: 'VND',
          expectedSubtotalVnd: item.expectedSubtotalVnd,
          expectedVatVnd: item.expectedVatVnd,
          expectedTotalVnd: item.expectedTotalVnd,
          dueDate: item.dueDate,
          createdBy: adminUser?.id ?? null,
        });
      }
    }
  }
}
