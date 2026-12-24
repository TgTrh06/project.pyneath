const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const apiRequire = createRequire(resolve(__dirname, '../../apps/api/package.json'));
const { Pool } = apiRequire('pg');
const { assertDisposableDatabaseUrl, assertLocalHttpUrl, verifyDatabaseIdentity } = require('../../apps/api/scripts/test-target.cjs');

function integer(name, fallback, minimum, maximum) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer from ${minimum} to ${maximum}`);
  }
  return value;
}

function percentile(values, fraction) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
}

function workloadSlot(index) {
  const slot = index % 20;
  if (slot < 12) return 'read';
  if (slot < 16) return 'workspace';
  if (slot < 19) return 'mutation';
  return 'profile';
}

function delay(milliseconds) {
  return new Promise(resolveDelay => setTimeout(resolveDelay, milliseconds));
}

class LoadUser {
  constructor(index, base, origin, metrics) {
    this.index = index;
    this.base = base;
    this.origin = origin;
    this.metrics = metrics;
    this.cookies = new Map();
    this.csrf = '';
    this.expenseId = '';
    this.toggle = false;
  }

  cookieHeader() {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  captureCookies(response) {
    const values = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
    for (const value of values) {
      const pair = value.split(';', 1)[0];
      const separator = pair.indexOf('=');
      if (separator > 0) this.cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
  }

  async request(path, { method = 'GET', body, idempotency, label, measured = true } = {}) {
    const started = performance.now();
    let response;
    try {
      const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
      response = await fetch(new URL(this.base.pathname.replace(/\/$/, '') + path, this.base.origin), {
        method,
        headers: {
          Origin: this.origin.origin,
          ...(this.cookieHeader() ? { Cookie: this.cookieHeader() } : {}),
          ...(body !== undefined && !isFormData ? { 'content-type': 'application/json' } : {}),
          ...(method !== 'GET' && this.csrf ? { 'X-XSRF-TOKEN': this.csrf } : {}),
          ...(idempotency ? { 'Idempotency-Key': idempotency } : {}),
        },
        body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      this.captureCookies(response);
      const data = response.status === 204 ? {} : await response.json().catch(() => ({}));
      if (data.csrfToken) this.csrf = data.csrfToken;
      if (measured) {
        this.metrics.push({
          label: label ?? `${method} ${path}`,
          duration: performance.now() - started,
          ok: response.ok,
          status: response.status,
        });
      }
      if (!response.ok) throw new Error(`${method} ${path} returned ${response.status}`);
      return data;
    } catch (error) {
      if (measured && !response) {
        this.metrics.push({
          label: label ?? `${method} ${path}`,
          duration: performance.now() - started,
          ok: false,
          status: 0,
        });
      }
      throw error;
    }
  }

  async prepare(runId) {
    const vendorRes = await this.request('/vendors', {
      method: 'POST',
      measured: false,
      body: {
        code: `NCC-${this.index}`,
        name: `Load Vendor ${this.index}`,
        taxCode: '0100109106',
        email: `vendor-${runId}-${this.index}@example.test`,
      },
    });
    const vendorId = vendorRes.vendor?.id;
    const expRes = await this.request('/expenses', {
      method: 'POST',
      measured: false,
      body: {
        vendorId,
        title: `Load Expense ${this.index}`,
        description: 'Automated load run',
        currency: 'VND',
        expectedSubtotalVnd: 450000,
        expectedVatVnd: 45000,
        expectedTotalVnd: 495000,
      },
    });
    this.expenseId = expRes.expense?.id ?? '';
  }

  async measuredAction(index) {
    const slot = workloadSlot(index);
    if (slot === 'read') {
      const paths = [
        '/expenses',
        '/vendors',
        '/expenses/dashboard',
        '/me/preferences',
      ];
      return this.request(paths[index % paths.length], { label: 'core-read' });
    }
    if (slot === 'workspace') {
      const path =
        this.expenseId && index % 2 === 0
          ? `/expenses/${this.expenseId}`
          : '/expenses';
      return this.request(path, { label: 'workspace-read' });
    }
    if (slot === 'mutation') {
      this.toggle = !this.toggle;
      return this.request('/me/preferences', {
        method: 'PATCH',
        body: { ocrConfidenceThreshold: this.toggle ? 85 : 90, locale: this.toggle ? 'vi' : 'en' },
        label: 'core-write',
      });
    }
    return this.request('/organization', { label: 'org-read' });
  }

  async finish() {
    if (this.expenseId) {
      await this.request(`/expenses/${this.expenseId}`, { measured: false }).catch(() => undefined);
    }
  }
}

async function provisionUsers(users, rawDatabaseUrl, runId) {
  const target = assertDisposableDatabaseUrl(rawDatabaseUrl, 'VERUNE_LOAD_DATABASE_URL');
  if (!target.database.startsWith('verune_load')) {
    throw new Error('VERUNE_LOAD_DATABASE_URL must use a verune_load database');
  }
  const pool = new Pool({ connectionString: rawDatabaseUrl, connectionTimeoutMillis: 3000, max: 1 });
  const client = await pool.connect();
  try {
    await verifyDatabaseIdentity(client, target.database);
    await client.query('begin');
    const organizationId = randomUUID();
    await client.query(
      'insert into organizations (id, name, tax_code) values ($1, $2, $3)',
      [organizationId, `Load Enterprise ${runId}`, '0100109106'],
    );
    for (const user of users) {
      const userId = randomUUID();
      const token = randomBytes(32).toString('hex');
      const csrf = randomBytes(32).toString('hex');
      const tokenHash = createHash('sha256').update(token).digest('hex');
      await client.query(
        'insert into users (id, organization_id, email, full_name, password_hash, role) values ($1, $2, $3, $4, $5, $6)',
        [
          userId,
          organizationId,
          `load-${runId}-${user.index}@example.test`,
          `Load Admin ${user.index}`,
          'load-test-session-only',
          'admin',
        ],
      );
      await client.query(
        "insert into sessions (token_hash, user_id, csrf_token, expires_at) values ($1, $2, $3, now() + interval '2 hours')",
        [tokenHash, userId, csrf],
      );
      user.cookies.set('VERUNE_SESSION', token);
      user.csrf = csrf;
    }
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

function summarize(records) {
  const groups = new Map();
  for (const record of records) {
    const group = groups.get(record.label) ?? { durations: [], total: 0, errors: 0 };
    group.durations.push(record.duration);
    group.total++;
    if (!record.ok) group.errors++;
    groups.set(record.label, group);
  }
  return Object.fromEntries(
    [...groups].map(([label, group]) => [
      label,
      {
        requests: group.total,
        errors: group.errors,
        errorRate: group.total ? group.errors / group.total : 0,
        p50Ms: Math.round(percentile(group.durations, 0.5)),
        p95Ms: Math.round(percentile(group.durations, 0.95)),
        p99Ms: Math.round(percentile(group.durations, 0.99)),
      },
    ]),
  );
}

async function main() {
  const base = assertLocalHttpUrl(process.env.VERUNE_LOAD_API_URL, 'VERUNE_LOAD_API_URL', '/api/v1');
  const origin = assertLocalHttpUrl(process.env.VERUNE_LOAD_WEB_ORIGIN, 'VERUNE_LOAD_WEB_ORIGIN');
  const userCount = integer('VERUNE_LOAD_USERS', 100, 1, 1000);
  const durationSeconds = integer('VERUNE_LOAD_DURATION_SECONDS', 30, 5, 7200);
  const intervalMs = integer('VERUNE_LOAD_INTERVAL_MS', 5000, 100, 60000);
  const records = [];
  const runId = `${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`;
  const users = Array.from({ length: userCount }, (_, index) => new LoadUser(index, base, origin, records));

  console.log(JSON.stringify({ phase: 'prepare', users: userCount }));
  const preparationStarted = performance.now();
  const databaseUrl = process.env.VERUNE_LOAD_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('VERUNE_LOAD_DATABASE_URL is required for disposable DB user provisioning');
  }
  await provisionUsers(users, databaseUrl, runId);
  const batchSize = Math.min(10, userCount);
  for (let offset = 0; offset < users.length; offset += batchSize) {
    await Promise.all(users.slice(offset, offset + batchSize).map(user => user.prepare(runId)));
  }
  const preparationMs = Math.round(performance.now() - preparationStarted);

  console.log(JSON.stringify({ phase: 'http', durationSeconds }));
  const deadline = performance.now() + durationSeconds * 1000;
  await Promise.all(
    users.map(async user => {
      let index = user.index;
      while (performance.now() < deadline) {
        const started = performance.now();
        await user.measuredAction(index++).catch(() => undefined);
        await delay(Math.max(0, intervalMs - (performance.now() - started)));
      }
    }),
  );

  await Promise.all(users.map(user => user.finish()));

  const http = summarize(records);
  const report = {
    status: 'passed',
    users: userCount,
    preparationMs,
    http,
  };
  const total = records.length;
  const errors = records.filter(record => !record.ok).length;
  if (!total || errors / total >= 0.01 || (http['core-read']?.p95Ms ?? 0) > 500 || (http['core-write']?.p95Ms ?? 0) > 1000) {
    report.status = 'failed';
  }
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== 'passed') process.exitCode = 1;
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.stack ?? error.message);
    process.exitCode = 1;
  });
}

module.exports = { percentile, workloadSlot, summarize };
