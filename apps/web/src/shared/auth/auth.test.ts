import { beforeEach, afterEach, expect, it, vi } from 'vitest';

const csrf = 'a'.repeat(64);
const studentAccount = { id: 'f9194eb2-3b02-47da-97fe-9ac81a6095ca', email: 'student@example.test', role: 'student' as const };
const instructorAccount = { id: 'e9194eb2-3b02-47da-97fe-9ac81a6095cb', email: 'instructor@pyneath.edu', role: 'instructor' as const };

beforeEach(() => { vi.resetModules(); });
afterEach(() => { vi.unstubAllGlobals(); });

it('authenticates with CSRF and cookie credentials; logout clears the session', async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ authenticated: false, account: null, csrfToken: csrf }))
    .mockResolvedValueOnce(Response.json({ authenticated: true, account: studentAccount, csrfToken: 'b'.repeat(64) }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetchMock);
  const auth = await import('./auth');
  const listener = vi.fn();
  auth.subscribeToAuth(listener);
  const result = await auth.register({ email: studentAccount.email, password: 'test-only-long-password', role: 'student' });
  expect(result.email).toBe(studentAccount.email);
  expect(result.role).toBe('student');
  expect(fetchMock.mock.calls[1][1]).toMatchObject({ credentials: 'include', headers: { 'X-XSRF-TOKEN': csrf } });
  await auth.logout();
  expect(listener).toHaveBeenLastCalledWith(null);
});

it('supports one-click demoLogin for student and instructor roles', async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ authenticated: false, account: null, csrfToken: csrf }))
    .mockResolvedValueOnce(Response.json({ authenticated: true, account: studentAccount, csrfToken: 'b'.repeat(64) }))
    .mockResolvedValueOnce(Response.json({ authenticated: true, account: instructorAccount, csrfToken: 'c'.repeat(64) }));
  vi.stubGlobal('fetch', fetchMock);
  const auth = await import('./auth');
  const s1 = await auth.demoLogin('student');
  expect(s1.role).toBe('student');
  expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/auth/demo-login');
  expect(fetchMock.mock.calls[1][1]).toMatchObject({
    method: 'POST',
    credentials: 'include',
    body: JSON.stringify({ role: 'student' }),
  });

  const s2 = await auth.demoLogin('instructor');
  expect(s2.role).toBe('instructor');
  expect(fetchMock.mock.calls[2][1]).toMatchObject({
    body: JSON.stringify({ role: 'instructor' }),
  });
});

it('rejects invalid account payloads and safely reports non-JSON service errors', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn()
      .mockResolvedValueOnce(Response.json({ authenticated: true, account: { ...studentAccount, email: 'invalid' }, csrfToken: csrf }))
      .mockResolvedValueOnce(new Response('upstream unavailable', { status: 502 })),
  );
  const auth = await import('./auth');
  await expect(auth.initializeAuth()).rejects.toThrow('Không thể xác nhận');
  await expect(auth.initializeAuth()).rejects.toThrow('chưa sẵn sàng');
});
