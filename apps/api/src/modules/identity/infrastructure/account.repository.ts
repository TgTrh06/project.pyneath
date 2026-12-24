import { Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type { AccountAccess, AccountProvisioning, AccountRemoval } from '../application/account.ports';
import type { AccountIdentity, AccountRole } from '../domain/identity';
import { organizations, users } from './identity.schema';
import { hashPassword } from './password';

const normalizeRole = (raw?: string | null): AccountRole =>
  raw === 'admin' ? 'admin' : raw === 'accountant' ? 'accountant' : 'vendor';

@Injectable()
export class DrizzleAccountRepository implements AccountAccess, AccountRemoval, AccountProvisioning {
  constructor(private readonly transactions: PostgresUnitOfWork) {}

  async email(accountId: string) {
    return (
      await this.transactions.reader().select({ email: users.email }).from(users).where(eq(users.id, accountId))
    )[0]?.email;
  }

  async remove(accountId: string, context: TransactionContext) {
    await this.transactions.reader(context).delete(users).where(eq(users.id, accountId));
  }

  async lock(accountId: string, context: TransactionContext) {
    return Boolean(
      (
        await this.transactions
          .reader(context)
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, accountId))
          .for('update')
      )[0],
    );
  }

  async createOrganization(
    input: { organizationName: string; taxCode: string; isEvaluation?: boolean },
    context: TransactionContext,
  ): Promise<{ organizationId: string; organizationName: string; taxCode: string }> {
    const tx = this.transactions.reader(context);
    const [org] = await tx
      .insert(organizations)
      .values({
        name: input.organizationName,
        taxCode: input.taxCode,
        status: 'active',
        isEvaluation: Boolean(input.isEvaluation),
      })
      .returning();
    return {
      organizationId: org.id,
      organizationName: org.name,
      taxCode: org.taxCode,
    };
  }

  async createUserInTransaction(
    input: {
      organizationId: string;
      email: string;
      fullName: string;
      password: string;
      role: AccountRole;
      vendorId: string | null;
    },
    context: TransactionContext,
  ): Promise<AccountIdentity> {
    const tx = this.transactions.reader(context);
    const passwordHash = await hashPassword(input.password);
    const [org] = await tx
      .select({ name: organizations.name })
      .from(organizations)
      .where(eq(organizations.id, input.organizationId));
    const [created] = await tx
      .insert(users)
      .values({
        organizationId: input.organizationId,
        vendorId: input.vendorId,
        email: input.email.trim().toLowerCase(),
        fullName: input.fullName.trim(),
        passwordHash,
        role: input.role,
        status: 'active',
      })
      .returning();
    return {
      id: created.id,
      email: created.email,
      fullName: created.fullName,
      role: normalizeRole(created.role),
      organizationId: created.organizationId,
      organizationName: org?.name ?? '',
      vendorId: created.vendorId ?? null,
    };
  }

  async findActiveAccount(id:string):Promise<AccountIdentity|undefined>{
    const rows=await this.transactions.reader().select({id:users.id}).from(users).innerJoin(organizations,eq(users.organizationId,organizations.id)).where(and(eq(users.id,id),eq(users.status,'active'),eq(organizations.status,'active')));
    return rows.length?(await this.listAccountsByIds([id]))[0]:undefined;
  }

  async setupFacts(organizationId: string) {
    const org = (await this.transactions.reader().select({ isEvaluation: organizations.isEvaluation })
      .from(organizations).where(and(eq(organizations.id, organizationId), eq(organizations.status, 'active'))))[0];
    if (!org) return undefined;
    const accountant = await this.transactions.reader().select({ id: users.id }).from(users)
      .where(and(eq(users.organizationId, organizationId), eq(users.role, 'accountant'), eq(users.status, 'active'))).limit(1);
    return { ...org, hasActiveAccountant: accountant.length > 0 };
  }

  async readFeatureFlags(organizationId: string): Promise<Record<string, boolean>> {
    const org = (await this.transactions.reader().select({ featureFlags: organizations.featureFlags })
      .from(organizations).where(eq(organizations.id, organizationId)))[0];
    return org?.featureFlags ?? {};
  }

  async updateFeatureFlags(organizationId: string, overrides: Record<string, boolean>): Promise<Record<string, boolean>> {
    const current = await this.readFeatureFlags(organizationId);
    const merged: Record<string, boolean> = { ...current };
    for (const [k, v] of Object.entries(overrides)) {
      if (typeof v === 'boolean') merged[k] = v;
    }
    await this.transactions.reader()
      .update(organizations)
      .set({ featureFlags: merged })
      .where(eq(organizations.id, organizationId));
    return merged;
  }

  async listAccountsByIds(accountIds: string[]): Promise<AccountIdentity[]> {
    const unique = [...new Set(accountIds)].filter(Boolean);
    if (unique.length === 0) return [];
    const rows = await this.transactions
      .reader()
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        organizationId: users.organizationId,
        organizationName: organizations.name,
        vendorId: users.vendorId,
      })
      .from(users)
      .innerJoin(organizations, eq(users.organizationId, organizations.id))
      .where(inArray(users.id, unique));
    return rows.map(row => ({
      ...row,
      role: normalizeRole(row.role),
      vendorId: row.vendorId ?? null,
    }));
  }

  async listAccountsByRole(organizationId: string, role: AccountRole): Promise<AccountIdentity[]> {
    const rows = await this.transactions
      .reader()
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        organizationId: users.organizationId,
        organizationName: organizations.name,
        vendorId: users.vendorId,
      })
      .from(users)
      .innerJoin(organizations, eq(users.organizationId, organizations.id))
      .where(and(eq(users.organizationId, organizationId), eq(users.role, role)));
    return rows.map(row => ({
      ...row,
      role: normalizeRole(row.role),
      vendorId: row.vendorId ?? null,
    }));
  }
}
