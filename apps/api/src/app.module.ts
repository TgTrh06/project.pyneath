import { Module } from '@nestjs/common';
import { ConfigModule } from './platform/config/config.module';
import { HealthModule } from './platform/health/health.module';
import { OpenApiModule } from './platform/openapi/openapi.module';
import { SecurityModule } from './platform/security/security.module';
import { IdentityModule } from './modules/identity/identity.module';
import { PreferencesModule } from './modules/preferences/preferences.module';
import { ReconciliationModule } from './modules/reconciliation/reconciliation.module';
import { ExpensesModule } from './modules/expenses/expenses.module';

@Module({
  imports: [
    ConfigModule,
    SecurityModule,
    HealthModule,
    OpenApiModule,
    IdentityModule,
    PreferencesModule,
    ReconciliationModule,
    ExpensesModule,
  ],
})
export class AppModule {}
