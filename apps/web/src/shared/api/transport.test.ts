import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ getCsrfToken: vi.fn(), expireSession: vi.fn() }));
const logging = vi.hoisted(() => ({ logFrontendError: vi.fn() }));
vi.mock('../auth/auth', () => auth);
vi.mock('../logging/logger', () => logging);

import { ApiRequestError, mutation, request, uploadFormData } from './transport';
import { expensesApi, inferInvoiceMimeType } from './expenses';

beforeEach(() => {
  vi.clearAllMocks();
  auth.getCsrfToken.mockResolvedValue('fixture-csrf');
});
afterEach(() => vi.unstubAllGlobals());

it('retains credentials, CSRF, and Idempotency-Key across JSON mutations', async () => {
  const fetcher = vi.fn().mockImplementation(async () => Response.json({ expense: { id: 'ok' } }));
  vi.stubGlobal('fetch', fetcher);

  await mutation('/expenses/exp-1/propose', 'POST', { note: 'OK' }, 'same-action');
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toBe('/api/v1/expenses/exp-1/propose');
  expect(fetcher.mock.calls[0][1]).toMatchObject({
    method: 'POST',
    credentials: 'include',
    body: JSON.stringify({ note: 'OK' }),
    headers: {
      'X-XSRF-TOKEN': 'fixture-csrf',
      'Idempotency-Key': 'same-action',
      'content-type': 'application/json',
    },
  });
});

it('omits hardcoded content-type for FormData uploads while preserving CSRF and credentials', async () => {
  const fetcher = vi.fn().mockImplementation(async () => Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetcher);

  const formData = new FormData();
  formData.append('file', new Blob(['xml']), 'invoice.xml');
  await uploadFormData('/expenses/exp-1/invoices/upload', formData, 'upload-key-1');

  expect(fetcher).toHaveBeenCalledTimes(1);
  const init = fetcher.mock.calls[0][1] as RequestInit;
  const headers = init.headers as Record<string, string>;
  expect(init.credentials).toBe('include');
  expect(init.body).toBe(formData);
  expect(headers['X-XSRF-TOKEN']).toBe('fixture-csrf');
  expect(headers['Idempotency-Key']).toBe('upload-key-1');
  expect(headers['content-type']).toBeUndefined();
});

it('does not fetch CSRF for reads and calls watchlist/audit endpoints cleanly', async () => {
  const fetcher = vi.fn().mockImplementation(async () => Response.json({ expenses: [] }));
  vi.stubGlobal('fetch', fetcher);
  await expensesApi.listExpenses();
  expect(auth.getCsrfToken).not.toHaveBeenCalled();

  fetcher.mockResolvedValueOnce(Response.json({ ok: true }));
  await expect(expensesApi.deleteWatchlist('entry-1')).resolves.toEqual({ ok: true });

  fetcher.mockResolvedValueOnce(Response.json({ entries: [] }));
  await expect(expensesApi.listWatchlist()).resolves.toEqual({ entries: [] });

  fetcher.mockResolvedValueOnce(
    Response.json({ valid: true, checkedCount: 3, brokenAtSeq: null, headHash: 'abc' }),
  );
  await expect(expensesApi.verifyAuditChain()).resolves.toEqual({
    valid: true,
    checkedCount: 3,
    brokenAtSeq: null,
    headHash: 'abc',
  });
});

it('infers invoice MIME types accurately from filename when browser reports empty or octet-stream', () => {
  expect(inferInvoiceMimeType({ name: 'hd.xml', type: '' })).toBe('application/xml');
  expect(inferInvoiceMimeType({ name: 'hd.PDF', type: 'application/octet-stream' })).toBe('application/pdf');
  expect(inferInvoiceMimeType({ name: 'scan.jpg', type: 'image/jpg' })).toBe('image/jpeg');
  expect(inferInvoiceMimeType({ name: 'scan.png', type: '' })).toBe('image/png');
});

it('expires authentication on 401 without retrying and logs no private payload', async () => {
  const fetcher = vi.fn().mockResolvedValue(
    Response.json({ code: 'UNAUTHENTICATED', message: 'upstream private text' }, { status: 401 }),
  );
  vi.stubGlobal('fetch', fetcher);

  await expect(expensesApi.listExpenses()).rejects.toMatchObject({
    status: 401,
    code: 'UNAUTHENTICATED',
  });
  expect(auth.expireSession).toHaveBeenCalledExactlyOnceWith();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(logging.logFrontendError.mock.calls)).not.toContain('private');
});

it('keeps safe errors for malformed JSON and network failures without retries', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response('private upstream error', { status: 502 }))
    .mockRejectedValueOnce(new Error('private network details'));
  vi.stubGlobal('fetch', fetcher);

  for (let i = 0; i < 2; i++) {
    await expect(request('/me/preferences')).rejects.toEqual(new ApiRequestError('Không thể kết nối API.'));
  }
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(logging.logFrontendError.mock.calls)).not.toContain('private');
});
