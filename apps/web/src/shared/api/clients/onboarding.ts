import { onboardingViewSchema, type OnboardingView } from '@pyneath/contracts';
import { mutation, request } from '../transport';

export const getOnboarding = async () => {
  const result = await request<{ onboarding: OnboardingView }>('/admin/onboarding');
  return { onboarding: onboardingViewSchema.parse(result.onboarding) };
};
export const collapseOnboarding = (collapsed: boolean) => mutation<{ onboarding: OnboardingView }>('/admin/onboarding', 'PATCH', { collapsed });
export const reviewOnboardingPolicy = (policyRevision: string) => mutation<{ onboarding: OnboardingView }>('/admin/onboarding/policy-review', 'POST', { policyRevision });
