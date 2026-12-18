import { Module } from '@nestjs/common';
import { ConfigModule } from './platform/config/config.module';
import { HealthModule } from './platform/health/health.module';
import { SecurityModule } from './platform/security/security.module';
import { IdentityModule } from './modules/identity/identity.module';
import { ProfileModule } from './modules/profile/profile.module';
import { PrivacyModule } from './modules/privacy/privacy.module';
import { PreferencesModule } from './modules/preferences/preferences.module';
import { SocraticModule } from './modules/socratic/socratic.module';

@Module({
  imports: [
    ConfigModule,
    SecurityModule,
    HealthModule,
    IdentityModule,
    ProfileModule,
    PrivacyModule,
    PreferencesModule,
    SocraticModule,
  ],
})
export class AppModule {}
