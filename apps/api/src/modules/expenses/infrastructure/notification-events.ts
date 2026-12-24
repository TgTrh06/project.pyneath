import { Injectable } from '@nestjs/common';
import type { NotificationEventsPort } from '../application/expenses.ports';
import type { NotificationEntity } from '../domain/expenses';

type Listener = (notification: NotificationEntity) => void;

@Injectable()
export class InMemoryNotificationEvents implements NotificationEventsPort {
  private readonly channels = new Map<string, Set<Listener>>();

  publish(userId: string, notification: NotificationEntity): void {
    const listeners = this.channels.get(userId);
    if (!listeners) return;
    for (const listener of listeners) {
      try {
        listener(notification);
      } catch {
        // Isolate subscriber errors.
      }
    }
  }

  subscribe(userId: string, listener: Listener): () => void {
    let listeners = this.channels.get(userId);
    if (!listeners) {
      listeners = new Set();
      this.channels.set(userId, listeners);
    }
    listeners.add(listener);
    return () => {
      const current = this.channels.get(userId);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) this.channels.delete(userId);
    };
  }
}
