import { useCallback, useEffect, useState } from 'react';
import type { AccountRole } from '@verune/contracts';
import type { AppLocale } from '../shared/i18n';
import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  ClipboardCheck,
  FileSpreadsheet,
  FileUp,
  LayoutDashboard,
  ReceiptText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { AppRoute, View } from '../shared/types/domain';
import { resolveHashRoute } from './routePaths';

export type SidebarBadgeKey = 'reviewQueue' | 'fraudAlerts' | 'vendorActions' | 'notifications';

export interface NavItem {
  key: string;
  hash: string;
  view: View;
  label: string;
  labelEn: string;
  icon: LucideIcon;
  group?: string;
  groupEn?: string;
  badgeKey?: SidebarBadgeKey;
}

export function getNavItemLabel(item: NavItem, locale: AppLocale): string {
  return locale === 'en' ? item.labelEn : item.label;
}

export function getNavItemGroup(item: NavItem, locale: AppLocale): string | undefined {
  return locale === 'en' ? item.groupEn : item.group;
}

const OVERVIEW_STAFF_ITEM: NavItem = {
  key: 'overview',
  hash: 'overview',
  view: 'overview',
  label: 'Tổng quan',
  labelEn: 'Overview',
  icon: LayoutDashboard,
  group: 'Vận hành',
  groupEn: 'Operations',
};

const OVERVIEW_VENDOR_ITEM: NavItem = {
  key: 'overview',
  hash: 'overview',
  view: 'overview',
  label: 'Tổng quan đối tác',
  labelEn: 'Partner Overview',
  icon: LayoutDashboard,
  group: 'Cổng đối tác',
  groupEn: 'Partner Portal',
};

const EXPENSES_STAFF_ITEM: NavItem = {
  key: 'expenses',
  hash: 'expenses',
  view: 'expenses',
  label: 'Chi phí & Hóa đơn',
  labelEn: 'Expenses & Invoices',
  icon: ReceiptText,
  group: 'Vận hành',
  groupEn: 'Operations',
};

const EXPENSES_VENDOR_ITEM: NavItem = {
  key: 'expenses',
  hash: 'expenses',
  view: 'expenses',
  label: 'Chi phí được giao',
  labelEn: 'Assigned Expenses',
  icon: ReceiptText,
  group: 'Cổng đối tác',
  groupEn: 'Partner Portal',
  badgeKey: 'vendorActions',
};

const REVIEW_QUEUE_ITEM: NavItem = {
  key: 'review-queue',
  hash: 'review-queue',
  view: 'review-queue',
  label: 'Hàng đợi rà soát',
  labelEn: 'Review Queue',
  icon: ClipboardCheck,
  group: 'Vận hành',
  groupEn: 'Operations',
  badgeKey: 'reviewQueue',
};

const FRAUD_CENTER_STAFF_ITEM: NavItem = {
  key: 'fraud-center',
  hash: 'fraud-center',
  view: 'fraud-center',
  label: 'Trung tâm Fraud Shield',
  labelEn: 'Fraud Shield Center',
  icon: ShieldAlert,
  group: 'Kiểm soát & Báo cáo',
  groupEn: 'Controls & Reports',
  badgeKey: 'fraudAlerts',
};

const REPORTS_ITEM: NavItem = {
  key: 'reports',
  hash: 'reports',
  view: 'reports',
  label: 'Báo cáo & Bảng kê GTGT',
  labelEn: 'Reports & VAT Ledger',
  icon: BarChart3,
  group: 'Kiểm soát & Báo cáo',
  groupEn: 'Controls & Reports',
};

const VENDOR_SUBMIT_ITEM: NavItem = {
  key: 'vendor-submit',
  hash: 'vendor-submit',
  view: 'vendor-submit',
  label: 'Nộp nhanh & Kiểm tra NĐ123',
  labelEn: 'Quick Submit & NĐ123',
  icon: FileUp,
  group: 'Cổng đối tác',
  groupEn: 'Partner Portal',
};

const VENDOR_STATEMENTS_ITEM: NavItem = {
  key: 'vendor-statements',
  hash: 'vendor-statements',
  view: 'vendor-statements',
  label: 'Đối soát & Lịch sử HĐ',
  labelEn: 'Statements & History',
  icon: FileSpreadsheet,
  group: 'Cổng đối tác',
  groupEn: 'Partner Portal',
};

