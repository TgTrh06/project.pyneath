import type { AppRoute, View } from '../shared/types/domain';

const appViews = new Set<View>([
  'login',
  'register',
  'guest',
  'studio',
  'instructor',
  'benchmarks',
  'settings',
]);

const landingSections = new Set(['', 'home', 'how-it-works', 'experience', 'before-you-start', 'landing-main']);

export function resolveHashView(hash: string): View {
  return resolveHashRoute(hash).view;
}

export function resolveHashRoute(hash: string): AppRoute {
  const candidate = hash.replace(/^#/, '');
  if (landingSections.has(candidate)) return { view: 'landing' };
  const studioMatch = candidate.match(/^studio\/([A-Za-z0-9_-]{4,80})$/);
  if (studioMatch) return { view: 'studio', id: studioMatch[1] };
  return appViews.has(candidate as View) ? { view: candidate as View } : { view: 'studio' };
}
