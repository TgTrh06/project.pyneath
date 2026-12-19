import { useEffect, useState } from 'react';
import type { AccountRole } from '@pyneath/contracts';
import type { AppRoute, View } from '../shared/types/domain';
import { resolveHashRoute } from './routePaths';

export interface NavItem {
  view: View;
  label: string;
  mobileLabel: string;
}

export const vendorNavigationItems: NavItem[] = [
  { view: 'vendor', label: 'Cổng Nhà cung cấp', mobileLabel: 'Hồ sơ' },
  { view: 'settings', label: 'Cài đặt', mobileLabel: 'Cài đặt' },
];

export const accountantNavigationItems: NavItem[] = [
  { view: 'accountant', label: 'Bàn đối chiếu (Maker)', mobileLabel: 'Đối chiếu' },
  { view: 'settings', label: 'Cài đặt', mobileLabel: 'Cài đặt' },
];

export const adminNavigationItems: NavItem[] = [
  { view: 'admin', label: 'Kiểm duyệt & Quản trị', mobileLabel: 'Quản trị' },
  { view: 'accountant', label: 'Bàn đối chiếu', mobileLabel: 'Đối chiếu' },
  { view: 'settings', label: 'Cài đặt', mobileLabel: 'Cài đặt' },
];

export function getNavigationItemsForRole(role?: AccountRole): NavItem[] {
  if (role === 'admin') return adminNavigationItems;
  if (role === 'accountant') return accountantNavigationItems;
  return vendorNavigationItems;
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
