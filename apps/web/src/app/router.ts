import { useEffect, useState } from 'react';
import type { AppRoute, View } from '../shared/types/domain';
import { resolveHashRoute } from './routePaths';

export const primaryNavigationItems: Array<{ view: View; label: string }> = [
  { view: 'return', label: 'Hôm nay & Pomodoro' },
  { view: 'projects', label: 'Dự án & Task DAG' },
  { view: 'planner', label: 'Lịch Time-block' },
  { view: 'habits', label: 'Thói quen' },
  { view: 'assistant', label: 'Multi-Agent Studio' },
  { view: 'dashboard', label: 'Phân tích Hiệu chỉnh' },
];

export const coworkingNavigationItems: Array<{ view: View; label: string }> = [
  { view: 'camps', label: 'Không gian nhóm' },
  { view: 'pacts', label: 'Cam kết phiên' },
];

export const navigationItems: Array<{ view: View; label: string }> = [
  ...primaryNavigationItems,
  ...coworkingNavigationItems,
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
