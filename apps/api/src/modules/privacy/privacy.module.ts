import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { PostgresUnitOfWork } from '../../platform/database/postgres-unit-of-work';
import { FocusModule } from '../focus/focus.module';
import { FOCUS_ACCESS, type FocusPrivacyAccess } from '../focus/public-api';
import { IdentityModule } from '../identity/identity.module';
import { ACCOUNT_REMOVAL, IDENTITY_ACCESS, type AccountRemoval, type IdentityAccess } from '../identity/public-api';
import { PreferencesModule } from '../preferences/preferences.module';
import { PREFERENCES_ACCESS, type PreferencesPrivacyAccess } from '../preferences/public-api';
import { ProfileModule } from '../profile/profile.module';
import { PROFILE_ACCESS, type ProfileAccess } from '../profile/public-api';
import { SeedModule } from '../seed/seed.module';
import { SEED_ACCESS, type SeedAccess } from '../seed/public-api';
import { PrivacyService } from './application/privacy.service';
import { PrivacyController } from './presentation/privacy.controller';

@Module({
  imports: [DatabaseModule, IdentityModule, FocusModule, PreferencesModule, ProfileModule, SeedModule],
  controllers: [PrivacyController],
  providers: [
    {
      provide: PrivacyService,
      inject: [PostgresUnitOfWork, ACCOUNT_REMOVAL, IDENTITY_ACCESS, FOCUS_ACCESS, PREFERENCES_ACCESS, PROFILE_ACCESS, SEED_ACCESS],
      useFactory: (
        transactions: PostgresUnitOfWork,
        accounts: AccountRemoval,
        identity: IdentityAccess,
        focus: FocusPrivacyAccess,
        preferences: PreferencesPrivacyAccess,
        profile: ProfileAccess,
        seeds: SeedAccess,
      ) => new PrivacyService({ focus, preferences, profile, seeds }, accounts, identity, transactions, { now: () => new Date() }),
    },
  ],
})
export class PrivacyModule {}
