import { Module } from '@nestjs/common';
import { Subject } from 'rxjs';
import { DatabaseModule } from '../../platform/database/database.module';
import { IdentityModule } from '../identity/identity.module';
import {
  WEREWOLF_AGENT_CLIENT,
  WEREWOLF_PRIVACY_ACCESS,
  WEREWOLF_REALTIME_EVENTS,
  WEREWOLF_REPOSITORY,
  type WerewolfAgentClient,
  type WerewolfRealtimeEvents,
  type WerewolfRepository,
  type WerewolfRoomRealtimeEvent,
} from './application/werewolf.ports';
import { WerewolfService } from './application/werewolf.service';
import { HttpWerewolfAgentClient } from './infrastructure/werewolf-agent.client';
import { DrizzleWerewolfRepository } from './infrastructure/werewolf.repository';
import { WerewolfController } from './presentation/werewolf.controller';
import { WerewolfGateway } from './presentation/werewolf.gateway';

@Module({
  imports: [DatabaseModule, IdentityModule],
  controllers: [WerewolfController],
  providers: [
    DrizzleWerewolfRepository,
    HttpWerewolfAgentClient,
    { provide: WEREWOLF_REPOSITORY, useExisting: DrizzleWerewolfRepository },
    { provide: WEREWOLF_AGENT_CLIENT, useExisting: HttpWerewolfAgentClient },
    {
      provide: WEREWOLF_REALTIME_EVENTS,
      useFactory: (): WerewolfRealtimeEvents => {
        const subject = new Subject<WerewolfRoomRealtimeEvent>();
        return {
          roomUpdated: subject.asObservable(),
          publishRoomUpdated: (event: WerewolfRoomRealtimeEvent) => subject.next(event),
        };
      },
    },
    {
      provide: WerewolfService,
      inject: [WEREWOLF_REPOSITORY, WEREWOLF_AGENT_CLIENT, WEREWOLF_REALTIME_EVENTS],
      useFactory: (
        repository: WerewolfRepository,
        agent: WerewolfAgentClient,
        realtime: WerewolfRealtimeEvents,
      ) => new WerewolfService(repository, agent, realtime, { now: () => new Date() }),
    },
    { provide: WEREWOLF_PRIVACY_ACCESS, useExisting: WerewolfService },
    WerewolfGateway,
  ],
  exports: [WEREWOLF_PRIVACY_ACCESS],
})
export class WerewolfModule {}
