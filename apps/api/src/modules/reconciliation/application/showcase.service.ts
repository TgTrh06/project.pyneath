import { randomBytes } from 'node:crypto';
import type { ShowcaseEvaluationOrgResponse, ShowcaseScenario } from '@pyneath/contracts';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { Clock } from '../../../shared/kernel/clock';
import type { UnitOfWork } from '../../../shared/kernel/unit-of-work';
import type { AccountProvisioning } from '../../identity/public-api';
import type { AgentClientPort, ReconciliationRepository } from './reconciliation.ports';

export class ShowcaseService {
  private readonly rateLimits = new Map<string, { count: number; until: number }>();

  constructor(
    private readonly repository: ReconciliationRepository,
    private readonly accountProvisioning: AccountProvisioning,
    private readonly agentClient: AgentClientPort,
    private readonly transactions: UnitOfWork,
    private readonly clock: Clock,
  ) {}

  enforceRateLimit(clientKey: string): void {
    const now = this.clock.now().getTime();
    for (const [key, entry] of this.rateLimits) {
      if (entry.until < now) this.rateLimits.delete(key);
    }
    const current = this.rateLimits.get(clientKey) ?? { count: 0, until: now + 60000 };
    if (++current.count > 30 || (!this.rateLimits.has(clientKey) && this.rateLimits.size >= 10000)) {
      throw new BusinessError('RATE_LIMITED');
    }
    this.rateLimits.set(clientKey, current);
  }

  getScenarios(): Promise<ShowcaseScenario[]> {
    return this.agentClient.getShowcaseScenarios();
  }

  async downloadScenarioFile(scenarioId: string, filename: string) {
    if (!scenarioId || !filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      throw new BusinessError('VALIDATION_FAILED');
    }
    const file = await this.agentClient.downloadShowcaseFile(scenarioId, filename);
    if (!file) throw new BusinessError('NOT_FOUND');
    return file;
  }

