import {
  agentHealthSchema,
  agentPlanResponseSchema,
  agentWorkspaceSnapshotSchema,
  type AgentChangeSet,
  type AgentHealth,
  type AgentRagChunkInput,
  type AgentTraceEvent,
  type AgentWorkspaceSnapshot,
  type RequestAgentPlan,
} from '@pyneath/contracts';
import type { UnitOfWork } from '../../../shared/kernel/unit-of-work';
import type { ProjectsAccess } from '../../projects/public-api';
import type {
  AgentChangeSetRepositoryPort,
  AgentComputeClientPort,
  AgentGatewayAccess,
} from './agent-gateway.ports';
import { redactSnapshotForAgent } from '../domain/pii-redactor';

export class AgentServiceUnavailableError extends Error {
  constructor(message = 'Agent compute service is unavailable') {
    super(message);
  }
}

export class AgentChangeSetNotFoundError extends Error {
  constructor(message = 'Agent changeset not found') {
    super(message);
  }
}

export class AgentChangeSetConflictError extends Error {
  constructor(message = 'Agent changeset state conflict') {
    super(message);
  }
}

export class AgentGatewayService implements AgentGatewayAccess {
  constructor(
    private readonly projects: ProjectsAccess,
    private readonly computeClient: AgentComputeClientPort,
    private readonly repository: AgentChangeSetRepositoryPort,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  async health(): Promise<AgentHealth> {
    const raw = await this.computeClient.health();
    return agentHealthSchema.parse(raw);
  }

  listChangeSets(accountId: string): Promise<AgentChangeSet[]> {
    return this.repository.list(accountId, 20);
  }

  private async buildSnapshot(
    accountId: string,
    input: RequestAgentPlan,
    ragChunks: AgentRagChunkInput[],
  ): Promise<AgentWorkspaceSnapshot> {
    const projectId = input.projectId ?? null;
    const [projects, tasks, scheduleBlocks, habitSlots, telemetry] = await Promise.all([
      this.projects.listProjects(accountId),
      this.projects.listTasks(accountId, projectId ?? undefined),
      this.projects.listScheduleBlocks(accountId, { from: input.horizonStart, to: input.horizonEnd }),
      this.projects.listHabitSlots(accountId),
      this.projects.listTelemetry(accountId, 100),
    ]);

    const rawSnapshot = agentWorkspaceSnapshotSchema.parse({
      accountId,
      projectId,
      userPrompt: input.userPrompt,
      horizonStart: input.horizonStart,
      horizonEnd: input.horizonEnd,
      projects,
      tasks,
      scheduleBlocks,
      habitSlots,
      telemetry,
      ragChunks,
    });
    return redactSnapshotForAgent(rawSnapshot).snapshot;
  }

  async proposePlan(
    accountId: string,
    input: RequestAgentPlan,
    ragChunks: AgentRagChunkInput[],
  ): Promise<AgentChangeSet> {
    const snapshot = await this.buildSnapshot(accountId, input, ragChunks);
    const rawResponse = await this.computeClient.proposePlan(snapshot);
    const response = agentPlanResponseSchema.parse(rawResponse);

    return this.repository.create({
      accountId,
      projectId: snapshot.projectId,
      userPrompt: snapshot.userPrompt,
      beforeSnapshot: snapshot,
      response,
    });
  }

  async streamPlan(
    accountId: string,
    input: RequestAgentPlan,
    ragChunks: AgentRagChunkInput[],
    onTrace: (event: AgentTraceEvent) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<AgentChangeSet> {
    const snapshot = await this.buildSnapshot(accountId, input, ragChunks);
    const rawResponse = await this.computeClient.streamPlan(snapshot, onTrace, signal);
    const response = agentPlanResponseSchema.parse(rawResponse);

    return this.repository.create({
      accountId,
      projectId: snapshot.projectId,
      userPrompt: snapshot.userPrompt,
      beforeSnapshot: snapshot,
      response,
    });
  }

  approveChangeSet(accountId: string, changeSetId: string): Promise<AgentChangeSet> {
    return this.unitOfWork.run(async tx => {
      const record = await this.repository.findForUpdate(accountId, changeSetId, tx);
      if (!record) throw new AgentChangeSetNotFoundError();
      if (record.changeset.status !== 'pending') {
        throw new AgentChangeSetConflictError(
          `Cannot approve changeset in status '${record.changeset.status}'`,
        );
      }

      const receipt = await this.projects.applyAgentPlan(
        accountId,
        {
          horizonStart: record.horizonStart,
          horizonEnd: record.horizonEnd,
          plan: record.changeset.plan,
        },
        tx,
      );

      return this.repository.markApplied(accountId, changeSetId, receipt, new Date(), tx);
    });
  }

  undoChangeSet(accountId: string, changeSetId: string): Promise<AgentChangeSet> {
    return this.unitOfWork.run(async tx => {
      const record = await this.repository.findForUpdate(accountId, changeSetId, tx);
      if (!record) throw new AgentChangeSetNotFoundError();
      if (record.changeset.status !== 'applied' || !record.appliedReceipt) {
        throw new AgentChangeSetConflictError(
          `Cannot undo changeset in status '${record.changeset.status}'`,
        );
      }

      await this.projects.revertAgentPlan(accountId, record.appliedReceipt, tx);
      return this.repository.markUndone(accountId, changeSetId, new Date(), tx);
    });
  }
}
