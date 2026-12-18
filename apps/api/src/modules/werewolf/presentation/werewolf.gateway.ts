import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { EventSubscription } from '../../../shared/kernel/events';
import { sessionTokenFromCookie } from '../../../platform/http/session-cookie';
import { IDENTITY_ACCESS, type AccountRole, type IdentityAccess } from '../../identity/public-api';
import { WEREWOLF_REALTIME_EVENTS, type WerewolfRealtimeEvents } from '../application/werewolf.ports';
import { WerewolfService } from '../application/werewolf.service';
import { canAccountAccessGodView, type EngineGameState } from '../domain/werewolf.types';

interface SocketAuthData {
  accountId?: string;
  role?: AccountRole;
  roomId?: string;
  authPromise?: Promise<boolean>;
}

@Injectable()
@WebSocketGateway({
  namespace: '/werewolf',
  cors: { origin: true, credentials: true },
})
export class WerewolfGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy
{
  @WebSocketServer()
  server!: Server;

  private subscription?: EventSubscription;

  constructor(
    @Inject(IDENTITY_ACCESS) private readonly identity: IdentityAccess,
    @Inject(WEREWOLF_REALTIME_EVENTS) private readonly realtime: WerewolfRealtimeEvents,
    private readonly werewolf: WerewolfService,
  ) {}

  onModuleInit() {
    this.subscription = this.realtime.roomUpdated.subscribe(event => {
      void this.broadcastRoomUpdate(event.roomId, event.state, event.reason);
    });
  }

  onModuleDestroy() {
    this.subscription?.unsubscribe();
  }

  private authenticateSocket(client: Socket): Promise<boolean> {
    const data = client.data as SocketAuthData;
    if (data.accountId && data.role) return Promise.resolve(true);
    if (!data.authPromise) {
      data.authPromise = (async () => {
        try {
          const token = sessionTokenFromCookie(client.handshake.headers.cookie);
          const current = await this.identity.session(token);
          if (!current?.account) {
            client.disconnect(true);
            return false;
          }
          data.accountId = current.account.id;
          data.role = current.account.role;
          return true;
        } catch {
          client.disconnect(true);
          return false;
        }
      })();
    }
    return data.authPromise;
  }

  async handleConnection(client: Socket) {
    await this.authenticateSocket(client);
  }

  handleDisconnect(client: Socket) {
    const data = client.data as SocketAuthData;
    data.roomId = undefined;
  }

  private async syncSocketAclRooms(
    socket: { id: string; join: (r: string) => Promise<void> | void; leave: (r: string) => Promise<void> | void; rooms: Set<string>; data: unknown },
    state: EngineGameState,
    accountId: string,
    role: AccountRole,
  ) {
    const roomId = state.roomId;
    const seat = state.seats.find(s => s.accountId === accountId) ?? null;

    await socket.join(`room:${roomId}:public`);
    if (seat) {
      await socket.join(`room:${roomId}:seat:${seat.id}`);
    }

    const wolfRoom = `room:${roomId}:werewolf`;
    if (seat && state.status !== 'lobby' && seat.role === 'werewolf') {
      await socket.join(wolfRoom);
    } else if (socket.rooms.has(wolfRoom)) {
      await socket.leave(wolfRoom);
    }

    const godRoom = `room:${roomId}:godview`;
    if (canAccountAccessGodView(state, accountId, role)) {
      await socket.join(godRoom);
    } else if (socket.rooms.has(godRoom)) {
      await socket.leave(godRoom);
    }
  }

  @SubscribeMessage('room:join')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { roomId?: string },
  ) {
    const authed = await this.authenticateSocket(client);
    const data = client.data as SocketAuthData;
    if (!authed || !data.accountId || !data.role || !payload?.roomId) {
      return { ok: false, error: 'UNAUTHENTICATED' };
    }
    const state = await this.werewolf.getRawRoomState(payload.roomId);
    if (!state) {
      return { ok: false, error: 'NOT_FOUND' };
    }

    if (data.roomId && data.roomId !== state.roomId) {
      for (const roomName of [...client.rooms]) {
        if (roomName.startsWith(`room:${data.roomId}:`)) {
          await client.leave(roomName);
        }
      }
    }

    data.roomId = state.roomId;
    await this.syncSocketAclRooms(client, state, data.accountId, data.role);

    const view = this.werewolf.projectFromState(state, data.accountId, data.role);
    client.emit('room:state', view);
    return { ok: true, roomId: state.roomId };
  }

  private async broadcastRoomUpdate(roomId: string, state: EngineGameState, reason: string) {
    if (!this.server) return;
    const sockets = await this.server.in(`room:${roomId}:public`).fetchSockets();
    for (const sock of sockets) {
      const data = sock.data as SocketAuthData;
      if (!data.accountId || !data.role) continue;
      await this.syncSocketAclRooms(sock, state, data.accountId, data.role);
      const projected = this.werewolf.projectFromState(state, data.accountId, data.role);
      sock.emit('room:state', projected);
      sock.emit('room:event', {
        roomId,
        reason,
        phase: state.phase,
        dayNumber: state.dayNumber,
      });
    }
  }
}