  async createEvaluationOrg(): Promise<ShowcaseEvaluationOrgResponse> {
    const suffix = randomBytes(4).toString('hex');
    const now = this.clock.now();
    const adminPassword = `PyneathAdmin!${suffix}`;
    const accountantPassword = `PyneathAcc!${suffix}`;
    const vendorPassword = `PyneathVend!${suffix}`;
    const adminEmail = `admin-${suffix}@eval.pyneath.local`;
    const accountantEmail = `accountant-${suffix}@eval.pyneath.local`;
    const vendorEmail = `vendor-${suffix}@eval.pyneath.local`;

    return this.transactions.run(async context => {
      const org = await this.accountProvisioning.createOrganization(
        {
          organizationName: `Pyneath Demo B2B (${suffix.toUpperCase()})`,
          taxCode: '0101245486',
          isEvaluation: true,
        },
        context,
      );

      const vendorMain = await this.repository.createVendor(
        {
          organizationId: org.organizationId,
          code: 'NCC-THONGXANH',
          name: 'Công ty TNHH Văn Phòng Phẩm Thông Xanh',
          taxCode: '0100109106',
          email: vendorEmail,
        },
        context,
      );
      const vendorNetwork = await this.repository.createVendor(
        {
          organizationId: org.organizationId,
          code: 'NCC-PHUONGNAM',
          name: 'Công ty TNHH Hạ Tầng Mạng Phương Nam',
          taxCode: '0100684378',
          email: `network-${suffix}@eval.pyneath.local`,
        },
        context,
      );
      const vendorSemantic = await this.repository.createVendor(
        {
          organizationId: org.organizationId,
          code: 'NCC-HOANGLIEN',
          name: 'Công ty TNHH Thương Mại Dịch Vụ Hoàng Liên',
          taxCode: '0312345673',
          email: `semantic-${suffix}@eval.pyneath.local`,
        },
        context,
      );
      if (!vendorMain || !vendorNetwork || !vendorSemantic) {
        throw new BusinessError('STATE_CONFLICT');
      }

      const [adminUser, accountantUser, vendorUser] = await Promise.all([
        this.accountProvisioning.createUserInTransaction(
          {
            organizationId: org.organizationId,
            email: adminEmail,
            fullName: 'Nguyễn Minh Quân (Admin Checker)',
            password: adminPassword,
            role: 'admin',
            vendorId: null,
          },
          context,
        ),
        this.accountProvisioning.createUserInTransaction(
          {
            organizationId: org.organizationId,
            email: accountantEmail,
            fullName: 'Trần Thu Hà (Kế toán Maker)',
            password: accountantPassword,
            role: 'accountant',
            vendorId: null,
          },
          context,
        ),
        this.accountProvisioning.createUserInTransaction(
          {
            organizationId: org.organizationId,
            email: vendorEmail,
            fullName: 'Lê Hoàng Nam (Nhà cung cấp)',
            password: vendorPassword,
            role: 'vendor',
            vendorId: vendorMain.id,
          },
          context,
        ),
      ]);

      await this.repository.createVendorBankAccount(
        {
          organizationId: org.organizationId,
          vendorId: vendorMain.id,
          bankName: 'Techcombank CN Sài Gòn',
          accountNumber: '19034567890011',
          accountHolder: 'Công ty TNHH Văn Phòng Phẩm Thông Xanh',
          isVerified: true,
          isPrimary: true,
          verifiedBy: adminUser.id,
          verifiedAt: now,
        },
        context,
      );
      await this.repository.createVendorBankAccount(
        {
          organizationId: org.organizationId,
          vendorId: vendorNetwork.id,
          bankName: 'Vietcombank CN TP.HCM',
          accountNumber: '0071000998877',
          accountHolder: 'Công ty TNHH Hạ Tầng Mạng Phương Nam',
          isVerified: true,
          isPrimary: true,
          verifiedBy: adminUser.id,
          verifiedAt: now,
        },
        context,
      );
      await this.repository.createVendorBankAccount(
        {
          organizationId: org.organizationId,
          vendorId: vendorSemantic.id,
          bankName: 'Vietcombank CN Bình Thạnh',
          accountNumber: '0451000223344',
          accountHolder: 'Công ty TNHH Thương Mại Dịch Vụ Hoàng Liên',
          isVerified: true,
          isPrimary: true,
          verifiedBy: adminUser.id,
          verifiedAt: now,
        },
        context,
      );

      await this.repository.createMstWatchlistEntry(
        {
          organizationId: org.organizationId,
          taxCode: '0399999991',
          companyName: 'Công ty TNHH Thương Mại Ma Trận Ảo',
          riskLevel: 'critical',
          reason: 'MST thuộc danh sách cảnh báo bỏ trốn / hóa đơn bất hợp pháp',
          createdBy: adminUser.id,
        },
        context,
      );

      await this.repository.ensureDefaultTolerancePolicy(org.organizationId, context);

      // Seed PO-2026-001 + GRN-2026-001 (Scenario S1)
      const po1 = await this.repository.createPurchaseOrder(
        {
          organizationId: org.organizationId,
          vendorId: vendorMain.id,
          poNumber: 'PO-2026-001',
          currency: 'VND',
          subtotalVnd: 20500000,
          vatVnd: 2050000,
          totalVnd: 22550000,
          issuedAt: now,
          lineItems: [
            {
              lineNo: 1,
              sku: 'SKU-PPR-A4',
              description: 'Giấy in A4 Double A 80gsm',
              unit: 'thùng',
              quantity: 20,
              unitPriceVnd: 450000,
              vatRate: 10,
              lineTotalVnd: 9000000,
            },
            {
              lineNo: 2,
              sku: 'SKU-TON-85A',
              description: 'Hộp mực máy in HP 85A chính hãng',
              unit: 'hộp',
              quantity: 10,
              unitPriceVnd: 1150000,
              vatRate: 10,
              lineTotalVnd: 11500000,
            },
          ],
        },
        context,
      );
      if (po1) {
        await this.repository.createGrn(
          {
            organizationId: org.organizationId,
            purchaseOrderId: po1.id,
            vendorId: vendorMain.id,
            grnNumber: 'GRN-2026-001',
            warehouse: 'Kho Trung Tâm HCM',
            receivedAt: now,
            lineItems: po1.lineItems.map(line => ({
              poLineItemId: line.id,
              lineNo: line.lineNo,
              description: line.description,
              receivedQty: line.quantity,
              unit: line.unit,
            })),
          },
          context,
        );
      }

      // Seed PO-2026-002 + GRN-2026-002 (Scenario S2)
      const po2 = await this.repository.createPurchaseOrder(
        {
          organizationId: org.organizationId,
          vendorId: vendorNetwork.id,
          poNumber: 'PO-2026-002',
          currency: 'VND',
          subtotalVnd: 25000000,
          vatVnd: 2500000,
          totalVnd: 27500000,
          issuedAt: now,
          lineItems: [
            {
              lineNo: 1,
              sku: 'SKU-CAT6',
              description: 'Cáp mạng Cat6 UTP cuộn 305m',
              unit: 'cuộn',
              quantity: 10,
              unitPriceVnd: 2500000,
              vatRate: 10,
              lineTotalVnd: 25000000,
            },
          ],
        },
        context,
      );
      if (po2) {
        await this.repository.createGrn(
          {
            organizationId: org.organizationId,
            purchaseOrderId: po2.id,
            vendorId: vendorNetwork.id,
            grnNumber: 'GRN-2026-002',
            warehouse: 'Kho Trung Tâm HCM',
            receivedAt: now,
            lineItems: po2.lineItems.map(line => ({
              poLineItemId: line.id,
              lineNo: line.lineNo,
              description: line.description,
              receivedQty: line.quantity,
              unit: line.unit,
            })),
          },
          context,
        );
      }

      // Seed PO-2026-004 + GRN-2026-004 (Scenario S4 - Scanned Low Conf)
      const po4 = await this.repository.createPurchaseOrder(
        {
          organizationId: org.organizationId,
          vendorId: vendorMain.id,
          poNumber: 'PO-2026-004',
          currency: 'VND',
          subtotalVnd: 27000000,
          vatVnd: 2700000,
          totalVnd: 29700000,
          issuedAt: now,
          lineItems: [
            {
              lineNo: 1,
              sku: 'SKU-MON-24',
              description: 'Màn hình Dell 24 inch',
              unit: 'cái',
              quantity: 5,
              unitPriceVnd: 4200000,
              vatRate: 10,
              lineTotalVnd: 21000000,
            },
            {
              lineNo: 2,
              sku: 'SKU-KBD-WL',
              description: 'Bàn phím cơ không dây',
              unit: 'cái',
              quantity: 5,
              unitPriceVnd: 1200000,
              vatRate: 10,
              lineTotalVnd: 6000000,
            },
          ],
        },
        context,
      );
      if (po4) {
        await this.repository.createGrn(
          {
            organizationId: org.organizationId,
            purchaseOrderId: po4.id,
            vendorId: vendorMain.id,
            grnNumber: 'GRN-2026-004',
            warehouse: 'Kho Trung Tâm HCM',
            receivedAt: now,
            lineItems: po4.lineItems.map(line => ({
              poLineItemId: line.id,
              lineNo: line.lineNo,
              description: line.description,
              receivedQty: line.quantity,
              unit: line.unit,
            })),
          },
          context,
        );
      }

      // Seed PO-2026-006 + GRN-2026-006 (Scenario S6 - Bilingual Semantic Zip)
      const po6 = await this.repository.createPurchaseOrder(
        {
          organizationId: org.organizationId,
          vendorId: vendorSemantic.id,
          poNumber: 'PO-2026-006',
          currency: 'VND',
          subtotalVnd: 14150000,
          vatVnd: 1415000,
          totalVnd: 15565000,
          issuedAt: now,
          lineItems: [
            {
              lineNo: 1,
              sku: '',
              description: 'Giấy in photocopy A4 Double A 80gsm',
              unit: 'thùng',
              quantity: 15,
              unitPriceVnd: 450000,
              vatRate: 10,
              lineTotalVnd: 6750000,
            },
            {
              lineNo: 2,
              sku: '',
              description: 'Hộp mực máy in laser HP',
              unit: 'hộp',
              quantity: 6,
              unitPriceVnd: 1150000,
              vatRate: 10,
              lineTotalVnd: 6900000,
            },
            {
              lineNo: 3,
              sku: '',
              description: 'Dịch vụ vận chuyển giao hàng văn phòng',
              unit: 'lần',
              quantity: 1,
              unitPriceVnd: 500000,
              vatRate: 10,
              lineTotalVnd: 500000,
            },
          ],
        },
        context,
      );
      if (po6) {
        await this.repository.createGrn(
          {
            organizationId: org.organizationId,
            purchaseOrderId: po6.id,
            vendorId: vendorSemantic.id,
            grnNumber: 'GRN-2026-006',
            warehouse: 'Kho Trung Tâm HCM',
            receivedAt: now,
            lineItems: po6.lineItems.map(line => ({
              poLineItemId: line.id,
              lineNo: line.lineNo,
              description: line.description,
              receivedQty: line.quantity,
              unit: line.unit,
            })),
          },
          context,
        );
      }

      await this.repository.recordShowcaseEvalSession(
        {
          organizationId: org.organizationId,
          adminEmail,
          accountantEmail,
          vendorEmail,
        },
        context,
      );

      await this.repository.appendAuditEvent(
        {
          organizationId: org.organizationId,
          bundleId: null,
          actorId: adminUser.id,
          actorRole: 'admin',
          action: 'EVALUATION_ORG_INITIALIZED',
          targetType: 'organization',
          targetId: org.organizationId,
          payload: {
            vendorsSeeded: 3,
            posSeeded: 4,
            watchlistSeeded: 1,
          },
          createdAt: now,
        },
        context,
      );

      return {
        organizationId: org.organizationId,
        organizationName: org.organizationName,
        taxCode: org.taxCode,
        createdAt: now.toISOString(),
        accounts: [
          {
            role: 'admin',
            email: adminEmail,
            password: adminPassword,
            fullName: adminUser.fullName,
            vendorId: null,
          },
          {
            role: 'accountant',
            email: accountantEmail,
            password: accountantPassword,
            fullName: accountantUser.fullName,
            vendorId: null,
          },
          {
            role: 'vendor',
            email: vendorEmail,
            password: vendorPassword,
            fullName: vendorUser.fullName,
            vendorId: vendorMain.id,
          },
        ],
      };
    });
  }
}
