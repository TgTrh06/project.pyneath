import { useSyncExternalStore } from 'react';

export type ToastTone = 'success' | 'info' | 'error';

export interface ToastItem {
  id: string;
  text: string;
  tone: ToastTone;
  durationMs: number;
  createdAt: number;
}

export const MAX_VISIBLE_TOASTS = 3;

export function inferToastTone(text: string): ToastTone {
  const normalized = text.trim();
  if (/chưa thể|không thể|thất bại|lỗi|không xóa|không lưu/i.test(normalized)) {
    return 'error';
  }
  if (/hoàn tác|lưu trữ|đã mở phiên|đã sẵn sàng/i.test(normalized)) {
    return 'info';
  }
  return 'success';
}

export function durationForTone(tone: ToastTone): number {
  return tone === 'error' ? 8000 : 5000;
}

let sequence = 0;
let toasts: ToastItem[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function pushToast(text: string, toneOverride?: ToastTone): string | null {
  const message = text.trim();
  if (!message) return null;

  const tone = toneOverride ?? inferToastTone(message);
  const durationMs = durationForTone(tone);
  const id = `toast-${Date.now()}-${++sequence}`;
  const item: ToastItem = {
    id,
    text: message,
    tone,
    durationMs,
    createdAt: Date.now(),
  };

  // Deduplicate identical active message so rapid clicks restart its countdown cleanly
  const deduped = toasts.filter(existing => existing.text !== message);
  toasts = [...deduped, item].slice(-MAX_VISIBLE_TOASTS);
  emit();
  return id;
}

export function dismissToast(id: string): void {
  const next = toasts.filter(item => item.id !== id);
  if (next.length === toasts.length) return;
  toasts = next;
  emit();
}

export function clearToasts(): void {
  if (toasts.length === 0) return;
  toasts = [];
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ToastItem[] {
  return toasts;
}

export function useToasts(): ToastItem[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
