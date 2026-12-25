import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import type { ExpenseRecord, VendorRecord } from '@verune/contracts';
import {
  ArrowRight,
  BookOpen,
  Building2,
  FileUp,
  FlaskConical,
  KeyRound,
  Loader2,
  Plus,
  ReceiptText,
  Search,
  X,
} from 'lucide-react';
import { expensesApi } from '../shared/api/expenses';
import { readViewCache, writeViewCache } from '../shared/api/viewCache';
import type { AuthSession } from '../shared/auth/auth';
import { useI18n } from '../shared/i18n';
import { cn } from '../shared/lib/cn';
import { formatVnd } from '../shared/lib/format';
import { getNavigationItemsForRole, getNavItemGroup, getNavItemLabel } from './router';

interface PaletteEntry {
  id: string;
  group: string;
  label: string;
  description?: string;
  meta?: string;
  hash: string;
  keywords: string;
  icon: 'action' | 'nav' | 'expense' | 'vendor' | 'guide' | 'security' | 'sandbox' | 'submit';
}

function EntryIcon({ kind }: { kind: PaletteEntry['icon'] }) {
  switch (kind) {
    case 'action':
      return <Plus className="size-4 text-emerald" aria-hidden="true" />;
    case 'submit':
      return <FileUp className="size-4 text-emerald" aria-hidden="true" />;
    case 'expense':
      return <ReceiptText className="size-4 text-[#4361ee] dark:text-[#8fa8ff]" aria-hidden="true" />;
    case 'vendor':
      return <Building2 className="size-4 text-[#b46d0a] dark:text-[#f2be6b]" aria-hidden="true" />;
    case 'guide':
      return <BookOpen className="size-4 text-emerald" aria-hidden="true" />;
    case 'security':
      return <KeyRound className="size-4 text-muted-foreground" aria-hidden="true" />;
    case 'sandbox':
      return <FlaskConical className="size-4 text-emerald" aria-hidden="true" />;
    default:
      return <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />;
  }
}

