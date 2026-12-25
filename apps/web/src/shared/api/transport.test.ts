import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  getCsrfToken: vi.fn(),
  clearCsrfToken: vi.fn(),
  expireSession: vi.fn(),
}));
const logging = vi.hoisted(() => ({ logFrontendError: vi.fn() }));
vi.mock('../auth/auth', () => auth);
vi.mock('../logging/logger', () => logging);

import { ApiRequestError, mutation, request, uploadFormData } from './transport';
import { expensesApi, inferInvoiceMimeType, uploadExpenseInvoiceSmart } from './expenses';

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

it('maps 502, timeout, and network failures to clear safe errors without leaking private text', async () => {
  const timeoutErr = new DOMException('signal timed out', 'TimeoutError');
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response('private upstream error', { status: 502 }))
    .mockRejectedValueOnce(timeoutErr)
    .mockRejectedValueOnce(new Error('private network details'));
  vi.stubGlobal('fetch', fetcher);

  await expect(request('/me/preferences')).rejects.toEqual(
    new ApiRequestError(
      'Máy chủ API đang khởi động lại hoặc tạm gián đoạn. Vui lòng thử lại sau vài giây.',
      502,
    ),
  );
  await expect(request('/me/preferences')).rejects.toMatchObject({
    status: 408,
    code: 'REQUEST_TIMEOUT',
  });
  await expect(request('/me/preferences')).rejects.toEqual(
    new ApiRequestError('Không thể kết nối tới máy chủ API. Kiểm tra mạng hoặc thử lại sau giây lát.'),
  );
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(JSON.stringify(logging.logFrontendError.mock.calls)).not.toContain('private');
});

it('automatically refreshes CSRF token and retries once on stale-CSRF 403', async () => {
  auth.getCsrfToken.mockResolvedValueOnce('stale-csrf').mockResolvedValueOnce('fresh-csrf');
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ code: 'FORBIDDEN', message: 'Access is not allowed.' }, { status: 403 }),
    )
    .mockResolvedValueOnce(Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetcher);

  await expect(mutation('/expenses/exp-1/propose', 'POST', { note: 'Retry me' })).resolves.toEqual({
    ok: true,
  });
  expect(auth.clearCsrfToken).toHaveBeenCalledTimes(1);
  expect(auth.getCsrfToken).toHaveBeenCalledTimes(2);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect((fetcher.mock.calls[0][1] as RequestInit).headers).toMatchObject({
    'X-XSRF-TOKEN': 'stale-csrf',
  });
  expect((fetcher.mock.calls[1][1] as RequestInit).headers).toMatchObject({
    'X-XSRF-TOKEN': 'fresh-csrf',
  });
});

it('routes browser invoice uploads directly through API multipart endpoint to avoid S3 CORS errors', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ invoice: { id: 'inv-1' } }));
  vi.stubGlobal('fetch', fetcher);

  const file = new File(['<HDon/>'], 'invoice.xml', { type: 'application/xml' });
  await expect(uploadExpenseInvoiceSmart('exp-99', file)).resolves.toEqual({
    invoice: { id: 'inv-1' },
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toBe('/api/v1/expenses/exp-99/invoices/upload');
  expect((fetcher.mock.calls[0][1] as RequestInit).body).toBeInstanceOf(FormData);
});
