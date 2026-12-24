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
  findActiveAccount?(id: string): Promise<AccountIdentity | undefined>;
  findPrimaryOrganization(context?: TransactionContext): Promise<{ organizationId: string; organizationName: string; taxCode: string } | undefined>;
  createOrganization(
    input: { organizationName: string; taxCode: string },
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
  findAccountByEmail(email: string, context?: TransactionContext): Promise<AccountIdentity | undefined>;
  listAccountsByIds(accountIds: string[]): Promise<AccountIdentity[]>;
  listAccountsByRole(organizationId: string, role: AccountRole, context?: TransactionContext): Promise<AccountIdentity[]>;
}

export const ACCOUNT_ACCESS = Symbol('ACCOUNT_ACCESS');
export const ACCOUNT_REMOVAL = Symbol('ACCOUNT_REMOVAL');
export const ACCOUNT_PROVISIONING = Symbol('ACCOUNT_PROVISIONING');
