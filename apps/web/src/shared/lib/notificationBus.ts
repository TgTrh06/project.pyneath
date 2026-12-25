import type { NotificationRecord } from '@verune/contracts';

type ArrivedListener = (notification: NotificationRecord) => void;
type ReadListener = (payload: { id?: string; all?: boolean }) => void;

const arrivedListeners = new Set<ArrivedListener>();
const readListeners = new Set<ReadListener>();

export function emitNotificationArrived(notification: NotificationRecord): void {
  for (const listener of arrivedListeners) {
    try {
      listener(notification);
    } catch {
      // Isolate individual listener errors.
    }
  }
}

export function onNotificationArrived(listener: ArrivedListener): () => void {
  arrivedListeners.add(listener);
  return () => {
    arrivedListeners.delete(listener);
  };
}

export function emitNotificationsRead(payload: { id?: string; all?: boolean }): void {
  for (const listener of readListeners) {
    try {
      listener(payload);
    } catch {
      // Isolate individual listener errors.
    }
  }
}

export function onNotificationsRead(listener: ReadListener): () => void {
  readListeners.add(listener);
  return () => {
    readListeners.delete(listener);
  };
}
