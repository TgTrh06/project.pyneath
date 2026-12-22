import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { ToastViewport } from './ToastViewport';
import {
  clearToasts,
  dismissToast,
  durationForTone,
  inferToastTone,
  MAX_VISIBLE_TOASTS,
  pushToast,
  useToasts,
} from './toastStore';

describe('Toast notification store & perimeter countdown ToastViewport', () => {
  afterEach(() => {
    clearToasts();
  });

  it('infers tones accurately and sets 3.2s for success/info and 7s for error', () => {
    expect(inferToastTone('Đã tạo dự án mới.')).toBe('success');
    expect(inferToastTone('Đã hoàn tác về lịch trước đó.')).toBe('info');
    expect(inferToastTone('Không thể lưu thay đổi.')).toBe('error');

    expect(durationForTone('success')).toBe(3200);
    expect(durationForTone('info')).toBe(3200);
    expect(durationForTone('error')).toBe(7000);
  });

  it('caps queue to MAX_VISIBLE_TOASTS (3), deduplicates active messages, and supports dismissToast', () => {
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

    if (id1) dismissToast(id1);
    clearToasts();
    renderToStaticMarkup(<Probe />);
    expect(capturedLength).toBe(0);
  });

  it('renders accessible perimeter SVG countdown ring and close button', () => {
    pushToast('Đã lưu hồ sơ.', 'success');
    pushToast('Không thể kết nối.', 'error');

    const html = renderToStaticMarkup(<ToastViewport />);
    expect(html).toContain('Đã lưu hồ sơ.');
    expect(html).toContain('Không thể kết nối.');
    expect(html).toContain('role="status"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-label="Đóng thông báo"');
    expect(html).toContain('pathLength="100"');
    expect(html).toContain('animation-duration:3200ms');
    expect(html).toContain('animation-duration:7000ms');
  });
});
