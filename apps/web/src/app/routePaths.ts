import type { AppRoute, View } from '../shared/types/domain';

const appViews = new Set<View>([
  'login',
  'register',
  'guest',
  'onboarding',
  'today',
  'path',
  'board',
  'progress',
  'coach',
  'settings',
]);

const landingSections = new Set(['', 'home', 'how-it-works', 'experience', 'before-you-start', 'landing-main']);

export function resolveHashView(hash: string): View {
  return resolveHashRoute(hash).view;
}

export function resolveHashRoute(hash: string): AppRoute {
  const candidate = hash.replace(/^#/, '');
  if (landingSections.has(candidate)) return { view: 'landing' };

  const boardMatch = candidate.match(/^board\/([A-Za-z0-9_-]{4,80})$/);
  if (boardMatch) return { view: 'board', id: boardMatch[1] };

  // Legacy aliases map cleanly without exposing old routes
  if (candidate === 'benchmarks') return { view: 'coach' };
  if (candidate === 'instructor') return { view: 'coach' };
  if (candidate === 'studio') return { view: 'board' };
  const legacyStudioMatch = candidate.match(/^studio\/([A-Za-z0-9_-]{4,80})$/);
  if (legacyStudioMatch) return { view: 'board', id: legacyStudioMatch[1] };

  return appViews.has(candidate as View) ? { view: candidate as View } : { view: 'today' };
}
