import type { Response } from 'express';
export const sessionCookieName = 'PYNEATH_SESSION';
export const legacySessionCookieName = 'BTP_SESSION';
export function cookieValue(cookie: string | undefined, name: string) {
  return cookie?.split(';').map(item => item.trim()).find(item => item.startsWith(`${name}=`))?.slice(name.length + 1);
}
export function sessionTokenFromCookie(cookie?: string) {
  const value = cookieValue(cookie, sessionCookieName) ?? cookieValue(cookie, legacySessionCookieName);
  return value && /^[a-f0-9]{64}$/.test(value) ? value : undefined;
}
export function sessionTokensFromCookie(cookie?: string) {
  return [cookieValue(cookie, sessionCookieName), cookieValue(cookie, legacySessionCookieName)];
}
export interface SessionCookieConfig {
  readonly API_WEB_ORIGIN: string;
  readonly API_COOKIE_SAME_SITE?: 'lax' | 'none';
  readonly API_COOKIE_DOMAIN?: string;
}

export function sessionCookieOptions(originOrConfig: string | SessionCookieConfig) {
  const origin = typeof originOrConfig === 'string' ? originOrConfig : originOrConfig.API_WEB_ORIGIN;
  const sameSite = typeof originOrConfig === 'string' ? ('lax' as const) : (originOrConfig.API_COOKIE_SAME_SITE ?? ('lax' as const));
  const domain = typeof originOrConfig === 'string' ? undefined : originOrConfig.API_COOKIE_DOMAIN;
  const secure = sameSite === 'none' ? true : origin.startsWith('https:');
  return {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    ...(domain ? { domain } : {}),
  };
}

export function clearSessionCookies(response: Response, originOrConfig: string | SessionCookieConfig) {
  const options = sessionCookieOptions(originOrConfig);
  response.clearCookie(sessionCookieName, options);
  response.clearCookie(legacySessionCookieName, options);
}
