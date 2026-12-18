import { useEffect, useState } from 'react';
import type { AccountRole } from '@pyneath/contracts';
import type { AppRoute, View } from '../shared/types/domain';
import { resolveHashRoute } from './routePaths';

export interface NavItem {
  view: View;
  label: string;
  mobileLabel: string;
}

export const learnerNavigationItems: NavItem[] = [
  { view: 'today', label: 'Hôm nay', mobileLabel: 'Hôm nay' },
  { view: 'path', label: 'Lộ trình', mobileLabel: 'Lộ trình' },
  { view: 'board', label: 'Bàn cờ', mobileLabel: 'Bàn cờ' },
  { view: 'progress', label: 'Tiến bộ', mobileLabel: 'Tiến bộ' },
];

export const coachNavigationItems: NavItem[] = [
  { view: 'coach', label: 'Huấn luyện viên', mobileLabel: 'Huấn luyện' },
  { view: 'settings', label: 'Cài đặt', mobileLabel: 'Cài đặt' },
];

export function getNavigationItemsForRole(role?: AccountRole): NavItem[] {
  if (role === 'instructor' || role === 'admin') {
    return coachNavigationItems;
  }
  return learnerNavigationItems;
}

const readRoute = (): AppRoute => resolveHashRoute(location.hash);

export function useHashRouter() {
  const [route, setRoute] = useState<AppRoute>(readRoute);

  useEffect(() => {
    const handleHashChange = () => setRoute(readRoute());
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = (next: View | string) => {
    const hash = next === 'landing' ? 'home' : next;
    if (location.hash === `#${hash}`) {
      setRoute(readRoute());
      return;
    }
    location.hash = hash;
  };

  return { route, navigate };
}
