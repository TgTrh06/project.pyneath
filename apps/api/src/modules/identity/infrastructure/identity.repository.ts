import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { and, eq, gt, lt } from 'drizzle-orm';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import type { IdentityRepository } from '../application/identity.ports';
import type { AccountRole, SessionRecord } from '../domain/identity';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import { accounts, sessions } from './identity.schema';

const normalizeRole = (raw?: string | null): AccountRole =>
  raw === 'admin' ? 'admin' : raw === 'instructor' ? 'instructor' : 'student';

@Injectable()
export class DrizzleIdentityRepository implements IdentityRepository {
  constructor(private readonly transactions: PostgresUnitOfWork) {}
  private async run<T>(work: () => Promise<T>): Promise<T> {
    try { return await work(); } catch { throw new ServiceUnavailableException(); }
  }
  findAccount(email: string) {
    return this.run(async () => {
      const row = (await this.transactions.reader().select().from(accounts).where(eq(accounts.email, email)))[0];
      return row ? { ...row, role: normalizeRole(row.role) } : undefined;
    });
  }
  createAccount(email: string, passwordHash: string, role: AccountRole = 'student') {
    return this.run(async () => {
      const row = (await this.transactions.reader().insert(accounts).values({ email, passwordHash, role }).onConflictDoNothing().returning())[0];
      return row ? { ...row, role: normalizeRole(row.role) } : undefined;
    });
  }
  findSession(tokenHash: string) {
    return this.run(async () => {
      const row = (await this.transactions.reader().select({
        session: sessions,
        account: { id: accounts.id, email: accounts.email, role: accounts.role },
      })
        .from(sessions).leftJoin(accounts, eq(sessions.accountId, accounts.id))
        .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date()))))[0];
      if (!row) return undefined;
      return {
        session: row.session,
        account: row.account?.id && row.account?.email
          ? { id: row.account.id, email: row.account.email, role: normalizeRole(row.account.role) }
          : null,
      };
    });
  }
  rotateSession(oldHash: string | undefined, value: SessionRecord) {
    return this.run(async () => this.transactions.run(async context => {
      const tx = this.transactions.reader(context);
      if (oldHash) await tx.delete(sessions).where(eq(sessions.tokenHash, oldHash));
      await tx.delete(sessions).where(lt(sessions.expiresAt, new Date()));
      await tx.insert(sessions).values(value);
    }));
  }
  revoke(tokenHash: string) { return this.run(async () => { await this.transactions.reader().delete(sessions).where(eq(sessions.tokenHash, tokenHash)); }); }
  deleteAccount(accountId: string, context?: TransactionContext) { return this.run(async () => { await this.transactions.reader(context).delete(accounts).where(eq(accounts.id, accountId)); }); }
}
