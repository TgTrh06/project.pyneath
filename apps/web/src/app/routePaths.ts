import type { AppRoute, View } from '../shared/types/domain';

export function resolveHashView(hash: string): View {
  return resolveHashRoute(hash).view;
}

export function resolveHashRoute(hash: string): AppRoute {
  const candidate = hash.replace(/^#/, '').replace(/^\/+/, '');
  if (!candidate || candidate === 'login' || candidate === 'home') return { view: 'login' };
  if (candidate === 'demo') return { view: 'demo' };
  if (candidate === 'overview' || candidate === 'dashboard' || candidate === 'vendor-home') {
    return { view: 'overview' };
  }
  if (candidate === 'review-queue') return { view: 'review-queue' };
  if (candidate === 'fraud-center') return { view: 'fraud-center' };
  if (candidate === 'reports') return { view: 'reports' };
  if (candidate === 'vendor-submit') return { view: 'vendor-submit' };
  if (candidate === 'vendor-statements') return { view: 'vendor-statements' };
  if (candidate === 'notifications') return { view: 'notifications' };
  if (candidate === 'settings') return { view: 'settings' };
  const settingsMatch = candidate.match(/^settings\/(profile|enterprise|appearance|ocr|security|api)$/);
  if (settingsMatch) return { view: 'settings', section: settingsMatch[1] };

  if (candidate === 'vendors' || candidate === 'vendors/watchlist' || candidate === 'watchlist') {
    return {
      view: 'vendors',
      section: candidate.endsWith('watchlist') ? 'watchlist' : 'vendors',
    };
  }
  if (candidate === 'audit') return { view: 'audit' };
  if (candidate === 'users') return { view: 'users' };

  if (candidate === 'expenses' || candidate === 'vendor/expenses') {
    return { view: 'expenses' };
  }
  const expenseMatch = candidate.match(/^(?:vendor\/)?expenses\/([A-Za-z0-9_-]{4,80})$/);
  if (expenseMatch) {
    return { view: 'expenses', id: expenseMatch[1] };
  }

  return { view: 'login' };
}
