import { Module } from '@nestjs/common';
import { ConfigModule } from './platform/config/config.module';
import { HealthModule } from './platform/health/health.module';
import { SecurityModule } from './platform/security/security.module';
import { IdentityModule } from './modules/identity/identity.module';
import { ProfileModule } from './modules/profile/profile.module';
import { FocusModule } from './modules/focus/focus.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { PrivacyModule } from './modules/privacy/privacy.module';
import { CampModule } from './modules/camp/camp.module';
import { PactModule } from './modules/pact/pact.module';
import { SeedModule } from './modules/seed/seed.module';
import { PresenceModule } from './modules/presence/presence.module';
import { MemoryModule } from './modules/memory/memory.module';
import { AssistanceModule } from './modules/assistance/assistance.module';
import { PreferencesModule } from './modules/preferences/preferences.module';
import { PlannerModule } from './modules/planner/planner.module';
import { HabitsModule } from './modules/habits/habits.module';
import { RagModule } from './modules/rag/rag.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { AgentGatewayModule } from './modules/agent-gateway/agent-gateway.module';
import { PilotModule } from './modules/pilot/pilot.module';

@Module({
  imports: [
    ConfigModule, SecurityModule, HealthModule,
    IdentityModule,
    ProfileModule,
    CampModule,
    PactModule,
    FocusModule,
    SeedModule,
    PresenceModule,
    MemoryModule,
    AnalyticsModule,
    PrivacyModule,
    AssistanceModule,
    PreferencesModule,
    PlannerModule,
    HabitsModule,
    RagModule,
    ProjectsModule,
    AgentGatewayModule,
    PilotModule,
  ],
})
export class AppModule {}
