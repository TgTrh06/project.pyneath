import { createHash } from 'node:crypto';
import type { OnboardingView } from '@pyneath/contracts';
import type { AccountIdentity, OrganizationSetupAccess } from '../../identity/public-api';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { ReconciliationRepository } from './reconciliation.ports';

export interface OnboardingStateRepository {
  read(organizationId: string, userId: string, revision: string): Promise<{ collapsed: boolean; reviewed: boolean }>;
  save(organizationId: string, userId: string, patch: { collapsed?: boolean; reviewedPolicyRevision?: string; reviewedAt?: Date }): Promise<void>;
}

export class OnboardingService {
  constructor(private readonly states: OnboardingStateRepository, private readonly facts: OrganizationSetupAccess,
    private readonly reconciliation: ReconciliationRepository) {}

  private authorize(actor: AccountIdentity) {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
  }

  private async policies(organizationId: string) {
    await this.reconciliation.ensureDefaultTolerancePolicy(organizationId);
    const rows = (await this.reconciliation.listTolerancePolicies(organizationId)).sort((a, b) => a.id.localeCompare(b.id));
    const policies = rows.map(p => ({ id: p.id, name: p.name, priceTolerancePct: p.priceTolerancePct, qtyTolerancePct: p.qtyTolerancePct,
      amountToleranceVnd: p.amountToleranceVnd, ocrRequiredThreshold: p.ocrRequiredThreshold ?? 85, exceptionCodes: [...(p.exceptionCodes ?? [])].sort() }));
    const policyRevision = createHash('sha256').update(JSON.stringify(rows.map((p, i) => [policies[i], p.updatedAt.toISOString()]))).digest('hex');
    return { policies, policyRevision };
  }

  async view(actor: AccountIdentity): Promise<OnboardingView> {
    this.authorize(actor);
    const facts = await this.facts.setupFacts(actor.organizationId);
    if (!facts) throw new BusinessError('FORBIDDEN');
    const policy = await this.policies(actor.organizationId);
    if (facts.isEvaluation) return { ...policy, isEvaluation: true, collapsed: false,
      items: { organization: false, accountant: false, vendor: false, policy: false, bundle: false } };
    const [state, vendors, bundles] = await Promise.all([this.states.read(actor.organizationId, actor.id, policy.policyRevision),
      this.reconciliation.listVendors(actor.organizationId), this.reconciliation.listBundles(actor.organizationId)]);
    return { ...policy, isEvaluation: false, collapsed: state.collapsed,
      items: { organization: true, accountant: facts.hasActiveAccountant, vendor: vendors.length > 0, policy: state.reviewed,
        bundle: bundles.some(bundle => bundle.status !== 'processing' && bundle.status !== 'uploaded') } };
  }

  async update(actor: AccountIdentity, patch: { collapsed?: boolean; policyRevision?: string }) {
    this.authorize(actor);
    const facts = await this.facts.setupFacts(actor.organizationId);
    if (!facts || facts.isEvaluation) throw new BusinessError('FORBIDDEN');
    if (patch.policyRevision !== undefined) {
      const current = await this.policies(actor.organizationId);
      if (patch.policyRevision !== current.policyRevision) throw new BusinessError('STATE_CONFLICT');
      await this.states.save(actor.organizationId, actor.id, { reviewedPolicyRevision: current.policyRevision, reviewedAt: new Date() });
    } else if (patch.collapsed !== undefined) await this.states.save(actor.organizationId, actor.id, { collapsed: patch.collapsed });
    return this.view(actor);
  }
}
