import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const auth = vi.hoisted(() => ({ getCsrfToken: vi.fn(), expireSession: vi.fn() }));
const logging = vi.hoisted(() => ({ logFrontendError: vi.fn() }));
vi.mock('../auth/auth', () => auth);
vi.mock('../logging/logger', () => logging);
import { ApiRequestError, mutation, request } from './transport';
import { createWerewolfRoom, listWerewolfRooms } from './clients/werewolf';
import { deleteAccount } from './clients/privacy';

beforeEach(() => { vi.clearAllMocks(); auth.getCsrfToken.mockResolvedValue('fixture-csrf'); });
afterEach(() => vi.unstubAllGlobals());

it('retains credentials, CSRF and an explicit idempotency key across mutations', async () => {
  const fetcher = vi.fn().mockImplementation(async () => Response.json({ id: 'ok' }));
  vi.stubGlobal('fetch', fetcher);
  const input = { title: 'Bàn Rừng Thông', mode: 'human_ai_mix' as const, maxPlayers: 6, aiStrategy: 'tom_multi_agent' as const };
  await mutation('/werewolf/rooms', 'POST', input, 'same-action');
  await createWerewolfRoom(input);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[0][0]).toBe('/api/v1/werewolf/rooms');
  expect(fetcher.mock.calls[0][1]).toMatchObject({
    method: 'POST',
    credentials: 'include',
    body: JSON.stringify(input),
    headers: { 'X-XSRF-TOKEN': 'fixture-csrf', 'Idempotency-Key': 'same-action', 'content-type': 'application/json' },
  });
});

it('does not fetch CSRF for reads and accepts empty 204 responses', async () => {
  const fetcher = vi.fn().mockImplementation(async () => Response.json({ rooms: [] }));
  vi.stubGlobal('fetch', fetcher);
  await listWerewolfRooms();
  expect(auth.getCsrfToken).not.toHaveBeenCalled();
  fetcher.mockResolvedValueOnce(new Response(null, { status: 204 }));
  await expect(deleteAccount('fixture-password')).resolves.toBeUndefined();
});

it('expires authentication on 401 without retrying and logs no private payload', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ code: 'UNAUTHENTICATED', message: 'upstream private text' }, { status: 401 }));
  vi.stubGlobal('fetch', fetcher);
  await expect(createWerewolfRoom({ title: 'private room', mode: 'human_ai_mix', maxPlayers: 6, aiStrategy: 'tom_multi_agent' })).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
  expect(auth.expireSession).toHaveBeenCalledExactlyOnceWith();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(logging.logFrontendError).toHaveBeenCalledWith({ event: 'api_request_failed', area: 'api', method: 'POST', path: '/werewolf/rooms', status: 401, code: 'UNAUTHENTICATED' });
  expect(JSON.stringify(logging.logFrontendError.mock.calls)).not.toContain('private');
});

it('keeps safe errors for malformed JSON and network failures without retries', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(new Response('private upstream error', { status: 502 }))
    .mockRejectedValueOnce(new Error('private network details'));
  vi.stubGlobal('fetch', fetcher);
  for (let i = 0; i < 2; i++) await expect(request('/me/profile')).rejects.toEqual(new ApiRequestError('Không thể kết nối API.'));
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(logging.logFrontendError.mock.calls)).not.toContain('private');
});
