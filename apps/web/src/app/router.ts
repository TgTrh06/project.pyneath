import { useCallback, useEffect, useState } from 'react';
import type { AccountRole } from '@verune/contracts';
import {
  Building2,
  LayoutDashboard,
  ReceiptText,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { AppRoute, View } from '../shared/types/domain';
import { resolveHashRoute } from './routePaths';

export interface NavItem {
  key: string;
  hash: string;
  view: View;
  label: string;
  icon: LucideIcon;
  group?: string;
}

const OVERVIEW_ITEM: NavItem = {
  key: 'overview',
  hash: 'overview',
  view: 'overview',
  label: 'Tổng quan',
  icon: LayoutDashboard,
  group: 'Vận hành',
};

const EXPENSES_STAFF_ITEM: NavItem = {
  key: 'expenses',
  hash: 'expenses',
  view: 'expenses',
  label: 'Chi phí & Hóa đơn',
  icon: ReceiptText,
  group: 'Vận hành',
};

const EXPENSES_VENDOR_ITEM: NavItem = {
  key: 'expenses',
  hash: 'expenses',
  view: 'expenses',
  label: 'Chi phí được giao',
  icon: ReceiptText,
  group: 'Công việc',
};

const VENDORS_ITEM: NavItem = {
  key: 'vendors',
  hash: 'vendors',
  view: 'vendors',
  label: 'Nhà cung cấp & Watchlist',
  icon: Building2,
  group: 'Quản trị',
};

const VENDORS_ACCOUNTANT_ITEM: NavItem = {
  key: 'vendors',
  hash: 'vendors',
  view: 'vendors',
  label: 'Nhà cung cấp',
  icon: Building2,
  group: 'Vận hành',
};

const AUDIT_ITEM: NavItem = {
  key: 'audit',
  hash: 'audit',
  view: 'audit',
  label: 'Nhật ký kiểm toán',
  icon: ShieldCheck,
  group: 'Quản trị',
};

const USERS_ITEM: NavItem = {
  key: 'users',
  hash: 'users',
  view: 'users',
  label: 'Thành viên & Phân quyền',
  icon: Users,
  group: 'Quản trị',
};

const SETTINGS_ITEM: NavItem = {
  key: 'settings',
  hash: 'settings',
  view: 'settings',
  label: 'Cài đặt',
  icon: Settings,
};

export const adminNavigationItems: NavItem[] = [
  OVERVIEW_ITEM,
  EXPENSES_STAFF_ITEM,
  VENDORS_ITEM,
  AUDIT_ITEM,
  USERS_ITEM,
  SETTINGS_ITEM,
];

export const accountantNavigationItems: NavItem[] = [
  OVERVIEW_ITEM,
  EXPENSES_STAFF_ITEM,
  VENDORS_ACCOUNTANT_ITEM,
  SETTINGS_ITEM,
];

export const vendorNavigationItems: NavItem[] = [
  EXPENSES_VENDOR_ITEM,
  SETTINGS_ITEM,
];

export function getNavigationItemsForRole(role: AccountRole): NavItem[] {
  if (role === 'admin') return adminNavigationItems;
  if (role === 'accountant') return accountantNavigationItems;
  return vendorNavigationItems;
}

export function canOpenRoute(role: AccountRole, route: AppRoute): boolean {
  if (route.view === 'settings' || route.view === 'expenses') return true;
  if (role === 'admin') {
    return ['overview', 'vendors', 'audit', 'users'].includes(route.view);
  }
  if (role === 'accountant') {
    return ['overview', 'vendors'].includes(route.view);
  }
  return false;
}

export function getDefaultHashForRole(role?: AccountRole): string {
  if (role === 'vendor') return 'expenses';
  return 'overview';
}

export function isNavItemActive(item: NavItem, route: AppRoute): boolean {
  return item.view === route.view;
}

const readRoute = (): AppRoute => resolveHashRoute(location.hash);

export function useHashRouter() {
  const [route, setRoute] = useState<AppRoute>(readRoute);

  useEffect(() => {
    let accepted = location.hash;
    const handleHashChange = () => {
      if (
        document.querySelector('form[data-dirty="true"]') &&
        !window.confirm('Có thay đổi chưa lưu. Bỏ thay đổi và rời trang?')
      ) {
        history.replaceState(history.state, '', accepted);
        return;
      }
      accepted = location.hash;
      document.querySelectorAll<HTMLElement>('form[data-dirty]').forEach(form => {
        form.dataset.dirty = 'false';
      });
      setRoute(readRoute());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = useCallback((next: View | string, replace = false) => {
    const clean = next.replace(/^#/, '');
    const hash = clean || 'login';
    if (replace) history.replaceState(history.state, '', '#' + hash);
    if (replace || location.hash === `#${hash}`) {
      setRoute(readRoute());
      return;
    }
    location.hash = hash;
  }, []);

  return { route, navigate };
}
