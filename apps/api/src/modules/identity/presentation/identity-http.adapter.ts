import { Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { API_CONFIG, type ApiConfig } from '../../../platform/config/api-config';
import {
  clearSessionCookies,
  cookieValue,
  legacySessionCookieName,
  sessionCookieName,
  sessionCookieOptions,
  sessionTokenFromCookie,
  sessionTokensFromCookie,
} from '../../../platform/http/session-cookie';
import { validSessionToken, type AccountIdentity, type SessionIdentity } from '../domain/identity';
import { IdentityService } from '../application/identity.service';

export function bearerTokenFromHeader(authorization?: string): string | undefined {
  if (!authorization) return undefined;
  const match = /^Bearer\s+([a-f0-9]{64})$/i.exec(authorization.trim());
  return match ? match[1].toLowerCase() : undefined;
}

@Injectable()
export class IdentityHttpAdapter {
  constructor(
    readonly core: IdentityService,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  async authenticate(request: Request): Promise<{
    current: SessionIdentity | undefined;
    viaBearer: boolean;
  }> {
    const authHeader = request.headers.authorization;
    if (authHeader !== undefined) {
      const bearer = bearerTokenFromHeader(authHeader);
      if (!bearer) return { current: undefined, viaBearer: false };
      return { current: await this.core.session(bearer), viaBearer: true };
    }
    const cookieToken = sessionTokenFromCookie(request.headers.cookie);
    return { current: await this.core.session(cookieToken), viaBearer: false };
  }

  session(request: Request) {
    return this.core.session(sessionTokenFromCookie(request.headers.cookie));
  }

  csrf(request: Request) {
    return this.core.csrf(
      sessionTokenFromCookie(request.headers.cookie),
      request.get('X-XSRF-TOKEN'),
      request.get('origin') === this.config.API_WEB_ORIGIN,
    );
  }

  limit(request: Request) {
    this.core.limit(request.ip ?? 'unknown');
  }

  migrateCookie(request: Request, response: Response, expiresAt: Date) {
    if (cookieValue(request.headers.cookie, legacySessionCookieName) === undefined) return;
    const token = sessionTokenFromCookie(request.headers.cookie);
    if (token && cookieValue(request.headers.cookie, sessionCookieName) === undefined) {
      response.cookie(sessionCookieName, token, { ...sessionCookieOptions(this.config), expires: expiresAt });
    }
    response.clearCookie(legacySessionCookieName, sessionCookieOptions(this.config));
  }

  async issue(
    request: Request,
    response: Response,
    account: AccountIdentity | null,
    options?: { includeBearerToken?: boolean },
  ) {
    const result = await this.core.issue(sessionTokenFromCookie(request.headers.cookie), account, options);
    response.cookie(sessionCookieName, result.token, {
      ...sessionCookieOptions(this.config),
      maxAge: result.maxAge,
    });
    if (cookieValue(request.headers.cookie, legacySessionCookieName) !== undefined) {
      response.clearCookie(legacySessionCookieName, sessionCookieOptions(this.config));
    }
    return result.response;
  }

  async logout(request: Request, response: Response) {
    const bearer = bearerTokenFromHeader(request.headers.authorization);
    const tokens = [
      ...sessionTokensFromCookie(request.headers.cookie),
      ...(validSessionToken(bearer) ? [bearer] : []),
    ];
    await this.core.logout(tokens);
    clearSessionCookies(response, this.config);
  }
}
