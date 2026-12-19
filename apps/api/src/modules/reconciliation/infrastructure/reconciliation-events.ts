import { Injectable } from '@nestjs/common';
import type { ReconciliationSseEvent } from '@pyneath/contracts';
import type { ReconciliationEventsPort } from '../application/reconciliation.ports';

@Injectable()
export class InMemoryReconciliationEvents implements ReconciliationEventsPort {
  private readonly listeners = new Map<string, Set<(event: ReconciliationSseEvent) => void>>();

  emit(bundleId: string, event: ReconciliationSseEvent): void {
    const subs = this.listeners.get(bundleId);
    if (!subs) return;
    for (const listener of subs) {
      try {
        listener(event);
      } catch {
        // Ignore broken listener
      }
    }
  }

  subscribe(bundleId: string, listener: (event: ReconciliationSseEvent) => void): () => void {
    let subs = this.listeners.get(bundleId);
    if (!subs) {
      subs = new Set();
      this.listeners.set(bundleId, subs);
    }
    subs.add(listener);
    return () => {
      const current = this.listeners.get(bundleId);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) this.listeners.delete(bundleId);
    };
  }
}
