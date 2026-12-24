import { Injectable } from '@nestjs/common';
import { and, eq, isNotNull } from 'drizzle-orm';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import type { OnboardingStateRepository } from '../application/onboarding.service';
import { onboardingState } from './onboarding.schema';

@Injectable()
export class DrizzleOnboardingRepository implements OnboardingStateRepository {
  constructor(private readonly transactions: PostgresUnitOfWork) {}
  async read(organizationId: string, userId: string, revision: string) {
    const own = (await this.transactions.reader().select().from(onboardingState)
      .where(and(eq(onboardingState.organizationId, organizationId), eq(onboardingState.userId, userId))))[0];
    const review = await this.transactions.reader().select({ userId: onboardingState.userId }).from(onboardingState)
      .where(and(eq(onboardingState.organizationId, organizationId), eq(onboardingState.reviewedPolicyRevision, revision), isNotNull(onboardingState.reviewedAt))).limit(1);
    return { collapsed: own?.collapsed ?? false, reviewed: review.length > 0 };
  }
  async save(organizationId: string, userId: string, patch: { collapsed?: boolean; reviewedPolicyRevision?: string; reviewedAt?: Date }) {
    await this.transactions.reader().insert(onboardingState).values({ organizationId, userId, ...patch })
      .onConflictDoUpdate({ target: [onboardingState.organizationId, onboardingState.userId], set: patch });
  }
}
