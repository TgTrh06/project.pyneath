import type { AppRoute, View } from '../shared/types/domain';

const landingSections = new Set(['', 'home', 'features', 'workflow', 'security-faq', 'landing-main']);
const vendorSections = new Set(['upload', 'bundles', 'clarifications', 'expenses']);
const accountantSections = new Set(['upload', 'queue', 'clarifications', 'references']);
const adminSections = new Set(['upload', 'approvals', 'clarifications', 'metrics', 'audit', 'master-data', 'users', 'references']);

export function resolveHashView(hash: string): View {
  return resolveHashRoute(hash).view;
}

export function resolveHashRoute(hash: string): AppRoute {
  const candidate = hash.replace(/^#/, '').replace(/^\/+/, '');
  if (landingSections.has(candidate)) return { view: 'landing' };

  if (candidate === 'login') return { view: 'login' };
  if (candidate === 'register') return { view: 'register' };
  if (candidate === 'demo') return { view: 'demo' };
  if (candidate === 'settings') return { view: 'settings' };

  // OJT Core Expenses routes
  if (candidate === 'expenses') return { view: 'expenses' };
  const staffExpenseMatch = candidate.match(/^expenses\/([A-Za-z0-9_-]{4,80})$/);
  if (staffExpenseMatch) return { view: 'expenses', id: staffExpenseMatch[1] };
  if (candidate === 'vendor/expenses') return { view: 'vendor', section: 'expenses' };
  const vendorExpenseMatch = candidate.match(/^vendor\/expenses\/([A-Za-z0-9_-]{4,80})$/);
  if (vendorExpenseMatch) return { view: 'vendor', section: 'expenses', id: vendorExpenseMatch[1] };

  // Multi-page nested routes
  const bundleMatch = candidate.match(/^(vendor|accountant|admin)\/bundles\/([A-Za-z0-9_-]{4,80})$/);
  if (bundleMatch) {
    const view = bundleMatch[1] as 'vendor' | 'accountant' | 'admin';
    const section = view === 'vendor' ? 'bundles' : view === 'accountant' ? 'queue' : 'approvals';
    return { view, section, id: bundleMatch[2] };
  }

  const parts = candidate.split('/');
  const root = parts[0];
  const sub = parts[1];
  if (parts.length > 2) return { view: 'login' };

  if (root === 'vendor') {
    if (!sub) return { view: 'vendor', section: 'bundles' };
    if (vendorSections.has(sub)) return { view: 'vendor', section: sub };
    if (/^[A-Za-z0-9_-]{4,80}$/.test(sub)) return { view: 'vendor', section: 'bundles', id: sub };
    return { view: 'vendor', section: 'bundles' };
  }

  if (root === 'accountant') {
    if (!sub) return { view: 'accountant', section: 'queue' };
    if (accountantSections.has(sub)) return { view: 'accountant', section: sub };
    if (/^[A-Za-z0-9_-]{4,80}$/.test(sub)) return { view: 'accountant', section: 'queue', id: sub };
    return { view: 'accountant', section: 'queue' };
  }

  if (root === 'admin') {
    if (!sub) return { view: 'admin', section: 'approvals' };
    if (adminSections.has(sub)) return { view: 'admin', section: sub };
    if (/^[A-Za-z0-9_-]{4,80}$/.test(sub)) return { view: 'admin', section: 'approvals', id: sub };
    return { view: 'admin', section: 'approvals' };
  }

  return { view: 'login' };
}
