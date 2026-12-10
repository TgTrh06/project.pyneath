import { Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import {
  agentAppliedReceiptSchema,
  type AgentAppliedReceipt,
  type AgentChangeSet,
  type AgentChangeSetStatus,
  type AgentPlanResponse,
  type AgentTraceEvent,
  type AgentWorkspaceSnapshot,
  type VerifiedAgentPlan,
} from '@pyneath/contracts';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import type {
  AgentChangeSetRepositoryPort,
  StoredAgentChangeSetRecord,
} from '../application/agent-gateway.ports';
import { agentChangesets } from './agent-gateway.schema';

function toChangeSetDto(row: typeof agentChangesets.$inferSelect): AgentChangeSet {
  return {
    id: row.id,
    projectId: row.projectId,
    userPrompt: row.userPrompt,
    status: row.status as AgentChangeSetStatus,
    plan: row.afterPlan as unknown as VerifiedAgentPlan,
    trace: Array.isArray(row.traceJson) ? (row.traceJson as AgentTraceEvent[]) : [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class DrizzleAgentChangeSetRepository implements AgentChangeSetRepositoryPort {
  constructor(private readonly transactions: PostgresUnitOfWork) {}

  async list(accountId: string, limit = 20): Promise<AgentChangeSet[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(agentChangesets)
      .where(eq(agentChangesets.accountId, accountId))
      .orderBy(desc(agentChangesets.createdAt))
      .limit(limit);
    return rows.map(toChangeSetDto);
  }

  async findForUpdate(
    accountId: string,
    id: string,
    context?: TransactionContext,
  ): Promise<StoredAgentChangeSetRecord | null> {
    const db = this.transactions.reader(context);
    const [row] = await db
      .select()
      .from(agentChangesets)
      .where(and(eq(agentChangesets.id, id), eq(agentChangesets.accountId, accountId)))
      .for('update');
    if (!row) return null;

    const snapshot = row.beforeSnapshot as Partial<AgentWorkspaceSnapshot>;
    const appliedReceipt = row.appliedReceipt ? agentAppliedReceiptSchema.parse(row.appliedReceipt) : null;

    return {
      changeset: toChangeSetDto(row),
      horizonStart: String(snapshot.horizonStart),
      horizonEnd: String(snapshot.horizonEnd),
      appliedReceipt,
    };
  }

  async create(input: {
    accountId: string;
    projectId: string | null;
    userPrompt: string;
    beforeSnapshot: AgentWorkspaceSnapshot;
    response: AgentPlanResponse;
  }): Promise<AgentChangeSet> {
    const [row] = await this.transactions
      .reader()
      .insert(agentChangesets)
      .values({
        accountId: input.accountId,
        projectId: input.projectId,
        userPrompt: input.userPrompt,
        beforeSnapshot: input.beforeSnapshot as unknown as Record<string, unknown>,
        afterPlan: input.response.plan as unknown as Record<string, unknown>,
        traceJson: input.response.trace,
        status: 'pending',
      })
      .returning();
    return toChangeSetDto(row);
  }

  async markApplied(
    accountId: string,
    id: string,
    receipt: AgentAppliedReceipt,
    now: Date,
    context?: TransactionContext,
  ): Promise<AgentChangeSet> {
    const [row] = await this.transactions
      .reader(context)
      .update(agentChangesets)
      .set({
        status: 'applied',
        appliedReceipt: receipt as unknown as Record<string, unknown>,
        appliedAt: now,
        updatedAt: now,
      })
      .where(and(eq(agentChangesets.id, id), eq(agentChangesets.accountId, accountId)))
      .returning();
    if (!row) throw new Error('Agent changeset disappeared during apply');
    return toChangeSetDto(row);
  }

  async markUndone(
    accountId: string,
    id: string,
    now: Date,
    context?: TransactionContext,
  ): Promise<AgentChangeSet> {
    const [row] = await this.transactions
      .reader(context)
      .update(agentChangesets)
      .set({
        status: 'undone',
        undoneAt: now,
        updatedAt: now,
      })
      .where(and(eq(agentChangesets.id, id), eq(agentChangesets.accountId, accountId)))
      .returning();
    if (!row) throw new Error('Agent changeset disappeared during undo');
    return toChangeSetDto(row);
  }
}
