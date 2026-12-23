import { z } from 'zod';

export const onboardingPolicySchema = z.object({
  id: z.string().uuid(), name: z.string(), priceTolerancePct: z.number(), qtyTolerancePct: z.number(),
  amountToleranceVnd: z.number(), ocrRequiredThreshold: z.number(), exceptionCodes: z.array(z.string()),
});
export const onboardingViewSchema = z.object({
  isEvaluation: z.boolean(), collapsed: z.boolean(), policyRevision: z.string(), policies: z.array(onboardingPolicySchema),
  items: z.object({ organization: z.boolean(), accountant: z.boolean(), vendor: z.boolean(), policy: z.boolean(), bundle: z.boolean() }),
});
export const acknowledgeOnboardingPolicySchema = z.object({ policyRevision: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
export const collapseOnboardingSchema = z.object({ collapsed: z.boolean() }).strict();
export type OnboardingView = z.infer<typeof onboardingViewSchema>;
