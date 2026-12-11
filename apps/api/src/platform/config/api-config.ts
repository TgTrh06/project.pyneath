import { z } from 'zod';

const integer = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
const emptyToUndefined = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess(value => (typeof value === 'string' && value.trim() === '' ? undefined : value), schema);
const schema = z.object({
  API_HOST: z.union([z.ipv4(), z.ipv6()]).default('127.0.0.1'),
  API_PORT: integer(1, 65535).default(8081),
  API_WEB_ORIGIN: z.string().url().refine(value => {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && url.origin === value;
    } catch { return false; }
  }).default('http://127.0.0.1:5173'),
  API_LOG_LEVEL: z.enum(['silent', 'error', 'warn', 'info', 'debug']).default('info'),
  API_DATABASE_URL: emptyToUndefined(
    z.string().url().refine(value => {
      try { return ['postgres:', 'postgresql:'].includes(new URL(value).protocol); }
      catch { return false; }
    }).optional()),
  API_DB_POOL_MAX: integer(1, 20).default(5),
  API_DB_TIMEOUT_MS: integer(100, 30000).default(3000),
  API_ASSISTANCE_PROVIDER: z.enum(['disabled', 'openai', 'local', 'gemini', 'openrouter', 'beeknoee']).default('disabled'),
  API_ASSISTANCE_DIAGNOSTICS: z.enum(['true', 'false']).default('false'),
  API_ASSISTANCE_QUALITY_V2: z.enum(['true', 'false']).default('false'),
  BEEKNOEE_API_KEY: emptyToUndefined(z.string().trim().min(1).optional()),
  BEEKNOEE_BASE_URL: emptyToUndefined(z.string().url().refine(value => {
    try { return ['http:', 'https:'].includes(new URL(value).protocol); }
    catch { return false; }
  }).transform(value => value.replace(/\/+$/, ''))).default('https://platform.beeknoee.com/v1'),
  BEEKNOEE_MODEL: z.enum(['bee-tok/claude-haiku-5-5', 'bee/gpt-6-luna']).default('bee/gpt-6-luna'),
  BEEKNOEE_RESPONSE_FORMAT: z.enum(['json_schema', 'json_object', 'prompt']).default('json_schema'),
  API_EMBEDDING_URL: emptyToUndefined(z.string().url().refine(value => {
    try { return ['http:', 'https:'].includes(new URL(value).protocol); }
    catch { return false; }
  }).optional()),
  API_EMBEDDING_MODEL: emptyToUndefined(z.string().trim().min(1).optional()),
  API_COOKIE_SAME_SITE: z.enum(['lax', 'none']).default('lax'),
  API_COOKIE_DOMAIN: emptyToUndefined(z.string().trim().min(1).optional()),
  API_TRUST_PROXY: z.enum(['true', 'false']).default('false'),
  OPENROUTER_API_KEY: emptyToUndefined(z.string().trim().min(1).optional()),
  OPENROUTER_MODEL: z.literal('deepseek/deepseek-v4-flash-0731').default('deepseek/deepseek-v4-flash-0731'),
  GEMINI_API_KEY: emptyToUndefined(z.string().trim().min(1).optional()),
  GEMINI_MODEL: emptyToUndefined(z.string().regex(/^gemini-[a-z0-9.-]+$/).optional()),
  API_LOCAL_AI_URL: emptyToUndefined(z.string().url().refine(value => {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash && url.pathname === '/';
  }).optional()),
  API_LOCAL_AI_TOKEN: emptyToUndefined(z.string().min(24).optional()),
  API_LOCAL_AI_MODEL: emptyToUndefined(z.string().min(1).optional()),
  OPENAI_API_KEY: emptyToUndefined(z.string().optional()),
  OPENAI_MODEL: z.string().min(1).default('gpt-6-luna'),
  API_AGENT_SERVICE_URL: z.string().url().default('http://127.0.0.1:8090'),
  API_AGENT_SERVICE_SECRET: emptyToUndefined(z.string().min(16).optional()),
  API_AGENT_TIMEOUT_MS: integer(500, 60000).default(30000),
});

export class ConfigError extends Error {
  constructor(fields: string[]) { super(`Invalid API configuration: ${[...new Set(fields)].join(', ')}`); }
}

export function readApiConfig(env: NodeJS.ProcessEnv = process.env) {
  const result = schema.safeParse(env);
  if (!result.success) throw new ConfigError(result.error.issues.map(issue => issue.path.join('.')));
  if (result.data.API_ASSISTANCE_PROVIDER === 'local') {
    const missing = (['API_LOCAL_AI_URL', 'API_LOCAL_AI_TOKEN', 'API_LOCAL_AI_MODEL'] as const).filter(key => !result.data[key]);
    if (missing.length) throw new ConfigError(missing);
  }
  if (result.data.API_ASSISTANCE_PROVIDER === 'gemini') {
    const missing = (['GEMINI_API_KEY', 'GEMINI_MODEL'] as const).filter(key => !result.data[key]);
    if (missing.length) throw new ConfigError(missing);
  }
  if (result.data.API_ASSISTANCE_PROVIDER === 'openrouter' && !result.data.OPENROUTER_API_KEY) throw new ConfigError(['OPENROUTER_API_KEY']);
  if (result.data.API_ASSISTANCE_PROVIDER === 'beeknoee' && !result.data.BEEKNOEE_API_KEY) throw new ConfigError(['BEEKNOEE_API_KEY']);
  if (result.data.API_ASSISTANCE_QUALITY_V2 === 'true' && result.data.API_ASSISTANCE_PROVIDER !== 'beeknoee')
    throw new ConfigError(['API_ASSISTANCE_QUALITY_V2']);
  if (result.data.API_COOKIE_SAME_SITE === 'none' && !result.data.API_WEB_ORIGIN.startsWith('https:'))
    throw new ConfigError(['API_COOKIE_SAME_SITE']);
  return Object.freeze(result.data);
}

export type ApiConfig = ReturnType<typeof readApiConfig>;
export const API_CONFIG = Symbol('API_CONFIG');
