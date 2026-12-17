import { useEffect, useMemo, useRef, useState } from 'react';
import { m } from 'motion/react';
import { StaticIcon, type StaticIconName } from '../shared/components/icons/StaticIcons';
import { Badge, Button, Input } from '../shared/components/ui';
import { computeActiveRemainingSeconds, useActiveFocusSession } from '../shared/focus/activeSessionStore';
import { cn } from '../shared/lib/cn';
import { PALETTES, resolveTheme, setPalette, setTheme, usePalette, useTheme } from '../shared/theme/theme';
import type { View } from '../shared/types/domain';
import { primaryNavigationItems } from './router';

interface PaletteCommand {
  id: string;
  group: 'Điều hướng' | 'Thao tác nhanh' | 'Giao diện & Bảng màu';
  label: string;
  keywords: string;
  shortcut?: string;
  icon: StaticIconName;
  active?: boolean;
  swatch?: string;
  run: () => void;
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function viewIcon(view: View): StaticIconName {
  if (
    view === 'return' ||
    view === 'projects' ||
    view === 'planner' ||
    view === 'habits' ||
    view === 'assistant' ||
    view === 'dashboard' ||
    view === 'settings'
  ) {
    return view;
  }
  return 'menu';
}

export function CommandPalette({
  open,
  currentView,
  sidebarCollapsed,
  onClose,
  onNavigate,
  onToggleSidebar,
  onOpenShortcuts,
  onOpenCopilot,
  onQuickFocus,
  onNotice,
}: {
  open: boolean;
  currentView: View;
  sidebarCollapsed: boolean;
  onClose: () => void;
  onNavigate: (view: View | string) => void;
  onToggleSidebar: () => void;
  onOpenShortcuts: () => void;
  onOpenCopilot?: () => void;
  onQuickFocus: () => void;
  onNotice?: (message: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const activeSession = useActiveFocusSession();
  const theme = useTheme();
  const palette = usePalette();
  const systemDark =
    typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const resolvedTheme = resolveTheme(theme, systemDark);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    setQuery('');
    setSelectedIndex(0);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      cancelAnimationFrame(frame);
      previous?.focus?.();
    };
  }, [open]);

