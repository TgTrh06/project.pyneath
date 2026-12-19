import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ getCsrfToken: vi.fn(), expireSession: vi.fn() }));
const logging = vi.hoisted(() => ({ logFrontendError: vi.fn() }));
vi.mock('../auth/auth', () => auth);
vi.mock('../logging/logger', () => logging);

import { ApiRequestError, mutation, request, uploadFormData } from './transport';
import { listBundles, uploadBundles } from './clients/reconciliation';
import { deleteMstWatchlistEntry, listMstWatchlist, verifyAuditChain } from './clients/admin';

beforeEach(() => {
  vi.clearAllMocks();
  auth.getCsrfToken.mockResolvedValue('fixture-csrf');
});
afterEach(() => vi.unstubAllGlobals());

it('retains credentials, CSRF, and Idempotency-Key across JSON mutations', async () => {
  const fetcher = vi.fn().mockImplementation(async () => Response.json({ bundle: { id: 'ok' } }));
  vi.stubGlobal('fetch', fetcher);

  await mutation('/reconciliation/bundles/b1/propose-approval', 'POST', { note: 'OK' }, 'same-action');
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toBe('/api/v1/reconciliation/bundles/b1/propose-approval');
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
  const fetcher = vi.fn().mockImplementation(async () => Response.json({ bundles: [] }));
  vi.stubGlobal('fetch', fetcher);

  const formData = new FormData();
  formData.append('autoBundle', 'true');
  await uploadFormData('/reconciliation/bundles', formData, 'upload-key-1');
  await uploadBundles(formData);

  expect(fetcher).toHaveBeenCalledTimes(2);
  const init = fetcher.mock.calls[0][1] as RequestInit;
  const headers = init.headers as Record<string, string>;
  expect(init.credentials).toBe('include');
  expect(init.body).toBe(formData);
  expect(headers['X-XSRF-TOKEN']).toBe('fixture-csrf');
  expect(headers['Idempotency-Key']).toBe('upload-key-1');
  expect(headers['content-type']).toBeUndefined();
});

it('does not fetch CSRF for reads and accepts empty 204 responses', async () => {
  const fetcher = vi.fn().mockImplementation(async () => Response.json({ bundles: [] }));
  vi.stubGlobal('fetch', fetcher);
  await listBundles();
  expect(auth.getCsrfToken).not.toHaveBeenCalled();

  fetcher.mockResolvedValueOnce(new Response(null, { status: 204 }));
  await expect(deleteMstWatchlistEntry('entry-1')).resolves.toBeUndefined();

  fetcher.mockResolvedValueOnce(Response.json({ entries: [] }));
  await expect(listMstWatchlist()).resolves.toEqual({ entries: [] });

  fetcher.mockResolvedValueOnce(
    Response.json({ result: { valid: true, checkedCount: 3, brokenAtSeq: null, headHash: 'abc' } }),
  );
  await expect(verifyAuditChain()).resolves.toEqual({
    result: { valid: true, checkedCount: 3, brokenAtSeq: null, headHash: 'abc' },
  });
});

it('expires authentication on 401 without retrying and logs no private payload', async () => {
  const fetcher = vi.fn().mockResolvedValue(
    Response.json({ code: 'UNAUTHENTICATED', message: 'upstream private text' }, { status: 401 }),
  );
  vi.stubGlobal('fetch', fetcher);

  await expect(listBundles()).rejects.toMatchObject({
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
