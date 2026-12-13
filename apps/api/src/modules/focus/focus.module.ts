import { Module } from '@nestjs/common';
import { Subject } from 'rxjs';
import { DatabaseModule } from '../../platform/database/database.module';
import { PostgresUnitOfWork } from '../../platform/database/postgres-unit-of-work';
import { AnalyticsModule } from '../analytics/analytics.module';
import { ANALYTICS, type Analytics } from '../analytics/public-api';
import { ProfileModule } from '../profile/profile.module';
import { SeedModule } from '../seed/seed.module';
import { SEED_ACCESS, type SeedAccess } from '../seed/public-api';
import { FOCUS_CONTEXT_READER } from './application/focus-context.ports';
import { FOCUS_ACCESS } from './application/focus.ports';
import { FocusService } from './application/focus.service';
import type { PresenceChange } from './domain/focus';
import { FocusMaintenance } from './infrastructure/focus-maintenance';
import { DrizzleFocusRepository } from './infrastructure/focus.repository';
import { FocusController } from './presentation/focus.controller';

@Module({
  imports: [DatabaseModule, ProfileModule, SeedModule, AnalyticsModule],
  controllers: [FocusController],
  providers: [
    DrizzleFocusRepository,
    FocusMaintenance,
    {
      provide: FocusService,
      inject: [DrizzleFocusRepository, PostgresUnitOfWork, SEED_ACCESS, ANALYTICS],
      useFactory: (
        repository: DrizzleFocusRepository,
        transactions: PostgresUnitOfWork,
        seeds: SeedAccess,
        analytics: Analytics,
      ) => new FocusService(repository, transactions, seeds, analytics, { now: () => new Date() }, { changes: new Subject<string>(), presenceChanges: new Subject<PresenceChange>() }),
    },
    { provide: FOCUS_ACCESS, useExisting: FocusService },
    { provide: FOCUS_CONTEXT_READER, useExisting: DrizzleFocusRepository },
  ],
  exports: [FOCUS_ACCESS, FOCUS_CONTEXT_READER],
})
export class FocusModule {}
