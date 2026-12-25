import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { ToastViewport } from './ToastViewport';
import {
  clearToasts,
  dismissToast,
  durationForTone,
  IMPORTANT_TOAST_DURATION_MS,
  inferToastTone,
  MAX_IMPORTANT_TOASTS,
  MAX_VISIBLE_TOASTS,
  pushImportantToast,
  pushToast,
  useToasts,
} from './toastStore';

describe('Toast notification store & perimeter countdown ToastViewport', () => {
  afterEach(() => {
    clearToasts();
  });

  it('infers tones accurately and sets 3.2s for success/info, 7s for error, and 30s for important', () => {
    expect(inferToastTone('Đã tạo dự án mới.')).toBe('success');
    expect(inferToastTone('Đã hoàn tác về lịch trước đó.')).toBe('info');
    expect(inferToastTone('Không thể lưu thay đổi.')).toBe('error');
    expect(inferToastTone('Failed to save invoice fields.')).toBe('error');
    expect(inferToastTone('Cannot connect to server.')).toBe('error');
    expect(inferToastTone('Session expired, please sign in again.')).toBe('error');
    expect(inferToastTone('Saved invoice changes.')).toBe('success');

    expect(durationForTone('success')).toBe(3200);
    expect(durationForTone('info')).toBe(3200);
    expect(durationForTone('error')).toBe(7000);
    expect(durationForTone('important')).toBe(IMPORTANT_TOAST_DURATION_MS);
    expect(IMPORTANT_TOAST_DURATION_MS).toBe(30_000);
  });

  it('caps regular queue to MAX_VISIBLE_TOASTS and keeps important toasts isolated from regular evictions', () => {
    const id1 = pushToast('Thông báo 1');
    pushToast('Thông báo 2');
    pushToast('Thông báo 3');
    pushToast('Thông báo 4');

    let capturedLength = 0;
    function Probe() {
      capturedLength = useToasts().length;
      return null;
    }
    renderToStaticMarkup(<Probe />);
    expect(capturedLength).toBe(MAX_VISIBLE_TOASTS);

    const impId = pushImportantToast({
      id: 'notif-imp-1',
      title: 'Nhà cung cấp vừa nộp hóa đơn v2',
      body: 'Hồ sơ EXP-001 đã có hóa đơn mới cần kiểm tra.',
      badgeLabel: 'Quan trọng',
      actionLabel: 'Xem ngay',
      onAction: () => undefined,
    });
    expect(impId).toBe('notif-imp-1');

    // Pushing additional regular toasts must never evict the important toast
    pushToast('Thông báo thường A');
    pushToast('Thông báo thường B');
    pushToast('Thông báo thường C');

    let snapshot: ReturnType<typeof useToasts> = [];
    function SnapshotProbe() {
      snapshot = useToasts();
      return null;
    }
    renderToStaticMarkup(<SnapshotProbe />);
    expect(snapshot.some(item => item.id === 'notif-imp-1' && item.important)).toBe(true);
    expect(snapshot.filter(item => !item.important).length).toBe(MAX_VISIBLE_TOASTS);

    // Cap important bucket at MAX_IMPORTANT_TOASTS
    for (let i = 2; i <= MAX_IMPORTANT_TOASTS + 2; i += 1) {
      pushImportantToast({
        id: `notif-imp-${i}`,
        title: `Cảnh báo #${i}`,
        body: `Nội dung quan trọng #${i}`,
      });
    }
    renderToStaticMarkup(<SnapshotProbe />);
    expect(snapshot.filter(item => item.important).length).toBe(MAX_IMPORTANT_TOASTS);

    if (id1) dismissToast(id1);
    clearToasts();
    renderToStaticMarkup(<Probe />);
    expect(capturedLength).toBe(0);
  });

  it('renders accessible perimeter SVG countdown ring, important badge, and action CTA', () => {
    pushToast('Đã lưu hồ sơ.', 'success');
    pushToast('Không thể kết nối.', 'error');
    pushImportantToast({
      id: 'imp-render-1',
      title: 'Hóa đơn mới từ nhà cung cấp',
      body: 'EXP-2026-009 vừa nhận bản v1.',
      badgeLabel: 'Quan trọng · Fraud Shield',
      actionLabel: 'Xem ngay',
      onAction: () => undefined,
    });

    const html = renderToStaticMarkup(<ToastViewport />);
    expect(html).toContain('Đã lưu hồ sơ.');
    expect(html).toContain('Không thể kết nối.');
    expect(html).toContain('Hóa đơn mới từ nhà cung cấp');
    expect(html).toContain('data-testid="important-toast-badge"');
    expect(html).toContain('Quan trọng · Fraud Shield');
    expect(html).toContain('data-testid="important-toast-action"');
    expect(html).toContain('Xem ngay');
    expect(html).toContain('role="status"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-label="Đóng thông báo"');
    expect(html).toContain('pathLength="100"');
    expect(html).toContain('animation-duration:3200ms');
    expect(html).toContain('animation-duration:7000ms');
    expect(html).toContain('animation-duration:30000ms');
  });
});
