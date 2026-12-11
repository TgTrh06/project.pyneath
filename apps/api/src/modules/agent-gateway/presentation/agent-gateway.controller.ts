import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { agentStreamEventSchema, idSchema, requestAgentPlanSchema } from '@pyneath/contracts';
import { body, principal } from '../../../platform/http/request';
import { CyclicTaskDependencyError, ProjectsNotFoundError } from '../../projects/public-api';
import { RAG_ACCESS, type RagAccess } from '../../rag/public-api';
import { AGENT_GATEWAY_ACCESS, type AgentGatewayAccess } from '../application/agent-gateway.ports';
import {
  AgentChangeSetConflictError,
  AgentChangeSetNotFoundError,
  AgentServiceUnavailableError,
} from '../application/agent-gateway.service';

@Controller('api/v1/me/agent')
export class AgentGatewayController {
  constructor(
    @Inject(AGENT_GATEWAY_ACCESS) private readonly agent: AgentGatewayAccess,
    @Inject(RAG_ACCESS) private readonly rag: RagAccess,
  ) {}

  private parseId(rawId: string): string {
    const parsed = idSchema.safeParse(rawId);
    if (!parsed.success) throw new BadRequestException('Invalid changeset id');
    return parsed.data;
  }

  @Get('health')
  async health() {
    try {
      return await this.agent.health();
    } catch (error) {
      if (error instanceof AgentServiceUnavailableError) throw new ServiceUnavailableException(error.message);
      throw error;
    }
  }

  @Get('changesets')
  async listChangeSets(@Req() req: Request) {
    return { changesets: await this.agent.listChangeSets(principal(req).id) };
  }

  @Post('plan')
  async proposePlan(@Req() req: Request) {
    const accountId = principal(req).id;
    const input = body(requestAgentPlanSchema, req);
    const citations = await this.rag.retrieve(accountId, input.userPrompt, 6, input.projectId ?? undefined);
    const ragChunks = citations.map(c => ({
      documentId: c.documentId,
      title: c.title,
      content: c.excerpt,
      score: c.score,
    }));
    try {
      const changeset = await this.agent.proposePlan(accountId, input, ragChunks);
      return { changeset };
    } catch (error) {
      if (error instanceof AgentServiceUnavailableError) throw new ServiceUnavailableException(error.message);
      throw error;
    }
  }

  @Post('plan/stream')
  async streamPlan(@Req() req: Request, @Res() res: Response) {
    const accountId = principal(req).id;
    const input = body(requestAgentPlanSchema, req);
    const citations = await this.rag.retrieve(accountId, input.userPrompt, 6, input.projectId ?? undefined);
    const ragChunks = citations.map(c => ({
      documentId: c.documentId,
      title: c.title,
      content: c.excerpt,
      score: c.score,
    }));

    const abortController = new AbortController();
    const handleClose = () => {
      if (!res.writableEnded) abortController.abort();
    };
    res.on('close', handleClose);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    try {
      const changeset = await this.agent.streamPlan(
        accountId,
        input,
        ragChunks,
        event => {
          if (abortController.signal.aborted || res.writableEnded) return;
          const payload = agentStreamEventSchema.parse({ type: 'trace', event });
          res.write(`event: trace\ndata: ${JSON.stringify(payload)}\n\n`);
        },
        abortController.signal,
      );
      if (!abortController.signal.aborted && !res.writableEnded) {
        const payload = agentStreamEventSchema.parse({ type: 'changeset', changeset });
        res.write(`event: changeset\ndata: ${JSON.stringify(payload)}\n\n`);
      }
    } catch {
      if (!abortController.signal.aborted && !res.writableEnded) {
        const errPayload = agentStreamEventSchema.parse({
          type: 'error',
          code: 'AGENT_UNAVAILABLE',
          message: 'Không thể kết nối dịch vụ Agent lúc này.',
        });
        res.write(`event: error\ndata: ${JSON.stringify(errPayload)}\n\n`);
      }
    } finally {
      res.off('close', handleClose);
      if (!res.writableEnded) res.end();
    }
  }

  @Post('changesets/:id/approve')
  @HttpCode(200)
  async approveChangeSet(@Req() req: Request, @Param('id') rawId: string) {
    const accountId = principal(req).id;
    const changeSetId = this.parseId(rawId);
    try {
      const changeset = await this.agent.approveChangeSet(accountId, changeSetId);
      return { changeset };
    } catch (error) {
      if (error instanceof AgentChangeSetNotFoundError || error instanceof ProjectsNotFoundError) {
        throw new NotFoundException(error.message);
      }
      if (error instanceof AgentChangeSetConflictError) {
        throw new ConflictException(error.message);
      }
      if (error instanceof CyclicTaskDependencyError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  @Post('changesets/:id/undo')
  @HttpCode(200)
  async undoChangeSet(@Req() req: Request, @Param('id') rawId: string) {
    const accountId = principal(req).id;
    const changeSetId = this.parseId(rawId);
    try {
      const changeset = await this.agent.undoChangeSet(accountId, changeSetId);
      return { changeset };
    } catch (error) {
      if (error instanceof AgentChangeSetNotFoundError || error instanceof ProjectsNotFoundError) {
        throw new NotFoundException(error.message);
      }
      if (error instanceof AgentChangeSetConflictError) {
        throw new ConflictException(error.message);
      }
      if (error instanceof CyclicTaskDependencyError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }
}
