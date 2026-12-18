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
import type { SocraticSessionView } from '@pyneath/contracts';
import { sessionTokenFromCookie } from '../../../platform/http/session-cookie';
import { IDENTITY_ACCESS, type AccountIdentity, type IdentityAccess } from '../../identity/public-api';
import {
  SOCRATIC_REPOSITORY,
  type SocraticRealtimeEvents,
  type SocraticRepository,
} from '../application/socratic.ports';

@Injectable()
@WebSocketGateway({ namespace: '/socratic', cors: { origin: true, credentials: true } })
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

  emitSessionUpdated(session: SocraticSessionView): void {
    // Strip problem defensively even though SocraticSessionView uses StudentProblemView.
    const safePayload: SocraticSessionView = {
      ...session,
      problem: {
        id: session.problem.id,
        slug: session.problem.slug,
        conceptId: session.problem.conceptId,
        conceptTitleVi: session.problem.conceptTitleVi,
        conceptTitleEn: session.problem.conceptTitleEn,
        difficulty: session.problem.difficulty,
        titleVi: session.problem.titleVi,
        titleEn: session.problem.titleEn,
        promptVi: session.problem.promptVi,
        promptEn: session.problem.promptEn,
        prerequisiteConceptIds: [...session.problem.prerequisiteConceptIds],
        isCustom: session.problem.isCustom,
      },
    };
    this.server?.to(`session:${session.id}`).emit('session:updated', safePayload);
  }

  emitMasteryUpdated(accountId: string, activeMastery: Record<string, number>): void {
    this.server?.to(`account:${accountId}`).emit('mastery:updated', { accountId, activeMastery });
  }
}
