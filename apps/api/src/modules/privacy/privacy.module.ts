import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { PostgresUnitOfWork } from '../../platform/database/postgres-unit-of-work';
import { IdentityModule } from '../identity/identity.module';
import { ACCOUNT_REMOVAL, IDENTITY_ACCESS, type AccountRemoval, type IdentityAccess } from '../identity/public-api';
import { PreferencesModule } from '../preferences/preferences.module';
import { PREFERENCES_ACCESS, type PreferencesPrivacyAccess } from '../preferences/public-api';
import { ProfileModule } from '../profile/profile.module';
import { PROFILE_ACCESS, type ProfileAccess } from '../profile/public-api';
import { WerewolfModule } from '../werewolf/werewolf.module';
import { WEREWOLF_PRIVACY_ACCESS, type WerewolfPrivacyAccess } from '../werewolf/public-api';
import { PrivacyService } from './application/privacy.service';
import { PrivacyController } from './presentation/privacy.controller';

@Module({
  imports: [DatabaseModule, IdentityModule, PreferencesModule, ProfileModule, WerewolfModule],
  controllers: [PrivacyController],
  providers: [
    {
      provide: PrivacyService,
      inject: [PostgresUnitOfWork, ACCOUNT_REMOVAL, IDENTITY_ACCESS, PREFERENCES_ACCESS, PROFILE_ACCESS, WEREWOLF_PRIVACY_ACCESS],
      useFactory: (
        transactions: PostgresUnitOfWork,
        accounts: AccountRemoval,
        identity: IdentityAccess,
        preferences: PreferencesPrivacyAccess,
        profile: ProfileAccess,
        werewolf: WerewolfPrivacyAccess,
      ) => new PrivacyService({ preferences, profile, werewolf }, accounts, identity, transactions, { now: () => new Date() }),
    },
  ],
})
export class PrivacyModule {}