  const commands = useMemo<PaletteCommand[]>(() => {
    const items: PaletteCommand[] = [];
    const hasLiveSession = activeSession && computeActiveRemainingSeconds(activeSession, Date.now()) > 0;

    if (hasLiveSession && activeSession) {
      items.push({
        id: 'resume-session',
        group: 'Điều hướng',
        label: `Quay lại phiên tập trung: ${activeSession.intention}`,
        keywords: 'quay lai phien tap trung focus timer pomodoro active',
        shortcut: 'F',
        icon: 'focus',
        run: () => {
          onNavigate(`session/${activeSession.id}`);
          onClose();
        },
      });
    }

    primaryNavigationItems.forEach((item, index) => {
      items.push({
        id: `nav-${item.view}`,
        group: 'Điều hướng',
        label: item.label,
        keywords: `${item.label} ${item.view}`,
        shortcut: `G ${index + 1}`,
        icon: viewIcon(item.view),
        active: currentView === item.view,
        run: () => {
          onNavigate(item.view);
          onClose();
        },
      });
    });

    items.push({
      id: 'nav-settings',
      group: 'Điều hướng',
      label: 'Cài đặt không gian & tài khoản',
      keywords: 'cai dat settings tai khoan preferences theme',
      icon: 'settings',
      active: currentView === 'settings',
      run: () => {
        onNavigate('settings');
        onClose();
      },
    });

    items.push(
      {
        id: 'action-quick-focus',
        group: 'Thao tác nhanh',
        label: 'Bắt đầu tập trung ngay',
        keywords: 'bat dau tap trung focus pomodoro ngay hom nay',
        shortcut: 'F',
        icon: 'play',
        run: () => {
          onClose();
          onQuickFocus();
        },
      },
      {
        id: 'action-open-copilot',
        group: 'Thao tác nhanh',
        label: 'Hỏi nhanh Marten (khung trượt)',
        keywords: 'hoi marten chat tro ly copilot nhanh',
        shortcut: 'M',
        icon: 'assistant',
        run: () => {
          onClose();
          if (currentView !== 'assistant' && onOpenCopilot) {
            onOpenCopilot();
          } else {
            onNavigate('assistant');
          }
        },
      },
      {
        id: 'action-toggle-sidebar',
        group: 'Thao tác nhanh',
        label: sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên',
        keywords: 'thu gon mo rong thanh ben sidebar icon rail',
        shortcut: '[',
        icon: sidebarCollapsed ? 'panelLeftOpen' : 'panelLeftClose',
        run: () => {
          onToggleSidebar();
          onClose();
        },
      },
      {
        id: 'action-shortcuts',
        group: 'Thao tác nhanh',
        label: 'Xem bảng phím tắt',
        keywords: 'phim tat keyboard shortcuts help huong dan',
        shortcut: '?',
        icon: 'keyboard',
        run: () => {
          onClose();
          onOpenShortcuts();
        },
      },
      {
        id: 'theme-toggle',
        group: 'Giao diện & Bảng màu',
        label: resolvedTheme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối',
        keywords: 'giao dien sang toi dark light theme mode',
        icon: resolvedTheme === 'dark' ? 'sun' : 'moon',
        run: () => {
          const next = resolvedTheme === 'dark' ? 'light' : 'dark';
          setTheme(next);
          onNotice?.(`Đã chuyển sang giao diện ${next === 'dark' ? 'Tối' : 'Sáng'}.`);
          onClose();
        },
      },
    );

    PALETTES.forEach(opt => {
      items.push({
        id: `palette-${opt.id}`,
        group: 'Giao diện & Bảng màu',
        label: `Bảng màu: ${opt.name} (${opt.tagline})`,
        keywords: `bang mau palette ${opt.name} ${opt.tagline} ${opt.id}`,
        icon: 'palette',
        active: palette === opt.id,
        swatch: resolvedTheme === 'dark' ? opt.accentDark : opt.accentLight,
        run: () => {
          setPalette(opt.id);
          onNotice?.(`Đã áp dụng bảng màu ${opt.name}.`);
          onClose();
        },
      });
    });

    return items;
  }, [activeSession, currentView, onClose, onNavigate, onNotice, onOpenCopilot, onOpenShortcuts, onQuickFocus, onToggleSidebar, palette, resolvedTheme, sidebarCollapsed]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return commands;
    return commands.filter(
      cmd => normalizeSearch(cmd.label).includes(q) || normalizeSearch(cmd.keywords).includes(q),
    );
  }, [commands, query]);

  useEffect(() => {
    setSelectedIndex(i => (filtered.length === 0 ? 0 : Math.min(i, filtered.length - 1)));
  }, [filtered.length]);

  const grouped = useMemo(() => {
    const map = new Map<PaletteCommand['group'], Array<{ cmd: PaletteCommand; index: number }>>();
    filtered.forEach((cmd, index) => {
      const list = map.get(cmd.group) ?? [];
      list.push({ cmd, index });
      map.set(cmd.group, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  if (!open) return null;

  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label="Bảng lệnh nhanh"
      className="fixed inset-0 z-[95] grid place-items-start justify-items-center bg-black/55 px-4 pb-6 pt-[min(11vh,110px)] backdrop-blur-xs"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={e => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSelectedIndex(i => (filtered.length ? (i + 1) % filtered.length : 0));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSelectedIndex(i => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
        } else if (e.key === 'Enter' && filtered[selectedIndex]) {
          e.preventDefault();
          filtered[selectedIndex].run();
        }
      }}
    >
      <m.div
        className="flex max-h-[min(74vh,560px)] w-[min(580px,100%)] flex-col overflow-hidden rounded-[2px] border border-border bg-popover text-popover-foreground shadow-2xl"
        initial={{ opacity: 0, y: -10, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
          <Input
            ref={inputRef}
            type="search"
            startIcon={<StaticIcon name="search" size={16} />}
            className="border-0 bg-transparent shadow-none focus-visible:ring-0"
            placeholder="Tìm tab, thao tác nhanh, bảng màu..."
            aria-label="Tìm lệnh nhanh"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
          />
          <Button variant="outline" size="icon" onClick={onClose} aria-label="Đóng bảng lệnh" className="h-8 w-8 shrink-0">
            <StaticIcon name="x" size={15} />
          </Button>
        </div>

        <div className="grid gap-2.5 overflow-y-auto p-2.5" role="listbox" aria-label="Danh sách lệnh">
          {filtered.length === 0 ? (
            <p className="m-0 py-7 text-center text-sm text-muted-foreground">
              Không tìm thấy lệnh phù hợp với &ldquo;{query}&rdquo;.
            </p>
          ) : (
            grouped.map(([group, entries]) => (
              <div key={group} className="grid gap-0.5">
                <p className="mx-2.5 my-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {group}
                </p>
                {entries.map(({ cmd, index }) => {
                  const selected = index === selectedIndex;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={cn(
                        'flex min-h-10 w-full items-center justify-between gap-3 rounded-[2px] border px-3 py-2 text-left text-sm font-medium transition-colors cursor-pointer',
                        selected
                          ? 'border-border bg-secondary text-foreground'
                          : 'border-transparent bg-transparent text-foreground hover:bg-secondary/60',
                      )}
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => cmd.run()}
                    >
                      <span className="inline-flex min-w-0 items-center gap-2.5">
                        {cmd.swatch ? (
                          <span
                            className="h-4 w-4 shrink-0 rounded-[2px] border-2 border-background ring-1 ring-input"
                            style={{ backgroundColor: cmd.swatch }}
                            aria-hidden="true"
                          />
                        ) : (
                          <StaticIcon name={cmd.icon} size={17} />
                        )}
                        <span className="truncate">{cmd.label}</span>
                        {cmd.active && <Badge variant="default">Đang dùng</Badge>}
                      </span>
                      {cmd.shortcut && (
                        <kbd className="shrink-0 whitespace-nowrap rounded-[2px] border border-border bg-card px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                          {cmd.shortcut}
                        </kbd>
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <footer className="flex flex-wrap gap-3.5 border-t border-border bg-card px-4 py-2.5 text-xs text-muted-foreground">
          <span>
            <kbd className="rounded-[2px] border border-border bg-background px-1.5 py-0.5 font-semibold text-foreground">↑</kbd>{' '}
            <kbd className="rounded-[2px] border border-border bg-background px-1.5 py-0.5 font-semibold text-foreground">↓</kbd> Di chuyển
          </span>
          <span>
            <kbd className="rounded-[2px] border border-border bg-background px-1.5 py-0.5 font-semibold text-foreground">Enter</kbd> Chọn
          </span>
          <span>
            <kbd className="rounded-[2px] border border-border bg-background px-1.5 py-0.5 font-semibold text-foreground">Esc</kbd> Đóng
          </span>
        </footer>
      </m.div>
    </section>
  );
}
