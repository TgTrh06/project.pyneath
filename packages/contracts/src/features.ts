import { z } from 'zod';

export const veruneFeatureModeSchema = z.enum(['core', 'full']);
export type VeruneFeatureMode = z.infer<typeof veruneFeatureModeSchema>;

export const featureFlagsSchema = z.object({
  fraudShield: z.boolean(),
  auditHashChain: z.boolean(),
  threeWayAdvanced: z.boolean(),
  demoShowcase: z.boolean(),
});
export type FeatureFlags = z.infer<typeof featureFlagsSchema>;

export const featureFlagsOverrideSchema = featureFlagsSchema.partial();
export type FeatureFlagsOverride = z.infer<typeof featureFlagsOverrideSchema>;

export const featureFlagsResponseSchema = z.object({
  mode: veruneFeatureModeSchema,
  flags: featureFlagsSchema,
  overrides: featureFlagsOverrideSchema.default({}),
});
export type FeatureFlagsResponse = z.infer<typeof featureFlagsResponseSchema>;

export function resolveFeatureFlags(
  envMode: VeruneFeatureMode,
  orgOverrides?: Partial<Record<string, boolean>> | null,
): FeatureFlags {
  const base: FeatureFlags =
    envMode === 'core'
      ? {
          fraudShield: false,
          auditHashChain: false,
          threeWayAdvanced: false,
          demoShowcase: false,
        }
      : {
          fraudShield: true,
          auditHashChain: true,
          threeWayAdvanced: true,
          demoShowcase: true,
        };

  if (!orgOverrides) return base;
  return {
    fraudShield: typeof orgOverrides.fraudShield === 'boolean' ? orgOverrides.fraudShield : base.fraudShield,
    auditHashChain:
      typeof orgOverrides.auditHashChain === 'boolean' ? orgOverrides.auditHashChain : base.auditHashChain,
    threeWayAdvanced:
      typeof orgOverrides.threeWayAdvanced === 'boolean' ? orgOverrides.threeWayAdvanced : base.threeWayAdvanced,
    demoShowcase: typeof orgOverrides.demoShowcase === 'boolean' ? orgOverrides.demoShowcase : base.demoShowcase,
  };
}
