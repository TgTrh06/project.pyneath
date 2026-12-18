import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  createHitlNoteSchema,
  createProblemSchema,
  createSessionSchema,
  runBenchmarkSchema,
  startDetourSchema,
  submitTurnSchema,
  updateProblemSchema,
} from '@pyneath/contracts';
import { body, principal } from '../../../platform/http/request';
import { SocraticService } from '../application/socratic.service';

@Controller('api/v1/socratic')
export class SocraticController {
  constructor(private readonly socratic: SocraticService) {}

  @Get('kg')
  async getKg(@Req() req: Request) {
    return this.socratic.getKg(principal(req).id);
  }

  @Get('problems')
  async listProblems(@Req() req: Request) {
    return { problems: await this.socratic.listProblems(principal(req).id) };
  }

  @Get('sessions')
  async listSessions(@Req() req: Request) {
    return { sessions: await this.socratic.listSessions(principal(req).id) };
  }

  @Post('sessions')
  async createSession(@Req() req: Request) {
    return this.socratic.createSession(principal(req), body(createSessionSchema, req));
  }

  @Get('sessions/:id')
  async getSession(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.getSession(principal(req), id);
  }

  @Post('sessions/:id/turns')
  @HttpCode(200)
  async submitTurn(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.submitTurn(principal(req), id, body(submitTurnSchema, req));
  }

  @Post('sessions/:id/turns/stream')
  async streamTurn(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    const actor = principal(req);
    const input = body(submitTurnSchema, req);
    const prepared = await this.socratic.prepareTurn(actor, id, input);

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    try {
      await this.socratic.streamTurnPrepared(prepared, input, event => {
        if (!res.writableEnded) {
          res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
        }
      });
    } catch {
      if (!res.writableEnded) {
        const errorEvent = {
          type: 'error',
          code: 'STREAM_FAILED',
          message: 'Unable to complete Socratic streaming turn.',
        };
        res.write(`event: error\ndata: ${JSON.stringify(errorEvent)}\n\n`);
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  }

  @Post('sessions/:id/detour')
  async startDetour(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.startDetour(principal(req), id, body(startDetourSchema, req));
  }

  @Get('memory')
  async getMemory(@Req() req: Request) {
    return this.socratic.getMemory(principal(req).id);
  }

  @Get('instructor/overview')
  async getInstructorOverview(@Req() req: Request) {
    return this.socratic.getInstructorOverview(principal(req));
  }

  @Get('instructor/problems')
  async listInstructorProblems(@Req() req: Request) {
    return { problems: await this.socratic.listInstructorProblems(principal(req)) };
  }

  @Post('instructor/problems')
  async createInstructorProblem(@Req() req: Request) {
    return this.socratic.createInstructorProblem(principal(req), body(createProblemSchema, req));
  }

  @Patch('instructor/problems/:id')
  async updateInstructorProblem(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.updateInstructorProblem(principal(req), id, body(updateProblemSchema, req));
  }

  @Delete('instructor/problems/:id')
  @HttpCode(204)
  async deleteInstructorProblem(@Req() req: Request, @Param('id') id: string) {
    await this.socratic.deleteInstructorProblem(principal(req), id);
  }

  @Get('instructor/sessions/:id')
  async getInstructorSessionDetail(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.getInstructorSessionDetail(principal(req), id);
  }

  @Post('instructor/sessions/:id/notes')
  async addHitlNote(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.addHitlNote(principal(req), id, body(createHitlNoteSchema, req));
  }

  @Get('benchmarks')
  async listBenchmarks() {
    return { runs: await this.socratic.listBenchmarks() };
  }

  @Post('benchmarks/run')
  @HttpCode(200)
  async runBenchmark(@Req() req: Request) {
    return this.socratic.runBenchmark(principal(req), body(runBenchmarkSchema, req));
  }
}
