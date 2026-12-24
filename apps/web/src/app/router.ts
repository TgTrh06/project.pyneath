import { useCallback, useEffect, useState } from 'react';
import type { AccountRole } from '@verune/contracts';
import {
  BookOpen, ChartNoAxesCombined, ClipboardCheck, Database, FileStack, FileUp,
  History, Inbox, MessagesSquare, ReceiptText, Settings, Users, type LucideIcon,
} from 'lucide-react';
import type { FeatureFlags } from '@verune/contracts';
import type { AppRoute, View } from '../shared/types/domain';
import { resolveHashRoute } from './routePaths';

export interface NavItem {
  key: string;
  hash: string;
  view: View;
  section?: string;
  label: string;
  icon: LucideIcon;
  workspace?: 'approval' | 'management';
  group?: string;
}

const settings: NavItem = { key: 'settings', hash: 'settings', view: 'settings', label: 'Cài đặt cá nhân', icon: Settings };

export const vendorNavigationItems: NavItem[] = [
  { key: 'vendor-expenses', hash: 'vendor/expenses', view: 'vendor', section: 'expenses', label: 'Chi phí được giao', icon: ReceiptText, group: 'Lõi OJT' },
  { key: 'vendor-bundles', hash: 'vendor/bundles', view: 'vendor', section: 'bundles', label: 'Hồ sơ đã nộp', icon: FileStack, group: 'Đối chiếu 3 chiều (Nâng cao)' },
  { key: 'vendor-upload', hash: 'vendor/upload', view: 'vendor', section: 'upload', label: 'Nộp chứng từ', icon: FileUp, group: 'Đối chiếu 3 chiều (Nâng cao)' },
  { key: 'vendor-clarifications', hash: 'vendor/clarifications', view: 'vendor', section: 'clarifications', label: 'Yêu cầu giải trình', icon: MessagesSquare, group: 'Trao đổi' },
  settings,
];

export const accountantNavigationItems: NavItem[] = [
  { key: 'expenses', hash: 'expenses', view: 'expenses', label: 'Chi phí Vendor (OJT)', icon: ReceiptText, group: 'Lõi OJT' },
  { key: 'accountant-queue', hash: 'accountant/queue', view: 'accountant', section: 'queue', label: 'Hàng đợi đối chiếu', icon: Inbox, group: 'Đối chiếu 3 chiều (Nâng cao)' },
  { key: 'accountant-upload', hash: 'accountant/upload', view: 'accountant', section: 'upload', label: 'Tạo giao dịch', icon: FileUp, group: 'Đối chiếu 3 chiều (Nâng cao)' },
  { key: 'accountant-clarifications', hash: 'accountant/clarifications', view: 'accountant', section: 'clarifications', label: 'Yêu cầu làm rõ', icon: MessagesSquare, group: 'Đối chiếu 3 chiều (Nâng cao)' },
  { key: 'accountant-references', hash: 'accountant/references', view: 'accountant', section: 'references', label: 'Đơn hàng & Phiếu nhập', icon: BookOpen, group: 'Đối chiếu 3 chiều (Nâng cao)' },
  settings,
];

export const adminNavigationItems: NavItem[] = [
  { key: 'expenses', hash: 'expenses', view: 'expenses', label: 'Chi phí Vendor (OJT)', icon: ReceiptText, group: 'Lõi OJT', workspace: 'approval' },
  { key: 'admin-approvals', hash: 'admin/approvals', view: 'admin', section: 'approvals', label: 'Hồ sơ giao dịch', icon: ClipboardCheck, group: 'Đối chiếu 3 chiều (Nâng cao)', workspace: 'approval' },
  { key: 'admin-clarifications', hash: 'admin/clarifications', view: 'admin', section: 'clarifications', label: 'Yêu cầu làm rõ', icon: MessagesSquare, group: 'Đối chiếu 3 chiều (Nâng cao)', workspace: 'approval' },
  { key: 'admin-upload', hash: 'admin/upload', view: 'admin', section: 'upload', label: 'Tạo giao dịch', icon: FileUp, group: 'Đối chiếu 3 chiều (Nâng cao)', workspace: 'approval' },
  { key: 'admin-references', hash: 'admin/references', view: 'admin', section: 'references', label: 'Đơn hàng & Phiếu nhập', icon: BookOpen, group: 'Đối chiếu 3 chiều (Nâng cao)', workspace: 'approval' },
  { key: 'admin-metrics', hash: 'admin/metrics', view: 'admin', section: 'metrics', label: 'Tổng quan & Chỉ số', icon: ChartNoAxesCombined, group: 'Vận hành', workspace: 'management' },
  { key: 'admin-audit', hash: 'admin/audit', view: 'admin', section: 'audit', label: 'Nhật ký kiểm toán', icon: History, group: 'Vận hành', workspace: 'management' },
  { key: 'admin-master-data', hash: 'admin/master-data', view: 'admin', section: 'master-data', label: 'Dữ liệu chuẩn', icon: Database, group: 'Tổ chức', workspace: 'management' },
  { key: 'admin-users', hash: 'admin/users', view: 'admin', section: 'users', label: 'Thành viên & Phân quyền', icon: Users, group: 'Tổ chức', workspace: 'management' },
  settings,
];

export function getNavigationItemsForRole(role: AccountRole, route: AppRoute, flags?: FeatureFlags): NavItem[] {
  let raw: NavItem[];
  if (role === 'admin') {
    if (route.view === 'accountant') raw = accountantNavigationItems;
    else {
      const space = adminNavigationItems.find(item => isNavItemActive(item, route))?.workspace ?? 'approval';
      raw = adminNavigationItems.filter(item => !item.workspace || item.workspace === space);
    }
  } else {
    raw = role === 'accountant' ? accountantNavigationItems : vendorNavigationItems;
  }
  if (!flags) return raw;
  return raw.filter(item => {
    if (!flags.threeWayAdvanced && item.group === 'Đối chiếu 3 chiều (Nâng cao)') return false;
    if (!flags.auditHashChain && item.key === 'admin-audit') return false;
    return true;
  });
}

export function canOpenRoute(role: AccountRole, route: AppRoute) {
  if (route.view === 'settings') return true;
  if (route.view === 'expenses') return role === 'admin' || role === 'accountant';
  return role === route.view || (role === 'admin' && route.view === 'accountant');
}

export function getDefaultHashForRole(role?: AccountRole): string {
  if (role === 'vendor') return 'vendor/expenses';
  return 'expenses';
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
    let accepted = location.hash;
    const handleHashChange = () => {
      if(document.querySelector('form[data-dirty="true"]') && !window.confirm('Có thay đổi chưa lưu. Bỏ thay đổi và rời hồ sơ?')) {
        history.replaceState(history.state,'',accepted);return;
      }
      accepted = location.hash;
      document.querySelectorAll<HTMLElement>('form[data-dirty]').forEach(form=>{form.dataset.dirty='false';});
      setRoute(readRoute());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = useCallback((next: View | string, replace = false) => {
    const clean = next.replace(/^#/, '');
    const hash = clean === 'landing' ? 'home' : clean;
    if (replace) history.replaceState(history.state, '', '#' + hash);
    if (replace || location.hash === `#${hash}`) {
      setRoute(readRoute());
      return;
    }
    location.hash = hash;
  }, []);

  return { route, navigate };
}
