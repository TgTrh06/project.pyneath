import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const csrf = 'a'.repeat(64);
const adminAccount = {
  id: 'f9194eb2-3b02-47da-97fe-9ac81a6095ca',
  email: 'admin@pyneath.vn',
  fullName: 'Nguyễn Minh Anh',
  role: 'admin' as const,
  organizationId: 'e9194eb2-3b02-47da-97fe-9ac81a6095cb',
  organizationName: 'Công ty TNHH Pyneath',
  vendorId: null,
};

beforeEach(() => {
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('registers organization + admin with CSRF and cookie credentials; logout clears session', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ authenticated: false, account: null, csrfToken: csrf }))
    .mockResolvedValueOnce(Response.json({ authenticated: true, account: adminAccount, csrfToken: 'b'.repeat(64) }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetchMock);
  const auth = await import('./auth');
  const listener = vi.fn();
  auth.subscribeToAuth(listener);

  const result = await auth.register({
    organizationName: 'Công ty TNHH Pyneath',
    taxCode: '0312345678',
    fullName: 'Nguyễn Minh Anh',
    email: adminAccount.email,
    password: 'StrongPassword123!',
  });

  expect(result.email).toBe(adminAccount.email);
  expect(result.role).toBe('admin');
  expect(result.organizationName).toBe('Công ty TNHH Pyneath');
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
