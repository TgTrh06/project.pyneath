import { useEffect, useMemo, useRef, useState } from 'react';
import { m } from 'motion/react';
import { StaticIcon, type StaticIconName } from '../shared/components/icons/StaticIcons';
import { computeActiveRemainingSeconds, useActiveFocusSession } from '../shared/focus/activeSessionStore';
import { PALETTES, resolveTheme, setPalette, setTheme, usePalette, useTheme } from '../shared/theme/theme';
import type { View } from '../shared/types/domain';
import { primaryNavigationItems } from './router';
import './power-shell.css';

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
  }, [activeSession, currentView, onClose, onNavigate, onNotice, onOpenShortcuts, onQuickFocus, onToggleSidebar, palette, resolvedTheme, sidebarCollapsed]);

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
      className="cmd-backdrop"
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
        className="cmd-dialog"
        initial={{ opacity: 0, y: -10, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="cmd-search-row">
          <StaticIcon name="search" size={18} />
          <input
            ref={inputRef}
            type="search"
            className="cmd-search-input"
            placeholder="Tìm tab, thao tác nhanh, bảng màu..."
            aria-label="Tìm lệnh nhanh"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
          />
          <button type="button" className="cmd-close-btn" onClick={onClose} aria-label="Đóng bảng lệnh">
            <StaticIcon name="x" size={16} />
          </button>
        </div>

        <div className="cmd-results" role="listbox" aria-label="Danh sách lệnh">
          {filtered.length === 0 ? (
            <p className="cmd-empty">Không tìm thấy lệnh phù hợp với &ldquo;{query}&rdquo;.</p>
          ) : (
            grouped.map(([group, entries]) => (
              <div key={group} className="cmd-group">
                <p className="cmd-group-label">{group}</p>
                {entries.map(({ cmd, index }) => {
                  const selected = index === selectedIndex;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={selected ? 'cmd-item is-selected' : 'cmd-item'}
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => cmd.run()}
                    >
                      <span className="cmd-item-left">
                        {cmd.swatch ? (
                          <span
                            className="cmd-swatch"
                            style={{ backgroundColor: cmd.swatch }}
                            aria-hidden="true"
                          />
                        ) : (
                          <StaticIcon name={cmd.icon} size={17} />
                        )}
                        <span className="cmd-item-label">{cmd.label}</span>
                        {cmd.active && <span className="cmd-active-badge">Đang dùng</span>}
                      </span>
                      {cmd.shortcut && <kbd className="cmd-kbd">{cmd.shortcut}</kbd>}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <footer className="cmd-footer">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> Di chuyển
          </span>
          <span>
            <kbd>Enter</kbd> Chọn
          </span>
          <span>
            <kbd>Esc</kbd> Đóng
          </span>
        </footer>
      </m.div>
    </section>
  );
}
