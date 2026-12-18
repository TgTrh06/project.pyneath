import { Inject, Injectable } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { ChessSessionView } from '@pyneath/contracts';
import { sessionTokenFromCookie } from '../../../platform/http/session-cookie';
import { IDENTITY_ACCESS, type AccountIdentity, type IdentityAccess } from '../../identity/public-api';
import {
  SOCRATIC_REPOSITORY,
  type SocraticRealtimeEvents,
  type SocraticRepository,
} from '../application/socratic.ports';

@Injectable()
@WebSocketGateway({ namespace: '/chess', cors: { origin: true, credentials: true } })
export class SocraticGateway implements OnGatewayConnection, SocraticRealtimeEvents {
  @WebSocketServer()
  server?: Server;

  constructor(
    @Inject(IDENTITY_ACCESS) private readonly identity: IdentityAccess,
    @Inject(SOCRATIC_REPOSITORY) private readonly repository: SocraticRepository,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    const token = sessionTokenFromCookie(client.handshake.headers.cookie);
    const current = await this.identity.session(token);
    if (!current?.account) {
      client.disconnect(true);
      return;
    }
    client.data.account = current.account;
    await client.join(`account:${current.account.id}`);
  }

  @SubscribeMessage('session:join')
  async joinSession(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { sessionId?: string },
  ): Promise<{ ok: boolean; error?: string; sessionId?: string }> {
    const account = client.data.account as AccountIdentity | undefined;
    if (!account) {
      return { ok: false, error: 'UNAUTHENTICATED' };
    }
    const sessionId = typeof payload?.sessionId === 'string' ? payload.sessionId.trim() : '';
    if (!sessionId) {
      return { ok: false, error: 'VALIDATION_FAILED' };
    }
    const session = await this.repository.findSessionById(sessionId);
    if (!session) {
      return { ok: false, error: 'NOT_FOUND' };
    }
    if (session.accountId !== account.id && account.role !== 'instructor' && account.role !== 'admin') {
      return { ok: false, error: 'FORBIDDEN' };
    }
    await client.join(`session:${session.id}`);
    return { ok: true, sessionId: session.id };
  }

  emitSessionUpdated(session: ChessSessionView): void {
    // Strip puzzle defensively even though ChessSessionView uses StudentPuzzleView.
    const safePayload: ChessSessionView = {
      ...session,
      puzzle: session.puzzle
        ? {
            id: session.puzzle.id,
            slug: session.puzzle.slug,
            skillId: session.puzzle.skillId,
            skillTitleVi: session.puzzle.skillTitleVi,
            skillTitleEn: session.puzzle.skillTitleEn,
            chapterNumber: session.puzzle.chapterNumber,
            difficulty: session.puzzle.difficulty,
            titleVi: session.puzzle.titleVi,
            titleEn: session.puzzle.titleEn,
            promptVi: session.puzzle.promptVi,
            promptEn: session.puzzle.promptEn,
            fen: session.puzzle.fen,
            sideToMove: session.puzzle.sideToMove,
            prerequisiteSkillIds: [...session.puzzle.prerequisiteSkillIds],
            isCustom: session.puzzle.isCustom,
          }
        : null,
    };
    this.server?.to(`session:${session.id}`).emit('session:updated', safePayload);
  }

  emitMasteryUpdated(accountId: string, activeMastery: Record<string, number>): void {
    this.server?.to(`account:${accountId}`).emit('mastery:updated', { accountId, activeMastery });
  }
}
