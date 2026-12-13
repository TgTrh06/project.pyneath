import type { AppRoute, View } from '../shared/types/domain';

const appViews = new Set<View>([
  'login',
  'register',
  'return',
  'projects',
  'planner',
  'habits',
  'assistant',
  'dashboard',
  'settings',
  'survey',
  'workspace-init',
]);
const landingSections = new Set(['', 'home', 'how-it-works', 'experience', 'before-you-start', 'landing-main']);

export function resolveHashView(hash: string): View {
  return resolveHashRoute(hash).view;
}

export function resolveHashRoute(hash: string): AppRoute {
  const candidate = hash.replace(/^#/, '');
  if (landingSections.has(candidate)) return { view: 'landing' };
  const sessionMatch = candidate.match(/^session\/([0-9a-f-]{36})$/);
  if (sessionMatch) return { view: 'session', id: sessionMatch[1] };
  return appViews.has(candidate as View) ? { view: candidate as View } : { view: 'return' };
}
