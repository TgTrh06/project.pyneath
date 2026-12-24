import { afterEach, describe, expect, it, vi } from 'vitest';
import { expensesApi, inferInvoiceMimeType } from '../api/expenses';

const reactMock = vi.hoisted(() => ({
  listeners: [] as Array<() => void>,
}));

vi.mock('react', async importOriginal => {
  const original = await importOriginal<typeof import('react')>();
  return {
    ...original,
    useCallback: <T extends (...args: never[]) => unknown>(fn: T) => fn,
    useEffect: () => {},
    useSyncExternalStore: (subscribe: (onStoreChange: () => void) => () => void, getSnapshot: () => unknown) => {
      const listener = vi.fn();
      reactMock.listeners.push(subscribe(listener));
      return getSnapshot();
    },
  };
});

import { resetFeatureFlagsStoreForTest, useFeatureFlags } from './useFeatureFlags';

describe('inferInvoiceMimeType', () => {
  it('infers XML/PDF/image MIME types when browser leaves file.type empty or octet-stream', () => {
    expect(inferInvoiceMimeType({ name: 'invoice.xml', type: '' })).toBe('application/xml');
    expect(inferInvoiceMimeType({ name: 'invoice.XML', type: 'application/octet-stream' })).toBe('application/xml');
    expect(inferInvoiceMimeType({ name: 'scan.pdf', type: '' })).toBe('application/pdf');
    expect(inferInvoiceMimeType({ name: 'photo.jpg', type: 'image/jpg' })).toBe('image/jpeg');
    expect(inferInvoiceMimeType({ name: 'photo.png', type: 'image/png' })).toBe('image/png');
    expect(inferInvoiceMimeType({ name: 'script.html', type: 'text/html' })).toBe('text/html');
  });
});

describe('shared feature flags store', () => {
  afterEach(() => {
    for (const unsub of reactMock.listeners) unsub();
    reactMock.listeners = [];
    vi.restoreAllMocks();
    resetFeatureFlagsStoreForTest();
  });

  it('notifies all subscribers immediately when update() succeeds', async () => {
    resetFeatureFlagsStoreForTest({
      mode: 'full',
      loading: false,
      flags: { fraudShield: true, auditHashChain: true, threeWayAdvanced: true, demoShowcase: true },
    });
    vi.spyOn(expensesApi, 'updateFeatures').mockResolvedValue({
      mode: 'core',
      overrides: { threeWayAdvanced: false },
      flags: { fraudShield: true, auditHashChain: true, threeWayAdvanced: false, demoShowcase: true },
    });
    const first = useFeatureFlags(false);
    expect(first.flags.threeWayAdvanced).toBe(true);
    await first.update({ threeWayAdvanced: false });
    const after = useFeatureFlags(false);
    expect(after.mode).toBe('core');
    expect(after.flags.threeWayAdvanced).toBe(false);
  });
});
