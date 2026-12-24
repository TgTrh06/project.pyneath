import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const csrf = 'a'.repeat(64);
const adminAccount = {
  id: 'f9194eb2-3b02-47da-97fe-9ac81a6095ca',
  email: 'admin@verune.vn',
  fullName: 'Nguyễn Minh Anh',
  role: 'admin' as const,
  organizationId: 'e9194eb2-3b02-47da-97fe-9ac81a6095cb',
  organizationName: 'Công ty TNHH Verune',
  vendorId: null,
};

beforeEach(() => {
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('logs in with CSRF and cookie credentials, then clears session on logout', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ authenticated: false, account: null, csrfToken: csrf }))
    .mockResolvedValueOnce(Response.json({ authenticated: true, account: adminAccount, csrfToken: 'b'.repeat(64) }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetchMock);
  const auth = await import('./auth');
  const listener = vi.fn();
  auth.subscribeToAuth(listener);

  const result = await auth.login({
    email: adminAccount.email,
    password: 'StrongPassword123!',
  });

  expect(result.email).toBe(adminAccount.email);
  expect(result.role).toBe('admin');
  expect(result.organizationName).toBe('Công ty TNHH Verune');
  expect(fetchMock.mock.calls[1][1]).toMatchObject({
    credentials: 'include',
    headers: { 'X-XSRF-TOKEN': csrf },
  });

  await auth.logout();
  expect(listener).toHaveBeenLastCalledWith(null);
});

it('rejects invalid account payloads and safely reports non-JSON service errors', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ authenticated: true, account: { ...adminAccount, email: 'invalid' }, csrfToken: csrf }),
      )
      .mockResolvedValueOnce(new Response('upstream unavailable', { status: 502 })),
  );
  const auth = await import('./auth');
  await expect(auth.initializeAuth()).rejects.toThrow('Không thể xác nhận');
  await expect(auth.initializeAuth()).rejects.toThrow('chưa sẵn sàng');
});

it('surfaces friendly message when login fails due to network error', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ authenticated: false, account: null, csrfToken: csrf }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch')),
  );
  const auth = await import('./auth');
  await expect(auth.login({ email: adminAccount.email, password: 'StrongPassword123!' })).rejects.toThrow(
    'Chưa thể kết nối',
  );
});
