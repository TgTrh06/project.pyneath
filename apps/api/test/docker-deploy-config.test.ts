import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConfigError, readApiConfig } from '../src/platform/config/api-config';
import { sessionCookieOptions } from '../src/platform/http/session-cookie';

test('readApiConfig parses proxy, cookie, S3, and agent service URL fields while staying isolated from legacy DATABASE_URL', () => {
  const railway = readApiConfig({
    PORT: '9000',
    API_PORT: '8081',
    DATABASE_URL: 'legacy-unprefixed-ignored',
    API_DATABASE_URL: 'postgresql://user:pass@postgres.railway.internal:5432/railway',
    API_AGENT_SERVICE_URL: 'https://agent-service.railway.internal:8090',
    API_TRUST_PROXY: 'true',
    API_WEB_ORIGIN: 'https://pyneath.vercel.app',
    API_COOKIE_SAME_SITE: 'none',
    API_COOKIE_DOMAIN: '.pyneath.vn',
    S3_ENDPOINT: 'https://storage.railway.app',
    S3_BUCKET: 'pyneath-docs',
    S3_ACCESS_KEY_ID: 'key-id',
    S3_SECRET_ACCESS_KEY: 'secret-key',
    S3_REGION: 'auto',
    S3_FORCE_PATH_STYLE: 'true',
    LOCAL_STORAGE_DIR: '/tmp/pyneath-storage',
    BEEKNOEE_BASE_URL: 'https://platform.beeknoee.com/v1/',
  });

  assert.equal(railway.API_PORT, 8081);
  assert.equal(railway.API_DATABASE_URL, 'postgresql://user:pass@postgres.railway.internal:5432/railway');
  assert.equal(railway.API_AGENT_SERVICE_URL, 'https://agent-service.railway.internal:8090');
  assert.equal(railway.API_TRUST_PROXY, 'true');
  assert.equal(railway.API_COOKIE_SAME_SITE, 'none');
  assert.equal(railway.API_COOKIE_DOMAIN, '.pyneath.vn');
  assert.equal(railway.S3_ENDPOINT, 'https://storage.railway.app');
  assert.equal(railway.S3_BUCKET, 'pyneath-docs');
  assert.equal(railway.BEEKNOEE_BASE_URL, 'https://platform.beeknoee.com/v1');

  const isolated = readApiConfig({
    DATABASE_URL: 'postgresql://legacy:pass@db:5432/legacy',
    BEEKNOEE_API_KEY: '',
    OPENROUTER_API_KEY: '',
    API_COOKIE_DOMAIN: '',
    S3_ENDPOINT: '',
    S3_BUCKET: '',
  });
  assert.equal(isolated.API_DATABASE_URL, undefined);
  assert.equal(isolated.BEEKNOEE_API_KEY, undefined);
  assert.equal(isolated.OPENROUTER_API_KEY, undefined);
  assert.equal(isolated.API_COOKIE_DOMAIN, undefined);
  assert.equal(isolated.S3_ENDPOINT, undefined);
  assert.equal(isolated.S3_BUCKET, undefined);
});

test('readApiConfig rejects SameSite=None without HTTPS origin and sessionCookieOptions computes cookie attributes', () => {
  assert.throws(
    () => readApiConfig({ API_WEB_ORIGIN: 'http://127.0.0.1:5173', API_COOKIE_SAME_SITE: 'none' }),
    error => error instanceof ConfigError,
  );

  assert.deepEqual(sessionCookieOptions('http://127.0.0.1:5173'), {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    path: '/',
  });

  const crossSite = readApiConfig({
    API_WEB_ORIGIN: 'https://pyneath.vercel.app',
    API_COOKIE_SAME_SITE: 'none',
  });
  assert.deepEqual(sessionCookieOptions(crossSite), {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/',
  });

  const customDomain = readApiConfig({
    API_WEB_ORIGIN: 'https://pyneath.vn',
    API_COOKIE_SAME_SITE: 'lax',
    API_COOKIE_DOMAIN: '.pyneath.vn',
  });
  assert.deepEqual(sessionCookieOptions(customDomain), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    domain: '.pyneath.vn',
  });
});
