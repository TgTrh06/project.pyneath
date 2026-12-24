import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type { AccountIdentity, AccountRole } from '../domain/identity';

export interface AccountAccess {
  lock(accountId: string, context: TransactionContext): Promise<boolean>;
}

export interface AccountRemoval {
  email(accountId: string): Promise<string | undefined>;
  remove(accountId: string, context: TransactionContext): Promise<void>;
}

export interface AccountProvisioning {
  findActiveAccount?(id:string):Promise<AccountIdentity|undefined>;
  createOrganization(
    input: { organizationName: string; taxCode: string; isEvaluation?: boolean },
    context: TransactionContext,
  ): Promise<{ organizationId: string; organizationName: string; taxCode: string }>;
  createUserInTransaction(
    input: {
      organizationId: string;
      email: string;
      fullName: string;
      password: string;
      role: AccountRole;
      vendorId: string | null;
    },
    context: TransactionContext,
  ): Promise<AccountIdentity>;
  listAccountsByIds(accountIds: string[]): Promise<AccountIdentity[]>;
  listAccountsByRole(organizationId: string, role: AccountRole): Promise<AccountIdentity[]>;
}

export const ACCOUNT_ACCESS = Symbol('ACCOUNT_ACCESS');
export const ACCOUNT_REMOVAL = Symbol('ACCOUNT_REMOVAL');
export const ACCOUNT_PROVISIONING = Symbol('ACCOUNT_PROVISIONING');
export interface OrganizationSetupAccess {
  setupFacts(organizationId: string): Promise<{ isEvaluation: boolean; hasActiveAccountant: boolean } | undefined>;
  readFeatureFlags?(organizationId: string): Promise<Record<string, boolean>>;
  updateFeatureFlags?(organizationId: string, overrides: Record<string, boolean>): Promise<Record<string, boolean>>;
}
export const ORGANIZATION_SETUP_ACCESS = Symbol('ORGANIZATION_SETUP_ACCESS');
