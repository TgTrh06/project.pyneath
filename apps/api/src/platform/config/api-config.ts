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
  API_COOKIE_SAME_SITE: z.enum(['lax', 'none']).default('lax'),
  API_COOKIE_DOMAIN: emptyToUndefined(z.string().trim().min(1).optional()),
  API_TRUST_PROXY: z.enum(['true', 'false']).default('false'),
  API_AGENT_SERVICE_URL: z.string().url().default('http://127.0.0.1:8090'),
  API_AGENT_SERVICE_SECRET: emptyToUndefined(z.string().min(16).optional()),
  API_AGENT_TIMEOUT_MS: integer(500, 60000).default(30000),
  S3_ENDPOINT: emptyToUndefined(z.string().url().refine(value => {
    try { return ['http:', 'https:'].includes(new URL(value).protocol); }
    catch { return false; }
  }).optional()),
  S3_REGION: emptyToUndefined(z.string().trim().min(1).optional()).default('auto'),
  S3_BUCKET: emptyToUndefined(z.string().trim().min(1).optional()),
  S3_ACCESS_KEY_ID: emptyToUndefined(z.string().trim().min(1).optional()),
  S3_SECRET_ACCESS_KEY: emptyToUndefined(z.string().trim().min(1).optional()),
  S3_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('true'),
  S3_PUBLIC_ENDPOINT: emptyToUndefined(z.string().url().refine(value => {
    try { return ['http:', 'https:'].includes(new URL(value).protocol); }
    catch { return false; }
  }).transform(value => value.replace(/\/+$/, '')).optional()),
  LOCAL_STORAGE_DIR: emptyToUndefined(z.string().trim().min(1).optional()).default('/tmp/verune-storage'),
  BOOTSTRAP_ORG_NAME: emptyToUndefined(z.string().trim().min(2).max(200).optional()).default('Verune Enterprise'),
  BOOTSTRAP_ORG_TAX_CODE: emptyToUndefined(
    z.string().trim().regex(/^\d{10}(?:-\d{3})?$/).optional(),
  ).default('0101245486'),
  BOOTSTRAP_ADMIN_EMAIL: emptyToUndefined(z.string().trim().toLowerCase().pipe(z.email()).optional()).default('admin@verune.vn'),
  BOOTSTRAP_ADMIN_PASSWORD: emptyToUndefined(z.string().min(12).max(64).optional()).default('VeruneAdmin@2026'),
  DEMO_MODE: z.enum(['true', 'false']).default('false'),
  REDIS_URL: emptyToUndefined(z.string().url().refine(value => {
    try { return ['redis:', 'rediss:'].includes(new URL(value).protocol); }
    catch { return false; }
  }).optional()),
  SMTP_HOST: emptyToUndefined(z.string().trim().min(1).optional()),
  SMTP_PORT: integer(1, 65535).default(1025),
  EMAIL_FROM: emptyToUndefined(z.string().trim().min(3).optional()).default('noreply@verune.local'),
  RESEND_API_KEY: emptyToUndefined(z.string().trim().min(1).optional()),
  SENDGRID_API_KEY: emptyToUndefined(z.string().trim().min(1).optional()),
  BEEKNOEE_API_KEY: emptyToUndefined(z.string().trim().min(1).optional()),
  BEEKNOEE_BASE_URL: emptyToUndefined(z.string().url().refine(value => {
    try { return ['http:', 'https:'].includes(new URL(value).protocol); }
    catch { return false; }
  }).transform(value => value.replace(/\/+$/, ''))).default('https://platform.beeknoee.com/v1'),
  BEEKNOEE_MODEL: z.enum(['bee-tok/claude-haiku-5-5', 'bee/gpt-6-luna']).default('bee/gpt-6-luna'),
  BEEKNOEE_RESPONSE_FORMAT: z.enum(['json_schema', 'json_object', 'prompt']).default('json_schema'),
  OPENROUTER_API_KEY: emptyToUndefined(z.string().trim().min(1).optional()),
  OPENROUTER_MODEL: z.literal('deepseek/deepseek-v4-flash-0731').default('deepseek/deepseek-v4-flash-0731'),
  OPENAI_API_KEY: emptyToUndefined(z.string().optional()),
  OPENAI_MODEL: z.string().min(1).default('gpt-4o-mini'),
});

export class ConfigError extends Error {
  constructor(fields: string[]) { super(`Invalid API configuration: ${[...new Set(fields)].join(', ')}`); }
}

export function readApiConfig(env: NodeJS.ProcessEnv = process.env) {
  const result = schema.safeParse(env);
  if (!result.success) throw new ConfigError(result.error.issues.map(issue => issue.path.join('.')));
  if (result.data.API_COOKIE_SAME_SITE === 'none' && !result.data.API_WEB_ORIGIN.startsWith('https:'))
    throw new ConfigError(['API_COOKIE_SAME_SITE']);
  return Object.freeze(result.data);
}

export type ApiConfig = ReturnType<typeof readApiConfig>;
export const API_CONFIG = Symbol('API_CONFIG');
