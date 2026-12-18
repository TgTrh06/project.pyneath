import type { AppRoute, View } from '../shared/types/domain';

const appViews = new Set<View>([
  'login',
  'register',
  'lobby',
  'tournament',
  'settings',
]);
const landingSections = new Set(['', 'home', 'how-it-works', 'experience', 'before-you-start', 'landing-main']);

export function resolveHashView(hash: string): View {
  return resolveHashRoute(hash).view;
}

export function resolveHashRoute(hash: string): AppRoute {
  const candidate = hash.replace(/^#/, '');
  if (landingSections.has(candidate)) return { view: 'landing' };
  const joinMatch = candidate.match(/^join\/([A-Za-z0-9]{4,12})$/);
  if (joinMatch) return { view: 'join', id: joinMatch[1].toUpperCase() };
  const roomMatch = candidate.match(/^room\/([0-9a-f-]{36})$/);
  if (roomMatch) return { view: 'room', id: roomMatch[1] };
  const inspectorMatch = candidate.match(/^inspector\/([0-9a-f-]{36})$/);
  if (inspectorMatch) return { view: 'inspector', id: inspectorMatch[1] };
  return appViews.has(candidate as View) ? { view: candidate as View } : { view: 'lobby' };
}
