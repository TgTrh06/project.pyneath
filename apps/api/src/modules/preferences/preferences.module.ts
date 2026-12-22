import { ReconciliationModule } from '../reconciliation/reconciliation.module';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { PREFERENCES_ACCESS } from './application/preferences.ports';
import { PreferencesService } from './application/preferences.service';
import { DrizzlePreferencesRepository } from './infrastructure/preferences.repository';
import { PreferencesController } from './presentation/preferences.controller';

@Module({
  imports: [DatabaseModule, ReconciliationModule],
  controllers: [PreferencesController],
  providers: [
    DrizzlePreferencesRepository,
    {
      provide: PreferencesService,
      inject: [DrizzlePreferencesRepository],
      useFactory: (repository: DrizzlePreferencesRepository) => new PreferencesService(repository, { now: () => new Date() }),
    },
    { provide: PREFERENCES_ACCESS, useExisting: PreferencesService },
  ],
  exports: [PREFERENCES_ACCESS],
})
export class PreferencesModule {}
