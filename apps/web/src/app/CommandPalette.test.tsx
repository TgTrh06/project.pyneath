import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { clearActiveFocusSession, setActiveFocusSession } from '../shared/focus/activeSessionStore';
import { ActiveFocusPill } from './ActiveFocusPill';
import { CommandPalette } from './CommandPalette';
import { ShortcutsDialog } from './ShortcutsDialog';

describe('Power-User Shell rendering', () => {
  afterEach(() => {
    clearActiveFocusSession();
  });

  it('renders nothing when CommandPalette is closed and renders dialog groups + 5 palettes when open', () => {
    const closedHtml = renderToStaticMarkup(
      <CommandPalette
        open={false}
        currentView="return"
        sidebarCollapsed={false}
        onClose={() => {}}
        onNavigate={() => {}}
        onToggleSidebar={() => {}}
        onOpenShortcuts={() => {}}
        onQuickFocus={() => {}}
      />,
    );
    expect(closedHtml).toBe('');

    const openHtml = renderToStaticMarkup(
      <CommandPalette
        open={true}
        currentView="return"
        sidebarCollapsed={false}
        onClose={() => {}}
        onNavigate={() => {}}
        onToggleSidebar={() => {}}
        onOpenShortcuts={() => {}}
        onQuickFocus={() => {}}
      />,
    );
    expect(openHtml).toContain('role="dialog"');
    expect(openHtml).toContain('aria-label="Bảng lệnh nhanh"');
    expect(openHtml).toContain('Hôm nay');
    expect(openHtml).toContain('Sổ dự án');
    expect(openHtml).toContain('Pine Canopy');
    expect(openHtml).toContain('Coastal Mist');
    expect(openHtml).toContain('Bắt đầu tập trung ngay');
  });

  it('renders ActiveFocusPill landmark when a live session exists and hides when cleared', () => {
    expect(renderToStaticMarkup(<ActiveFocusPill onOpenSession={() => {}} />)).toBe('');

    const baseNow = Date.now();
    const nowIso = new Date(baseNow).toISOString();
    setActiveFocusSession({
      id: 'sess-pill',
      intention: 'Viết báo cáo kiến trúc',
      startedAt: nowIso,
      endsAt: new Date(baseNow + 15 * 60_000).toISOString(),
      serverNow: nowIso,
      status: 'active',
    });

    const html = renderToStaticMarkup(<ActiveFocusPill onOpenSession={() => {}} />);
    expect(html).toContain('aria-label="Phiên tập trung đang chạy"');
    expect(html).toContain('Viết báo cáo kiến trúc');
    expect(html).toMatch(/14:59|15:00/);
  });

  it('renders ShortcutsDialog keyboard reference cleanly when open', () => {
    expect(renderToStaticMarkup(<ShortcutsDialog open={false} onClose={() => {}} />)).toBe('');
    const openHtml = renderToStaticMarkup(<ShortcutsDialog open={true} onClose={() => {}} />);
    expect(openHtml).toContain('aria-label="Phím tắt bàn phím"');
    expect(openHtml).toContain('Ctrl / Cmd + K');
    expect(openHtml).toContain('G → 1 .. 6');
  });
});
