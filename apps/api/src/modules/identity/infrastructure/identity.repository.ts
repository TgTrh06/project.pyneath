import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { and, asc, desc, eq, gt, isNull, lt, ne, sql } from 'drizzle-orm';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import type { CreateOrgUserInput, IdentityRepository } from '../application/identity.ports';
import {
  normalizeApprovalPolicy,
  type AccountRecord,
  type AccountRole,
  type AccountStatus,
  type AdminUserRecord,
  type ApprovalPolicyConfig,
  type OrganizationEntity,
  type PasswordResetCodeRecord,
  type SessionRecord,
} from '../domain/identity';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import { organizations, passwordResetCodes, sessions, users } from './identity.schema';

const normalizeRole = (raw?: string | null): AccountRole =>
  raw === 'admin' ? 'admin' : raw === 'accountant' ? 'accountant' : 'vendor';

const normalizeStatus = (raw?: string | null): AccountStatus =>
  raw === 'disabled' ? 'disabled' : 'active';

@Injectable()
export class DrizzleIdentityRepository implements IdentityRepository {
  constructor(private readonly transactions: PostgresUnitOfWork) {}

  private async run<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch {
      throw new ServiceUnavailableException();
    }
  }

  findAccount(email: string): Promise<AccountRecord | undefined> {
    return this.run(async () => {
      const row = (
        await this.transactions
          .reader()
          .select({
            id: users.id,
            email: users.email,
            fullName: users.fullName,
            role: users.role,
            status: users.status,
            passwordHash: users.passwordHash,
            organizationId: users.organizationId,
            organizationName: organizations.name,
            vendorId: users.vendorId,
            createdAt: users.createdAt,
          })
          .from(users)
          .innerJoin(organizations, eq(users.organizationId, organizations.id))
          .where(eq(users.email, email))
      )[0];
      if (!row) return undefined;
      return {
        ...row,
        role: normalizeRole(row.role),
        status: normalizeStatus(row.status),
        vendorId: row.vendorId ?? null,
      };
    });
  }

  findAccountById(userId: string): Promise<AccountRecord | undefined> {
    return this.run(async () => {
      const row = (
        await this.transactions
          .reader()
          .select({
            id: users.id,
            email: users.email,
            fullName: users.fullName,
            role: users.role,
            status: users.status,
            passwordHash: users.passwordHash,
            organizationId: users.organizationId,
            organizationName: organizations.name,
            vendorId: users.vendorId,
            createdAt: users.createdAt,
          })
          .from(users)
          .innerJoin(organizations, eq(users.organizationId, organizations.id))
          .where(eq(users.id, userId))
      )[0];
      if (!row) return undefined;
      return {
        ...row,
        role: normalizeRole(row.role),
        status: normalizeStatus(row.status),
        vendorId: row.vendorId ?? null,
      };
    });
  }

  getOrganization(organizationId: string): Promise<OrganizationEntity | undefined> {
    return this.run(async () => {
      const row = (
        await this.transactions
          .reader()
          .select()
          .from(organizations)
          .where(eq(organizations.id, organizationId))
      )[0];
      if (!row) return undefined;
      return {
        id: row.id,
        name: row.name,
        taxCode: row.taxCode,
        status: normalizeStatus(row.status),
        approvalPolicy: normalizeApprovalPolicy(row.approvalPolicy),
        createdAt: row.createdAt,
      };
    });
  }

  updateOrganization(
    organizationId: string,
    input: { name: string; taxCode: string; approvalPolicy?: Partial<ApprovalPolicyConfig> },
  ): Promise<OrganizationEntity | undefined> {
    return this.run(async () => {
      const existing = input.approvalPolicy
        ? (
            await this.transactions
              .reader()
              .select({ approvalPolicy: organizations.approvalPolicy })
              .from(organizations)
              .where(eq(organizations.id, organizationId))
          )[0]
        : undefined;
      const mergedPolicy = input.approvalPolicy
        ? normalizeApprovalPolicy({ ...(existing?.approvalPolicy ?? {}), ...input.approvalPolicy })
        : undefined;

      const [row] = await this.transactions
        .reader()
        .update(organizations)
        .set({
          name: input.name,
          taxCode: input.taxCode,
          ...(mergedPolicy ? { approvalPolicy: mergedPolicy } : {}),
        })
        .where(eq(organizations.id, organizationId))
        .returning();
      if (!row) return undefined;
      return {
        id: row.id,
        name: row.name,
        taxCode: row.taxCode,
        status: normalizeStatus(row.status),
        approvalPolicy: normalizeApprovalPolicy(row.approvalPolicy),
        createdAt: row.createdAt,
      };
    });
  }

  listOrgUsers(organizationId: string): Promise<AdminUserRecord[]> {
    return this.run(async () => {
      const rows = await this.transactions
        .reader()
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          status: users.status,
          organizationId: users.organizationId,
          organizationName: organizations.name,
          vendorId: users.vendorId,
          createdAt: users.createdAt,
        })
        .from(users)
        .innerJoin(organizations, eq(users.organizationId, organizations.id))
        .where(eq(users.organizationId, organizationId))
        .orderBy(asc(users.createdAt));
      return rows.map(row => ({
        ...row,
        role: normalizeRole(row.role),
        status: normalizeStatus(row.status),
        vendorId: row.vendorId ?? null,
      }));
    });
  }

  createOrgUser(input: CreateOrgUserInput, context?: TransactionContext): Promise<AdminUserRecord | undefined> {
    return this.run(async () => {
      const db = this.transactions.reader(context);
      const [org] = await db
        .select({ id: organizations.id, name: organizations.name })
        .from(organizations)
        .where(eq(organizations.id, input.organizationId));
      if (!org) return undefined;
      const [user] = await db
        .insert(users)
        .values({
          organizationId: input.organizationId,
          vendorId: input.vendorId,
          email: input.email,
          fullName: input.fullName,
          passwordHash: input.passwordHash,
          role: input.role,
          status: 'active',
        })
        .onConflictDoNothing()
        .returning();
      if (!user) return undefined;
      return {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: normalizeRole(user.role),
        status: normalizeStatus(user.status),
        organizationId: org.id,
        organizationName: org.name,
        vendorId: user.vendorId ?? null,
        createdAt: user.createdAt,
      };
    });
  }

  updateOrgUserStatus(
    organizationId: string,
    userId: string,
    status: AccountStatus,
  ): Promise<AdminUserRecord | undefined> {
    return this.run(async () => {
      const db = this.transactions.reader();
      const [updated] = await db
        .update(users)
        .set({ status })
        .where(and(eq(users.id, userId), eq(users.organizationId, organizationId)))
        .returning();
      if (!updated) return undefined;
      const [org] = await db
        .select({ name: organizations.name })
        .from(organizations)
        .where(eq(organizations.id, organizationId));
      return {
        id: updated.id,
        email: updated.email,
        fullName: updated.fullName,
        role: normalizeRole(updated.role),
        status: normalizeStatus(updated.status),
        organizationId: updated.organizationId,
        organizationName: org?.name ?? '',
        vendorId: updated.vendorId ?? null,
        createdAt: updated.createdAt,
      };
    });
  }

  updateOrgUserRole(
    organizationId: string,
    userId: string,
    role: 'admin' | 'accountant',
  ): Promise<AdminUserRecord | undefined> {
    return this.run(async () => {
      const db = this.transactions.reader();
      const [updated] = await db
        .update(users)
        .set({ role })
        .where(and(eq(users.id, userId), eq(users.organizationId, organizationId)))
        .returning();
      if (!updated) return undefined;
      const [org] = await db
        .select({ name: organizations.name })
        .from(organizations)
        .where(eq(organizations.id, organizationId));
      return {
        id: updated.id,
        email: updated.email,
        fullName: updated.fullName,
        role: normalizeRole(updated.role),
        status: normalizeStatus(updated.status),
        organizationId: updated.organizationId,
        organizationName: org?.name ?? '',
        vendorId: updated.vendorId ?? null,
        createdAt: updated.createdAt,
      };
    });
  }

  updateUserPasswordHash(organizationId: string, userId: string, passwordHash: string): Promise<boolean> {
    return this.run(async () => {
      const updated = await this.transactions
        .reader()
        .update(users)
        .set({ passwordHash })
        .where(and(eq(users.id, userId), eq(users.organizationId, organizationId)))
        .returning({ id: users.id });
      return updated.length > 0;
    });
  }

  revokeUserSessions(userId: string, exceptTokenHash?: string): Promise<void> {
    return this.run(async () => {
      const condition = exceptTokenHash
        ? and(eq(sessions.userId, userId), ne(sessions.tokenHash, exceptTokenHash))
        : eq(sessions.userId, userId);
      await this.transactions.reader().delete(sessions).where(condition);
    });
  }

  vendorBelongsToOrg(organizationId: string, vendorId: string): Promise<boolean> {
    return this.run(async () => {
      const result = await this.transactions
        .reader()
        .execute(sql`SELECT 1 AS found FROM vendors WHERE id = ${vendorId} AND organization_id = ${organizationId} LIMIT 1`);
      return result.rows.length > 0;
    });
  }

  findSession(tokenHash: string) {
    return this.run(async () => {
      const row = (
        await this.transactions
          .reader()
          .select({
            session: sessions,
            user: {
              id: users.id,
              email: users.email,
              fullName: users.fullName,
              role: users.role,
              status: users.status,
              organizationId: users.organizationId,
              vendorId: users.vendorId,
            },
            orgName: organizations.name,
          })
          .from(sessions)
          .leftJoin(users, eq(sessions.userId, users.id))
          .leftJoin(organizations, eq(users.organizationId, organizations.id))
          .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
      )[0];
      if (!row) return undefined;
      const activeUser =
        row.user?.id && row.user?.email && row.user.status === 'active' && row.user.organizationId
          ? {
              id: row.user.id,
              email: row.user.email,
              fullName: row.user.fullName,
              role: normalizeRole(row.user.role),
              organizationId: row.user.organizationId,
              organizationName: row.orgName ?? '',
              vendorId: row.user.vendorId ?? null,
            }
          : null;
      return {
        session: row.session,
        account: activeUser,
      };
    });
  }

  rotateSession(oldHash: string | undefined, value: SessionRecord) {
    return this.run(async () =>
      this.transactions.run(async context => {
        const tx = this.transactions.reader(context);
        if (oldHash) await tx.delete(sessions).where(eq(sessions.tokenHash, oldHash));
        await tx.delete(sessions).where(lt(sessions.expiresAt, new Date()));
        await tx.insert(sessions).values(value);
      }),
    );
  }

  revoke(tokenHash: string) {
    return this.run(async () => {
      await this.transactions.reader().delete(sessions).where(eq(sessions.tokenHash, tokenHash));
    });
  }

  deleteAccount(accountId: string, context?: TransactionContext) {
    return this.run(async () => {
      await this.transactions.reader(context).delete(users).where(eq(users.id, accountId));
    });
  }

  createPasswordResetCode(input: {
    organizationId: string;
    userId: string;
    codeHash: string;
    maxAttempts: number;
    expiresAt: Date;
    now: Date;
  }): Promise<PasswordResetCodeRecord> {
    return this.run(async () =>
      this.transactions.run(async context => {
        const tx = this.transactions.reader(context);
        // Clean up expired reset codes and invalidate any prior active code for this user.
        await tx.delete(passwordResetCodes).where(lt(passwordResetCodes.expiresAt, input.now));
        await tx
          .update(passwordResetCodes)
          .set({ consumedAt: input.now })
          .where(and(eq(passwordResetCodes.userId, input.userId), isNull(passwordResetCodes.consumedAt)));
        const [created] = await tx
          .insert(passwordResetCodes)
          .values({
            organizationId: input.organizationId,
            userId: input.userId,
            codeHash: input.codeHash,
            maxAttempts: input.maxAttempts,
            expiresAt: input.expiresAt,
            createdAt: input.now,
          })
          .returning();
        return created;
      }),
    );
  }

  findLatestPasswordResetCode(userId: string): Promise<PasswordResetCodeRecord | undefined> {
    return this.run(async () => {
      const [row] = await this.transactions
        .reader()
        .select()
        .from(passwordResetCodes)
        .where(eq(passwordResetCodes.userId, userId))
        .orderBy(desc(passwordResetCodes.createdAt))
        .limit(1);
      return row;
    });
  }

  incrementPasswordResetAttempts(id: string): Promise<PasswordResetCodeRecord | undefined> {
    return this.run(async () => {
      const [updated] = await this.transactions
        .reader()
        .update(passwordResetCodes)
        .set({ attempts: sql`${passwordResetCodes.attempts} + 1` })
        .where(and(eq(passwordResetCodes.id, id), isNull(passwordResetCodes.consumedAt)))
        .returning();
      return updated;
    });
  }

  markPasswordResetCodeVerified(
    id: string,
    resetTokenHash: string,
    verifiedAt: Date,
    resetTokenExpiresAt: Date,
  ): Promise<boolean> {
    return this.run(async () => {
      const updated = await this.transactions
        .reader()
        .update(passwordResetCodes)
        .set({
          resetTokenHash,
          verifiedAt,
          resetTokenExpiresAt,
        })
        .where(and(eq(passwordResetCodes.id, id), isNull(passwordResetCodes.consumedAt)))
        .returning({ id: passwordResetCodes.id });
      return updated.length > 0;
    });
  }

  consumePasswordResetCode(id: string, consumedAt: Date): Promise<boolean> {
    return this.run(async () => {
      const updated = await this.transactions
        .reader()
        .update(passwordResetCodes)
        .set({ consumedAt })
        .where(and(eq(passwordResetCodes.id, id), isNull(passwordResetCodes.consumedAt)))
        .returning({ id: passwordResetCodes.id });
      return updated.length > 0;
    });
  }
}
