import { useEffect, useState } from 'react';
import type { AppRoute, View } from '../shared/types/domain';
import { resolveHashRoute } from './routePaths';

export const primaryNavigationItems: Array<{ view: View; label: string; mobileLabel: string }> = [
  { view: 'studio', label: 'Studio Học Tập', mobileLabel: 'Studio' },
  { view: 'instructor', label: 'Giảng Viên', mobileLabel: 'Giảng viên' },
  { view: 'benchmarks', label: 'Benchmark Lab', mobileLabel: 'Đánh giá' },
];

export const navigationItems: Array<{ view: View; label: string; mobileLabel: string }> = [
  ...primaryNavigationItems,
  { view: 'settings', label: 'Cài đặt', mobileLabel: 'Cài đặt' },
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
