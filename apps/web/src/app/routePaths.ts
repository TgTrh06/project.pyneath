import type { AppRoute, View } from '../shared/types/domain';

const appViews = new Set<View>([
  'login',
  'register',
  'demo',
  'vendor',
  'accountant',
  'admin',
  'settings',
]);

const landingSections = new Set(['', 'home', 'features', 'workflow', 'security-faq', 'landing-main']);

export function resolveHashView(hash: string): View {
  return resolveHashRoute(hash).view;
}

export function resolveHashRoute(hash: string): AppRoute {
  const candidate = hash.replace(/^#/, '');
  if (landingSections.has(candidate)) return { view: 'landing' };

  const bundleMatch = candidate.match(/^(vendor|accountant|admin)\/([A-Za-z0-9_-]{4,80})$/);
  if (bundleMatch) {
    return { view: bundleMatch[1] as View, id: bundleMatch[2] };
  }

  return appViews.has(candidate as View) ? { view: candidate as View } : { view: 'accountant' };
}
