import { useEffect, useState } from 'react';
import type { AccountRole } from '@pyneath/contracts';
import type { StaticIconName } from '../shared/components/icons/StaticIcons';
import type { AppRoute, View } from '../shared/types/domain';
import { resolveHashRoute } from './routePaths';

export interface NavItem {
  key: string;
  hash: string;
  view: View;
  section?: string;
  label: string;
  icon: StaticIconName;
  group?: string;
}

export const vendorNavigationItems: NavItem[] = [
  { key: 'vendor-upload', hash: 'vendor/upload', view: 'vendor', section: 'upload', label: 'Nộp chứng từ', icon: 'upload', group: 'Đối chiếu' },
  { key: 'vendor-bundles', hash: 'vendor/bundles', view: 'vendor', section: 'bundles', label: 'Hồ sơ đã nộp', icon: 'fileText', group: 'Đối chiếu' },
  { key: 'vendor-clarifications', hash: 'vendor/clarifications', view: 'vendor', section: 'clarifications', label: 'Yêu cầu giải trình', icon: 'send', group: 'Trao đổi' },
  { key: 'settings', hash: 'settings', view: 'settings', label: 'Cài đặt', icon: 'settings', group: 'Tài khoản' },
];

export const accountantNavigationItems: NavItem[] = [
  { key: 'accountant-upload', hash: 'accountant/upload', view: 'accountant', section: 'upload', label: 'Tạo giao dịch mới', icon: 'upload', group: 'Đối chiếu (Maker)' },
  { key: 'accountant-queue', hash: 'accountant/queue', view: 'accountant', section: 'queue', label: 'Hàng đợi đối chiếu', icon: 'gitCompare', group: 'Đối chiếu (Maker)' },
  { key: 'accountant-clarifications', hash: 'accountant/clarifications', view: 'accountant', section: 'clarifications', label: 'Yêu cầu làm rõ', icon: 'send', group: 'Đối chiếu (Maker)' },
  { key: 'accountant-references', hash: 'accountant/references', view: 'accountant', section: 'references', label: 'Tra cứu PO & GRN', icon: 'layers', group: 'Đối chiếu (Maker)' },
  { key: 'settings', hash: 'settings', view: 'settings', label: 'Cài đặt', icon: 'settings', group: 'Tài khoản' },
];

export const adminNavigationItems: NavItem[] = [
  { key: 'admin-upload', hash: 'admin/upload', view: 'admin', section: 'upload', label: 'Tạo giao dịch mới', icon: 'upload', group: 'Giao dịch & Kiểm duyệt' },
  { key: 'admin-approvals', hash: 'admin/approvals', view: 'admin', section: 'approvals', label: 'Hồ sơ & Phê duyệt', icon: 'shield', group: 'Giao dịch & Kiểm duyệt' },
  { key: 'admin-clarifications', hash: 'admin/clarifications', view: 'admin', section: 'clarifications', label: 'Yêu cầu làm rõ', icon: 'send', group: 'Giao dịch & Kiểm duyệt' },
  { key: 'admin-metrics', hash: 'admin/metrics', view: 'admin', section: 'metrics', label: 'Tổng quan & Chỉ số', icon: 'dashboard', group: 'Quản trị & Kiểm toán' },
  { key: 'admin-audit', hash: 'admin/audit', view: 'admin', section: 'audit', label: 'Nhật ký Kiểm toán', icon: 'lock', group: 'Quản trị & Kiểm toán' },
  { key: 'admin-master-data', hash: 'admin/master-data', view: 'admin', section: 'master-data', label: 'Dữ liệu chuẩn', icon: 'building', group: 'Quản trị & Kiểm toán' },
  { key: 'admin-users', hash: 'admin/users', view: 'admin', section: 'users', label: 'Nhân sự & Phân quyền', icon: 'users', group: 'Quản trị & Kiểm toán' },
  { key: 'settings', hash: 'settings', view: 'settings', label: 'Cài đặt', icon: 'settings', group: 'Tài khoản' },
];

export function getNavigationItemsForRole(role?: AccountRole): NavItem[] {
  if (role === 'admin') return adminNavigationItems;
  if (role === 'accountant') return accountantNavigationItems;
  return vendorNavigationItems;
}

export function getDefaultHashForRole(role?: AccountRole): string {
  if (role === 'admin') return 'admin/approvals';
  if (role === 'accountant') return 'accountant/queue';
  return 'vendor/bundles';
}

export function isNavItemActive(item: NavItem, route: AppRoute): boolean {
  if (item.view !== route.view) return false;
  if (!item.section) return true;
  if (!route.section) {
    return (
      (item.view === 'vendor' && item.section === 'bundles') ||
      (item.view === 'accountant' && item.section === 'queue') ||
      (item.view === 'admin' && item.section === 'approvals')
    );
  }
  return item.section === route.section;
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
    const clean = next.replace(/^#/, '');
    const hash = clean === 'landing' ? 'home' : clean;
    if (location.hash === `#${hash}`) {
      setRoute(readRoute());
      return;
    }
    location.hash = hash;
  };

  return { route, navigate };
}
