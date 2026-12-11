import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConfigError, readApiConfig } from '../src/platform/config/api-config';
import { sessionCookieOptions } from '../src/platform/http/session-cookie';
import { EnvChatLlmProvider } from '../src/modules/rag/infrastructure/chat-llm.provider';
import { EnvEmbeddingProvider } from '../src/modules/rag/infrastructure/embedding.provider';

test('readApiConfig parses proxy, cookie, and Beeknoee URL fields while staying isolated from legacy DATABASE_URL', () => {
  const railway = readApiConfig({
    PORT: '9000',
    API_PORT: '8081',
    DATABASE_URL: 'legacy-unprefixed-ignored',
    API_DATABASE_URL: 'postgresql://user:pass@postgres.railway.internal:5432/railway',
    API_TRUST_PROXY: 'true',
    API_WEB_ORIGIN: 'https://pyneath.vercel.app',
    API_COOKIE_SAME_SITE: 'none',
    API_COOKIE_DOMAIN: '.pyneath.vn',
    BEEKNOEE_BASE_URL: 'https://platform.beeknoee.com/v1/',
  });

  assert.equal(railway.API_PORT, 8081);
  assert.equal(railway.API_DATABASE_URL, 'postgresql://user:pass@postgres.railway.internal:5432/railway');
  assert.equal(railway.API_TRUST_PROXY, 'true');
  assert.equal(railway.API_COOKIE_SAME_SITE, 'none');
  assert.equal(railway.API_COOKIE_DOMAIN, '.pyneath.vn');
  assert.equal(railway.BEEKNOEE_BASE_URL, 'https://platform.beeknoee.com/v1');

  const isolated = readApiConfig({
    DATABASE_URL: 'postgresql://legacy:pass@db:5432/legacy',
    BEEKNOEE_API_KEY: '',
    OPENROUTER_API_KEY: '',
    API_COOKIE_DOMAIN: '',
  });
  assert.equal(isolated.API_DATABASE_URL, undefined);
  assert.equal(isolated.BEEKNOEE_API_KEY, undefined);
  assert.equal(isolated.OPENROUTER_API_KEY, undefined);
  assert.equal(isolated.API_COOKIE_DOMAIN, undefined);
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

test('EnvChatLlmProvider prioritizes Beeknoee API and parses markdown-fenced JSON responses', async t => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedAuth = '';
  let capturedModel = '';

  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    capturedUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const headers = new Headers(init?.headers);
    capturedAuth = headers.get('Authorization') ?? '';
    const parsedBody = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
    capturedModel = parsedBody.model ?? '';

    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content:
                '```json\n{"content":"### 🔍 Tóm tắt\\nXong bước 1.","suggestedActions":[{"kind":"start_focus","title":"Focus 25m","durationMinutes":25}]}\n```',
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  const provider = new EnvChatLlmProvider(
    readApiConfig({
      BEEKNOEE_API_KEY: 'bee-test-key',
      BEEKNOEE_BASE_URL: 'https://platform.beeknoee.com/v1/',
      BEEKNOEE_MODEL: 'bee-tok/claude-haiku-5-5',
      OPENROUTER_API_KEY: 'or-ignored-when-beeknoee-present',
    }),
  );

  const output = await provider.synthesize({
    userMessage: 'Giúp mình chia nhỏ việc viết báo cáo',
    history: [],
    citations: [],
  });

  assert.equal(capturedUrl, 'https://platform.beeknoee.com/v1/chat/completions');
  assert.equal(capturedAuth, 'Bearer bee-test-key');
  assert.equal(capturedModel, 'bee-tok/claude-haiku-5-5');
  assert.equal(output.content, '### 🔍 Tóm tắt\nXong bước 1.');
  assert.deepEqual(output.suggestedActions, [{ kind: 'start_focus', title: 'Focus 25m', durationMinutes: 25 }]);
});

test('EnvEmbeddingProvider supports API_EMBEDDING_URL with Beeknoee key and falls back cleanly on errors', async t => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedAuth = '';
  let capturedModel = '';

  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const sampleVector = Array.from({ length: 1536 }, (_, i) => i * 0.0001);
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    capturedUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    capturedAuth = new Headers(init?.headers).get('Authorization') ?? '';
    capturedModel = (JSON.parse(String(init?.body ?? '{}')) as { model?: string }).model ?? '';
    return Response.json({ data: [{ embedding: sampleVector }] });
  }) as typeof fetch;

  const provider = new EnvEmbeddingProvider(
    readApiConfig({
      BEEKNOEE_API_KEY: 'bee-embed-key',
      API_EMBEDDING_URL: 'https://platform.beeknoee.com/v1/embeddings',
      API_EMBEDDING_MODEL: 'text-embedding-3-small',
    }),
  );

  const vectors = await provider.embed(['Lịch học hôm nay']);
  assert.equal(capturedUrl, 'https://platform.beeknoee.com/v1/embeddings');
  assert.equal(capturedAuth, 'Bearer bee-embed-key');
  assert.equal(capturedModel, 'text-embedding-3-small');
  assert.equal(vectors[0]?.length, 1536);

  const ftsOnly = new EnvEmbeddingProvider(readApiConfig({ BEEKNOEE_API_KEY: 'bee-no-embed-url' }));
  assert.deepEqual(await ftsOnly.embed(['No embedding endpoint']), [null]);
});
