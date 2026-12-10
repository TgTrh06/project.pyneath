import type {
  AgentAppliedReceipt,
  AgentChangeSet,
  AgentHealth,
  AgentPlanResponse,
  AgentRagChunkInput,
  AgentTraceEvent,
  AgentWorkspaceSnapshot,
  RequestAgentPlan,
} from '@pyneath/contracts';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';

export const AGENT_GATEWAY_ACCESS = Symbol('AGENT_GATEWAY_ACCESS');

export interface StoredAgentChangeSetRecord {
  changeset: AgentChangeSet;
  horizonStart: string;
  horizonEnd: string;
  appliedReceipt: AgentAppliedReceipt | null;
}

export interface AgentComputeClientPort {
  health(): Promise<AgentHealth>;
  proposePlan(snapshot: AgentWorkspaceSnapshot): Promise<AgentPlanResponse>;
  streamPlan(
    snapshot: AgentWorkspaceSnapshot,
    onTrace: (event: AgentTraceEvent) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<AgentPlanResponse>;
}

export interface AgentChangeSetRepositoryPort {
  list(accountId: string, limit?: number): Promise<AgentChangeSet[]>;
  findForUpdate(
    accountId: string,
    id: string,
    context?: TransactionContext,
  ): Promise<StoredAgentChangeSetRecord | null>;
  create(input: {
    accountId: string;
    projectId: string | null;
    userPrompt: string;
    beforeSnapshot: AgentWorkspaceSnapshot;
    response: AgentPlanResponse;
  }): Promise<AgentChangeSet>;
  markApplied(
    accountId: string,
    id: string,
    receipt: AgentAppliedReceipt,
    now: Date,
    context?: TransactionContext,
  ): Promise<AgentChangeSet>;
  markUndone(
    accountId: string,
    id: string,
    now: Date,
    context?: TransactionContext,
  ): Promise<AgentChangeSet>;
}

export interface AgentGatewayAccess {
  health(): Promise<AgentHealth>;
  listChangeSets(accountId: string): Promise<AgentChangeSet[]>;
  proposePlan(accountId: string, input: RequestAgentPlan, ragChunks: AgentRagChunkInput[]): Promise<AgentChangeSet>;
  streamPlan(
    accountId: string,
    input: RequestAgentPlan,
    ragChunks: AgentRagChunkInput[],
    onTrace: (event: AgentTraceEvent) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<AgentChangeSet>;
  approveChangeSet(accountId: string, changeSetId: string): Promise<AgentChangeSet>;
  undoChangeSet(accountId: string, changeSetId: string): Promise<AgentChangeSet>;
}
