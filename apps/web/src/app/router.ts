import { useEffect, useState } from 'react';
import type { AppRoute, View } from '../shared/types/domain';
import { resolveHashRoute } from './routePaths';

export const primaryNavigationItems: Array<{ view: View; label: string }> = [
  { view: 'return', label: 'Hôm nay' },
  { view: 'projects', label: 'Sổ dự án' },
  { view: 'planner', label: 'Lịch ngày' },
  { view: 'habits', label: 'Thói quen' },
  { view: 'assistant', label: 'Trợ lý Marten' },
  { view: 'dashboard', label: 'Nhìn lại' },
];

export const navigationItems: Array<{ view: View; label: string }> = [
  ...primaryNavigationItems,
  { view: 'settings', label: 'Cài đặt' },
];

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