export function CommandPalette({
  session,
  onNavigate,
  onPrefetch,
}: {
  session: AuthSession;
  onNavigate: (hash: string) => void;
  onPrefetch?: (hash: string) => void;
}) {
  const { locale, bi } = useI18n();
  const isStaff = session.role === 'admin' || session.role === 'accountant';
  const cacheOwner = `${session.organizationId}:${session.subject}`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [loadingData, setLoadingData] = useState(false);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadRecords = useCallback(async () => {
    const cached = readViewCache<{ expenses: ExpenseRecord[]; vendors: VendorRecord[] }>(
      cacheOwner,
      'expenses-list',
    );
    if (cached) {
      setExpenses(cached.expenses);
      setVendors(cached.vendors);
    } else {
      setLoadingData(true);
    }
    try {
      const [expRes, vendorRes] = await Promise.all([
        expensesApi.listExpenses().catch(() => null),
        isStaff ? expensesApi.listVendors().catch(() => null) : Promise.resolve({ vendors: [] }),
      ]);
      if (expRes || vendorRes) {
        const nextExpenses = expRes?.expenses ?? cached?.expenses ?? [];
        const nextVendors = vendorRes?.vendors ?? cached?.vendors ?? [];
        setExpenses(nextExpenses);
        setVendors(nextVendors);
        writeViewCache(cacheOwner, 'expenses-list', {
          expenses: nextExpenses,
          vendors: nextVendors,
        });
      }
    } finally {
      setLoadingData(false);
    }
  }, [cacheOwner, isStaff]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    void loadRecords();
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open, loadRecords]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteEntry[] = [];
    const grpAction = locale === 'en' ? 'Quick Actions' : 'Tác vụ nhanh';
    const grpPages = locale === 'en' ? 'Pages' : 'Trang chức năng';
    const grpExpenses = locale === 'en' ? 'Expenses' : 'Khoản chi phí';
    const grpVendors = locale === 'en' ? 'Vendors' : 'Nhà cung cấp';

    const actions: PaletteEntry[] = isStaff
      ? [
          {
            id: 'act-new-expense',
            group: grpAction,
            label: locale === 'en' ? 'Create new expense' : 'Tạo khoản chi phí mới',
            description:
              locale === 'en'
                ? 'Open form to assign a new expense to a vendor'
                : 'Mở biểu mẫu tạo khoản chi và giao cho nhà cung cấp',
            hash: 'expenses?new=1',
            keywords: 'tao khoan chi moi create expense hoa don invoice',
            icon: 'action',
          },
          {
            id: 'act-mismatch-queue',
            group: grpAction,
            label: locale === 'en' ? 'View mismatched invoices' : 'Xem khoản chi bị lệch số liệu',
            description:
              locale === 'en'
                ? 'Filter records with Decree 123 discrepancies'
                : 'Lọc danh sách hồ sơ lệch 8 trường NĐ123',
            hash: 'expenses?status=mismatch',
            keywords: 'lech so lieu mismatch loi doi chieu discrepancy',
            icon: 'expense',
          },
        ]
      : [
          {
            id: 'act-vendor-submit',
            group: grpAction,
            label: locale === 'en' ? 'Quick submit XML / PDF invoice' : 'Nộp hóa đơn XML / PDF nhanh',
            description:
              locale === 'en'
                ? 'Upload an invoice and pre-check 8 Decree 123 fields'
                : 'Tải lên hóa đơn mới và kiểm tra tự động 8 trường NĐ123',
            hash: 'vendor-submit',
            keywords: 'nop hoa don tai len upload xml pdf submit invoice',
            icon: 'submit',
          },
        ];

    actions.push(
      {
        id: 'act-guide',
        group: grpAction,
        label: locale === 'en' ? 'Open Decree 123 & Fraud Shield Guide' : 'Mở hướng dẫn chuẩn NĐ123 & Fraud Shield',
        description:
          locale === 'en'
            ? 'Browse 8 mandatory fields, 5 fraud rules & shortcuts'
            : 'Tra cứu 8 trường bắt buộc, 5 luật cảnh báo và phím tắt',
        hash: 'guide',
        keywords: 'huong dan nd123 decree fraud shield phim tat guide shortcuts',
        icon: 'guide',
      },
      {
        id: 'act-security',
        group: grpAction,
        label: locale === 'en' ? 'Profile & Password Security' : 'Hồ sơ & Đổi mật khẩu',
        description:
          locale === 'en'
            ? 'Jump directly to Account & Security settings'
            : 'Đi thẳng đến mục Tài khoản & Bảo mật trong Cài đặt',
        hash: 'settings/account',
        keywords: 'doi mat khau bao mat password security account profile',
        icon: 'security',
      },
      {
        id: 'act-demo',
        group: grpAction,
        label: locale === 'en' ? 'Open OCR Sandbox & Demo Accounts' : 'Mở Sandbox OCR & Tài khoản Demo',
        description:
          locale === 'en'
            ? 'Test sample XML / PDF / PNG invoices live'
            : 'Chạy thử bộ hóa đơn mẫu XML / PDF / PNG trực tiếp',
        hash: 'demo',
        keywords: 'sandbox demo ocr mau thu nghiem sample',
        icon: 'sandbox',
      },
    );

    const matches = (entry: PaletteEntry) => {
      if (!q) return true;
      return (
        entry.label.toLowerCase().includes(q) ||
        (entry.description ?? '').toLowerCase().includes(q) ||
        entry.keywords.toLowerCase().includes(q)
      );
    };

    list.push(...actions.filter(matches));

    const navItems = getNavigationItemsForRole(session.role);
    for (const item of navItems) {
      const itemLabel = getNavItemLabel(item, locale);
      const itemGroup = getNavItemGroup(item, locale);
      const entry: PaletteEntry = {
        id: `nav-${item.key}`,
        group: grpPages,
        label: itemLabel,
        description: itemGroup
          ? locale === 'en'
            ? `${itemGroup} section`
            : `Nhóm ${itemGroup}`
          : locale === 'en'
            ? 'Account & System'
            : 'Tài khoản & hệ thống',
        hash: item.hash,
        keywords: `${item.label} ${item.labelEn} ${item.key} ${item.group ?? ''} ${item.groupEn ?? ''}`,
        icon: 'nav',
      };
      if (matches(entry)) list.push(entry);
    }

    const matchedExpenses = expenses
      .filter(exp => {
        if (!q) return true;
        return (
          exp.code.toLowerCase().includes(q) ||
          exp.title.toLowerCase().includes(q) ||
          (exp.vendorName ?? '').toLowerCase().includes(q) ||
          (exp.vendorTaxCode ?? '').toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 8 : 4);

    for (const exp of matchedExpenses) {
      list.push({
        id: `exp-${exp.id}`,
        group: grpExpenses,
        label: `${exp.code} · ${exp.title}`,
        description: exp.vendorName
          ? `${exp.vendorName}${exp.vendorTaxCode ? ` · ${locale === 'en' ? 'Tax ID' : 'MST'} ${exp.vendorTaxCode}` : ''}`
          : undefined,
        meta: formatVnd(exp.expectedTotalVnd, locale),
        hash: `expenses/${exp.id}`,
        keywords: `${exp.code} ${exp.title} ${exp.vendorName ?? ''}`,
        icon: 'expense',
      });
    }

    if (isStaff) {
      const matchedVendors = vendors
        .filter(vendor => {
          if (!q) return false;
          return (
            vendor.name.toLowerCase().includes(q) ||
            vendor.taxCode.toLowerCase().includes(q) ||
            vendor.code.toLowerCase().includes(q)
          );
        })
        .slice(0, 5);

      for (const vendor of matchedVendors) {
        list.push({
          id: `ven-${vendor.id}`,
          group: grpVendors,
          label: vendor.name,
          description:
            locale === 'en'
              ? `Code ${vendor.code} · Tax ID ${vendor.taxCode}`
              : `Mã ${vendor.code} · MST ${vendor.taxCode}`,
          hash: 'vendors',
          keywords: `${vendor.name} ${vendor.taxCode} ${vendor.code}`,
          icon: 'vendor',
        });
      }
    }

    return list;
  }, [query, isStaff, session.role, expenses, vendors, locale]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const selectEntry = useCallback(
    (entry: PaletteEntry) => {
      setOpen(false);
      onNavigate(entry.hash);
    },
    [onNavigate],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, Array<PaletteEntry & { flatIndex: number }>>();
    entries.forEach((entry, idx) => {
      const bucket = map.get(entry.group) ?? [];
      bucket.push({ ...entry, flatIndex: idx });
      map.set(entry.group, bucket);
    });
    return Array.from(map.entries());
  }, [entries]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          data-testid="command-palette-trigger"
          aria-label={bi(
            'Tìm nhanh mã chi phí, nhà cung cấp hoặc trang (Ctrl+K)',
            'Quick search expenses, vendors or pages (Ctrl+K)',
          )}
          className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-muted/45 px-2.5 text-[13px] text-muted-foreground transition-[background-color,border-color,color] duration-150 hover:border-foreground/25 hover:bg-muted/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:w-64 lg:w-80 xl:w-96"
        >
          <Search className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden min-w-0 flex-1 truncate text-left md:inline">
            {bi('Tìm nhanh mã chi phí, NCC, trang…', 'Quick search expenses, vendors, pages…')}
          </span>
          <kbd className="hidden shrink-0 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-muted-foreground md:inline-block">
            Ctrl K
          </kbd>
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-[12vh] left-1/2 z-[85] flex max-h-[72vh] w-[min(600px,calc(100vw-24px))] -translate-x-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl focus:outline-none"
          onKeyDown={event => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActiveIndex(prev => (entries.length ? (prev + 1) % entries.length : 0));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActiveIndex(prev => (entries.length ? (prev - 1 + entries.length) % entries.length : 0));
            } else if (event.key === 'Enter') {
              const current = entries[activeIndex];
              if (current) {
                event.preventDefault();
                selectEntry(current);
              }
            }
          }}
        >
          <Dialog.Title className="sr-only">
            {bi('Tìm kiếm nhanh và điều hướng Verune', 'Verune quick search and navigation')}
          </Dialog.Title>

          <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder={bi(
                'Gõ mã EXP-..., tên khoản chi, MST nhà cung cấp hoặc tên trang...',
                'Type EXP-... code, expense title, vendor tax ID or page name...',
              )}
              aria-label={bi('Từ khóa tìm kiếm nhanh', 'Quick search query')}
              className="h-7 min-w-0 flex-1 bg-transparent text-[14px] text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            {loadingData && <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden="true" />}
            {query && (
              <button
                type="button"
                aria-label={bi('Xóa từ khóa', 'Clear query')}
                onClick={() => setQuery('')}
                className="grid size-6 shrink-0 cursor-pointer place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
            <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground sm:inline-block">
              ESC
            </kbd>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {grouped.length === 0 ? (
              <div className="px-4 py-10 text-center text-[13.5px] text-muted-foreground">
                {bi('Không tìm thấy kết quả phù hợp với', 'No matching results for')}{' '}
                <span className="font-medium text-foreground">“{query}”</span>.
              </div>
            ) : (
              <div className="space-y-2.5">
                {grouped.map(([groupName, groupItems]) => (
                  <div key={groupName}>
                    <p className="m-0 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                      {groupName}
                    </p>
                    <ul className="m-0 list-none space-y-0.5 p-0">
                      {groupItems.map(entry => {
                        const isActive = entry.flatIndex === activeIndex;
                        return (
                          <li key={entry.id}>
                            <button
                              type="button"
                              onClick={() => selectEntry(entry)}
                              onMouseEnter={() => {
                                setActiveIndex(entry.flatIndex);
                                onPrefetch?.(entry.hash);
                              }}
                              className={cn(
                                'flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors',
                                isActive ? 'bg-muted text-foreground' : 'text-foreground hover:bg-muted/65',
                              )}
                            >
                              <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border/70 bg-background">
                                <EntryIcon kind={entry.icon} />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[13.5px] font-medium text-foreground">
                                  {entry.label}
                                </span>
                                {entry.description && (
                                  <span className="block truncate text-[12px] text-muted-foreground">
                                    {entry.description}
                                  </span>
                                )}
                              </span>
                              {entry.meta && (
                                <span className="shrink-0 font-mono text-[12px] font-medium text-muted-foreground tabular-nums">
                                  {entry.meta}
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/35 px-4 py-2 text-[11.5px] text-muted-foreground">
            <div className="flex items-center gap-3">
              <span>
                <kbd className="rounded border border-border bg-background px-1 font-mono text-[10.5px]">↑</kbd>{' '}
                <kbd className="rounded border border-border bg-background px-1 font-mono text-[10.5px]">↓</kbd>{' '}
                {bi('Di chuyển', 'Navigate')}
              </span>
              <span>
                <kbd className="rounded border border-border bg-background px-1 font-mono text-[10.5px]">Enter</kbd>{' '}
                {bi('Mở mục', 'Open')}
              </span>
            </div>
            <span>Verune Quick Jump</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
