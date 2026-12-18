import { Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type { AccountAccess, AccountProvisioning, AccountRemoval } from '../application/account.ports';
import type { AccountIdentity, AccountRole } from '../domain/identity';
import { accounts } from './identity.schema';
import { hashPassword } from './password';

const normalizeRole = (raw?: string | null): AccountRole =>
  raw === 'admin' ? 'admin' : raw === 'instructor' ? 'instructor' : 'student';

@Injectable()
export class DrizzleAccountRepository implements AccountAccess, AccountRemoval, AccountProvisioning {
  constructor(private readonly transactions: PostgresUnitOfWork) {}
  async email(accountId: string) {
    return (await this.transactions.reader().select({ email: accounts.email }).from(accounts).where(eq(accounts.id, accountId)))[0]?.email;
  }
  async remove(accountId: string, context: TransactionContext) {
    await this.transactions.reader(context).delete(accounts).where(eq(accounts.id, accountId));
  }
  async lock(accountId: string, context: TransactionContext) {
    return Boolean((await this.transactions.reader(context).select({ id: accounts.id }).from(accounts).where(eq(accounts.id, accountId)).for('update'))[0]);
  }
  async ensureAccount(input: { email: string; role: AccountRole; passwordHash?: string }): Promise<AccountIdentity> {
    const email = input.email.trim().toLowerCase();
    const existing = (await this.transactions.reader().select({
      id: accounts.id,
      email: accounts.email,
      role: accounts.role,
    }).from(accounts).where(eq(accounts.email, email)))[0];
    if (existing) {
      return { id: existing.id, email: existing.email, role: normalizeRole(existing.role) };
    }
    const passwordHash = input.passwordHash ?? await hashPassword(`PyneathSeeded!2026_${email}`);
    const inserted = (await this.transactions.reader().insert(accounts).values({
      email,
      passwordHash,
      role: input.role,
    }).onConflictDoNothing().returning({
      id: accounts.id,
      email: accounts.email,
      role: accounts.role,
    }))[0];
    if (inserted) {
      return { id: inserted.id, email: inserted.email, role: normalizeRole(inserted.role) };
    }
    const reread = (await this.transactions.reader().select({
      id: accounts.id,
      email: accounts.email,
      role: accounts.role,
    }).from(accounts).where(eq(accounts.email, email)))[0];
    if (!reread) {
      throw new Error(`Unable to ensure account for ${email}`);
    }
    return { id: reread.id, email: reread.email, role: normalizeRole(reread.role) };
  }
  async listAccountsByIds(accountIds: string[]): Promise<AccountIdentity[]> {
    const unique = [...new Set(accountIds)].filter(Boolean);
    if (unique.length === 0) return [];
    const rows = await this.transactions.reader().select({
      id: accounts.id,
      email: accounts.email,
      role: accounts.role,
    }).from(accounts).where(inArray(accounts.id, unique));
    return rows.map(row => ({ id: row.id, email: row.email, role: normalizeRole(row.role) }));
  }
  async listAccountsByRole(role: AccountRole): Promise<AccountIdentity[]> {
    const rows = await this.transactions.reader().select({
      id: accounts.id,
      email: accounts.email,
      role: accounts.role,
    }).from(accounts).where(eq(accounts.role, role));
    return rows.map(row => ({ id: row.id, email: row.email, role: normalizeRole(row.role) }));
  }
}
