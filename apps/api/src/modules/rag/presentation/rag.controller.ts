import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { chatStreamEventSchema, createRagNoteSchema, idSchema, recordPlanTurnSchema, sendChatMessageSchema } from '@pyneath/contracts';
import { body, principal } from '../../../platform/http/request';
import { RAG_ACCESS, type RagAccess } from '../application/rag.ports';
import { RagNotFoundError } from '../application/rag.service';
import { MAX_RAG_FILE_BYTES, UnsupportedRagFileError } from '../infrastructure/document-parser';

@Controller('api/v1/me/rag')
export class RagController {
  constructor(@Inject(RAG_ACCESS) private readonly rag: RagAccess) {}

  @Get('documents')
  async listDocuments(@Req() req: Request, @Query('projectId') projectId?: string) {
    const parsedProjectId = projectId ? idSchema.parse(projectId) : undefined;
    return { documents: await this.rag.listDocuments(principal(req).id, parsedProjectId) };
  }

  @Post('notes')
  async createNote(@Req() req: Request) {
    const document = await this.rag.ingestNote(principal(req).id, body(createRagNoteSchema, req));
    return { document };
  }

  @Post('files')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_RAG_FILE_BYTES } }))
  async uploadFile(@Req() req: Request, @UploadedFile() file?: { originalname: string; buffer: Buffer }) {
    if (!file) throw new BadRequestException('File is required');
    const rawProjectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : '';
    const projectId = rawProjectId ? idSchema.parse(rawProjectId) : null;
    try {
      const document = await this.rag.ingestFile(principal(req).id, file.originalname, file.buffer, projectId);
      return { document };
    } catch (error) {
      if (error instanceof UnsupportedRagFileError) throw new BadRequestException(error.message);
      throw error;
    }
  }

  @Delete('documents/:id')
  @HttpCode(204)
  async deleteDocument(@Req() req: Request, @Param('id') rawId: string) {
    const id = idSchema.parse(rawId);
    try {
      await this.rag.removeDocument(principal(req).id, id);
    } catch (error) {
      if (error instanceof RagNotFoundError) throw new NotFoundException('Document not found');
      throw error;
    }
  }

  @Post('sync')
  async syncInternal(@Req() req: Request) {
    return this.rag.syncInternalContext(principal(req).id);
  }

  @Get('threads')
  async listThreads(@Req() req: Request) {
    return { threads: await this.rag.listThreads(principal(req).id) };
  }

  @Get('threads/:id/messages')
  async listMessages(@Req() req: Request, @Param('id') rawId: string) {
    const id = idSchema.parse(rawId);
    try {
      return { messages: await this.rag.listMessages(principal(req).id, id) };
    } catch (error) {
      if (error instanceof RagNotFoundError) throw new NotFoundException('Thread not found');
      throw error;
    }
  }

  @Delete('threads/:id')
  @HttpCode(204)
  async deleteThread(@Req() req: Request, @Param('id') rawId: string) {
    const id = idSchema.parse(rawId);
    try {
      await this.rag.removeThread(principal(req).id, id);
    } catch (error) {
      if (error instanceof RagNotFoundError) throw new NotFoundException('Thread not found');
      throw error;
    }
  }

  @Post('chat')
  async chat(@Req() req: Request) {
    try {
      return await this.rag.chat(principal(req).id, body(sendChatMessageSchema, req));
    } catch (error) {
      if (error instanceof RagNotFoundError) throw new NotFoundException('Thread not found');
      throw error;
    }
  }

  @Post('threads/record-plan')
  async recordPlanTurn(@Req() req: Request) {
    try {
      return await this.rag.recordPlanTurn(principal(req).id, body(recordPlanTurnSchema, req));
    } catch (error) {
      if (error instanceof RagNotFoundError) throw new NotFoundException('Thread not found');
      throw error;
    }
  }

  @Post('chat/stream')
  async streamChat(@Req() req: Request, @Res() res: Response) {
    const accountId = principal(req).id;
    const input = body(sendChatMessageSchema, req);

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
      const result = await this.rag.streamChat(
        accountId,
        input,
        text => {
          if (abortController.signal.aborted || res.writableEnded || !text) return;
          const payload = chatStreamEventSchema.parse({ type: 'delta', text });
          res.write(`event: delta\ndata: ${JSON.stringify(payload)}\n\n`);
        },
        abortController.signal,
      );
      if (!abortController.signal.aborted && !res.writableEnded) {
        const payload = chatStreamEventSchema.parse({ type: 'done', ...result });
        res.write(`event: done\ndata: ${JSON.stringify(payload)}\n\n`);
      }
    } catch (error) {
      if (!abortController.signal.aborted && !res.writableEnded) {
        const message = error instanceof RagNotFoundError ? 'Không tìm thấy cuộc trò chuyện.' : 'Marten chưa thể trả lời lúc này.';
        const payload = chatStreamEventSchema.parse({
          type: 'error',
          code: error instanceof RagNotFoundError ? 'THREAD_NOT_FOUND' : 'CHAT_STREAM_ERROR',
          message,
        });
        res.write(`event: error\ndata: ${JSON.stringify(payload)}\n\n`);
      }
    } finally {
      res.off('close', handleClose);
      if (!res.writableEnded) res.end();
    }
  }
}
