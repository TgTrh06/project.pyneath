import { useSyncExternalStore } from 'react';

export type ToastTone = 'success' | 'info' | 'error' | 'important';

export interface ToastItem {
  id: string;
  title?: string;
  text: string;
  tone: ToastTone;
  important?: boolean;
  badgeLabel?: string;
  actionLabel?: string;
  onAction?: () => void;
  durationMs: number;
  createdAt: number;
}

export interface ImportantToastInput {
  id?: string;
  title: string;
  body: string;
  badgeLabel?: string;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

export const MAX_VISIBLE_TOASTS = 2;
export const MAX_IMPORTANT_TOASTS = 3;
export const IMPORTANT_TOAST_DURATION_MS = 30_000;

export function inferToastTone(text: string): ToastTone {
  const normalized = text.trim();
  if (
    /chưa thể|không thể|thất bại|lỗi|không xóa|không lưu|sai lệch|quá nhanh|hết hạn|cannot|unable|failed|error|invalid|forbidden|unauthorized|expired|conflict|too many|not found|timed out|tamper/i.test(
      normalized,
    )
  ) {
    return 'error';
  }
  if (/hoàn tác|lưu trữ|đã mở phiên|đã sẵn sàng|restored|archived|ready/i.test(normalized)) {
    return 'info';
  }
  return 'success';
}

export function durationForTone(tone: ToastTone): number {
  if (tone === 'important') return IMPORTANT_TOAST_DURATION_MS;
  return tone === 'error' ? 7000 : 3200;
}

let sequence = 0;
let toasts: ToastItem[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function mergeToastBuckets(items: ToastItem[]): ToastItem[] {
  const important = items.filter(t => t.important).slice(-MAX_IMPORTANT_TOASTS);
  const regular = items.filter(t => !t.important).slice(-MAX_VISIBLE_TOASTS);
  return [...regular, ...important];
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
    important: tone === 'important',
    durationMs,
    createdAt: Date.now(),
  };

  // Deduplicate identical active message so rapid clicks restart its countdown cleanly
  const deduped = toasts.filter(existing => existing.important || existing.text !== message);
  toasts = mergeToastBuckets([...deduped, item]);
  emit();
  return id;
}

export function pushImportantToast(input: ImportantToastInput): string | null {
  const title = input.title.trim();
  const text = input.body.trim();
  if (!title && !text) return null;

  const id = input.id?.trim() || `important-toast-${Date.now()}-${++sequence}`;
  const item: ToastItem = {
    id,
    title: title || undefined,
    text: text || title,
    tone: 'important',
    important: true,
    badgeLabel: input.badgeLabel ?? 'Quan trọng',
    actionLabel: input.actionLabel,
    onAction: input.onAction,
    durationMs: input.durationMs ?? IMPORTANT_TOAST_DURATION_MS,
    createdAt: Date.now(),
  };

  const deduped = toasts.filter(
    existing => existing.id !== id && !(existing.important && existing.title === item.title && existing.text === item.text),
  );
  toasts = mergeToastBuckets([...deduped, item]);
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