const VENDORS_ITEM: NavItem = {
  key: 'vendors',
  hash: 'vendors',
  view: 'vendors',
  label: 'Nhà cung cấp & Watchlist',
  labelEn: 'Vendors & Watchlist',
  icon: Building2,
  group: 'Quản trị',
  groupEn: 'Administration',
};

const VENDORS_ACCOUNTANT_ITEM: NavItem = {
  key: 'vendors',
  hash: 'vendors',
  view: 'vendors',
  label: 'Nhà cung cấp',
  labelEn: 'Vendors',
  icon: Building2,
  group: 'Vận hành',
  groupEn: 'Operations',
};

const AUDIT_ITEM: NavItem = {
  key: 'audit',
  hash: 'audit',
  view: 'audit',
  label: 'Nhật ký kiểm toán',
  labelEn: 'Audit Log',
  icon: ShieldCheck,
  group: 'Quản trị',
  groupEn: 'Administration',
};

const USERS_ITEM: NavItem = {
  key: 'users',
  hash: 'users',
  view: 'users',
  label: 'Thành viên & Phân quyền',
  labelEn: 'Members & Roles',
  icon: Users,
  group: 'Quản trị',
  groupEn: 'Administration',
};

const NOTIFICATIONS_ITEM: NavItem = {
  key: 'notifications',
  hash: 'notifications',
  view: 'notifications',
  label: 'Hộp thư thông báo',
  labelEn: 'Notifications',
  icon: Bell,
  badgeKey: 'notifications',
};

const GUIDE_ITEM: NavItem = {
  key: 'guide',
  hash: 'guide',
  view: 'guide',
  label: 'Hướng dẫn & NĐ123',
  labelEn: 'Guide & Decree 123',
  icon: BookOpen,
};

const SETTINGS_ITEM: NavItem = {
  key: 'settings',
  hash: 'settings',
  view: 'settings',
  label: 'Cài đặt',
  labelEn: 'Settings',
  icon: Settings,
};

export const adminNavigationItems: NavItem[] = [
  OVERVIEW_STAFF_ITEM,
  EXPENSES_STAFF_ITEM,
  REVIEW_QUEUE_ITEM,
  FRAUD_CENTER_STAFF_ITEM,
  REPORTS_ITEM,
  VENDORS_ITEM,
  AUDIT_ITEM,
  USERS_ITEM,
  NOTIFICATIONS_ITEM,
  GUIDE_ITEM,
  SETTINGS_ITEM,
];

export const accountantNavigationItems: NavItem[] = [
  OVERVIEW_STAFF_ITEM,
  EXPENSES_STAFF_ITEM,
  REVIEW_QUEUE_ITEM,
  VENDORS_ACCOUNTANT_ITEM,
  FRAUD_CENTER_STAFF_ITEM,
  REPORTS_ITEM,
  NOTIFICATIONS_ITEM,
  GUIDE_ITEM,
  SETTINGS_ITEM,
];

export const vendorNavigationItems: NavItem[] = [
  OVERVIEW_VENDOR_ITEM,
  EXPENSES_VENDOR_ITEM,
  VENDOR_SUBMIT_ITEM,
  VENDOR_STATEMENTS_ITEM,
  NOTIFICATIONS_ITEM,
  GUIDE_ITEM,
  SETTINGS_ITEM,
];

export function getNavigationItemsForRole(role: AccountRole): NavItem[] {
  if (role === 'admin') return adminNavigationItems;
  if (role === 'accountant') return accountantNavigationItems;
  return vendorNavigationItems;
}

export function canOpenRoute(role: AccountRole, route: AppRoute): boolean {
  if (
    route.view === 'settings' ||
    route.view === 'expenses' ||
    route.view === 'overview' ||
    route.view === 'notifications' ||
    route.view === 'guide'
  ) {
    return true;
  }
  if (role === 'admin') {
    return ['review-queue', 'fraud-center', 'reports', 'vendors', 'audit', 'users'].includes(route.view);
  }
  if (role === 'accountant') {
    return ['review-queue', 'fraud-center', 'reports', 'vendors'].includes(route.view);
  }
  return ['vendor-submit', 'vendor-statements'].includes(route.view);
}

export function getDefaultHashForRole(_role?: AccountRole): string {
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
