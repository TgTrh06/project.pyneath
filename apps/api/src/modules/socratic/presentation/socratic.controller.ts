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
  createChessPuzzleSchema,
  createChessSessionSchema,
  createHitlNoteSchema,
  runBenchmarkSchema,
  startDetourSchema,
  submitChessChatSchema,
  submitChessMoveSchema,
  submitDiagnosticSchema,
  updateChessPuzzleSchema,
  updateLearnerProfileSchema,
  updateScratchpadSchema,
} from '@pyneath/contracts';
import { body, principal } from '../../../platform/http/request';
import { SocraticService } from '../application/socratic.service';

@Controller('api/v1/chess')
export class SocraticController {
  constructor(private readonly socratic: SocraticService) {}

  @Get('learner/profile')
  async getLearnerProfile(@Req() req: Request) {
    return this.socratic.getLearnerProfile(principal(req).id);
  }

  @Patch('learner/profile')
  async updateLearnerProfile(@Req() req: Request) {
    return this.socratic.updateLearnerProfile(principal(req).id, body(updateLearnerProfileSchema, req));
  }

  @Post('learner/diagnostic')
  @HttpCode(200)
  async submitDiagnostic(@Req() req: Request) {
    return this.socratic.submitDiagnostic(principal(req).id, body(submitDiagnosticSchema, req));
  }

  @Get('learner/dashboard')
  async getLearnerDashboard(@Req() req: Request) {
    return this.socratic.getLearnerDashboard(principal(req).id);
  }

  @Get('path')
  async getPath(@Req() req: Request) {
    return this.socratic.getPath(principal(req).id);
  }

  @Get('puzzles')
  async listPuzzles(@Req() req: Request) {
    return { puzzles: await this.socratic.listPuzzles(principal(req).id) };
  }

  @Get('sessions')
  async listSessions(@Req() req: Request) {
    return { sessions: await this.socratic.listSessions(principal(req).id) };
  }

  @Post('sessions')
  async createSession(@Req() req: Request) {
    return this.socratic.createSession(principal(req), body(createChessSessionSchema, req));
  }

  @Get('sessions/:id')
  async getSession(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.getSession(principal(req), id);
  }

  @Post('sessions/:id/move')
  @HttpCode(200)
  async submitMove(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.submitMove(principal(req), id, body(submitChessMoveSchema, req));
  }

  @Post('sessions/:id/chat')
  @HttpCode(200)
  async submitChat(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.submitChat(principal(req), id, body(submitChessChatSchema, req));
  }

  @Post('sessions/:id/chat/stream')
  async streamChat(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    const actor = principal(req);
    const input = body(submitChessChatSchema, req);
    const prepared = await this.socratic.prepareChat(actor, id, input);

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    try {
      await this.socratic.streamChatPrepared(prepared, input, event => {
        if (!res.writableEnded) {
          res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
        }
      });
    } catch {
      if (!res.writableEnded) {
        const errorEvent = {
          type: 'error',
          code: 'STREAM_FAILED',
          message: 'Unable to complete chess coaching stream.',
        };
        res.write(`event: error\ndata: ${JSON.stringify(errorEvent)}\n\n`);
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  }

  @Patch('sessions/:id/scratchpad')
  async updateScratchpad(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.updateScratchpad(principal(req), id, body(updateScratchpadSchema, req));
  }

  @Post('sessions/:id/detour')
  async startDetour(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.startDetour(principal(req), id, body(startDetourSchema, req));
  }

  @Get('memory')
  async getMemory(@Req() req: Request) {
    return this.socratic.getMemory(principal(req).id);
  }

  @Get('coach/overview')
  async getCoachOverview(@Req() req: Request) {
    return this.socratic.getCoachOverview(principal(req));
  }

  @Get('coach/puzzles')
  async listCoachPuzzles(@Req() req: Request) {
    return { puzzles: await this.socratic.listCoachPuzzles(principal(req)) };
  }

  @Post('coach/puzzles')
  async createCoachPuzzle(@Req() req: Request) {
    return this.socratic.createCoachPuzzle(principal(req), body(createChessPuzzleSchema, req));
  }

  @Patch('coach/puzzles/:id')
  async updateCoachPuzzle(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.updateCoachPuzzle(principal(req), id, body(updateChessPuzzleSchema, req));
  }

  @Delete('coach/puzzles/:id')
  @HttpCode(204)
  async deleteCoachPuzzle(@Req() req: Request, @Param('id') id: string) {
    await this.socratic.deleteCoachPuzzle(principal(req), id);
  }

  @Get('coach/sessions/:id')
  async getCoachSessionDetail(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.getCoachSessionDetail(principal(req), id);
  }

  @Post('coach/sessions/:id/notes')
  async addHitlNote(@Req() req: Request, @Param('id') id: string) {
    return this.socratic.addHitlNote(principal(req), id, body(createHitlNoteSchema, req));
  }

  @Get('coach/benchmarks')
  async listBenchmarks(@Req() req: Request) {
    return { runs: await this.socratic.listBenchmarks(principal(req)) };
  }

  @Post('coach/benchmarks/run')
  @HttpCode(200)
  async runBenchmark(@Req() req: Request) {
    return this.socratic.runBenchmark(principal(req), body(runBenchmarkSchema, req));
  }
}
