import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Controller, Get, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ModulesContainer } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { gzipSync } from 'node:zlib';
import { AppModule } from '../src/app.module';
import { API_CONFIG, readApiConfig } from '../src/platform/config/api-config';
import { DatabaseService } from '../src/platform/database/database.service';
import { configureHttp } from '../src/platform/http/configure-http';
import { Public } from '../src/platform/security/public.decorator';

@Controller('test-only')
class ProbeController {
  @Get('protected')
  protected() { return { shouldNeverReach: true }; }
  @Post('protected')
  mutation() { return { shouldNeverReach: true }; }
  @Public()
  @Get('failure')
  failure() { throw new Error('private-database-url-and-password'); }
}

test('application composition, HTTP foundation and fail-closed access', async t => {
  const config = readApiConfig({});
  const module = await Test.createTestingModule({ imports: [AppModule], controllers: [ProbeController] })
    .overrideProvider(API_CONFIG).useValue(config).compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: false, bodyParser: false });
  configureHttp(app, config);
  await app.init();
  t.after(() => app.close());
  const server = app.getHttpServer();

  await t.test('target core modules compose and removed routes stay absent', async () => {
    const expected = ['Identity', 'Preferences', 'Expenses'].map(name => `${name}Module`);
    const names = [...app.get(ModulesContainer).values()].map(m => m.metatype.name);
    for (const name of expected) assert.ok(names.includes(name), `${name} missing`);
    for (const absent of ['ReconciliationModule', 'SocraticModule', 'PrivacyModule', 'ProfileModule']) {
      assert.ok(!names.includes(absent), `${absent} should be removed`);
    }
    for (const route of [
      '/api/v1/reconciliation/bundles',
      '/api/v1/features',
      '/api/v1/camps',
      '/api/v1/me/pacts',
    ]) {
      const response = await request(server).get(route).expect(404);
      assert.equal(response.body.code, 'NOT_FOUND');
    }
    await request(server).post('/api/v1/auth/register').send({}).expect(404);
    await request(server).get('/api/v1/auth/session').expect(503);
  });

  await t.test('liveness works without DB and readiness reports unavailable truthfully', async () => {
    const response = await request(server).get('/health/live').expect(200);
    assert.equal(response.body.stage, 'core');
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.equal(response.headers['x-content-type-options'], 'nosniff');
    assert.match(response.headers['x-request-id'], /^[0-9a-f-]{36}$/);
    const notReady = await request(server).get('/health/ready').expect(503);
    assert.equal(notReady.body.code, 'SERVICE_UNAVAILABLE');
    assert.equal(notReady.body.requestId, notReady.headers['x-request-id']);
  });

  await t.test('private routes reject absent or forged credentials', async () => {
    for (const headers of [
      {},
      { Authorization: 'Bearer fabricated', Cookie: 'VERUNE_SESSION=fabricated', 'X-User-ID': 'owner' },
    ]) {
      const response = await request(server).get('/test-only/protected').set(headers).expect(401);
      assert.equal(response.body.code, 'UNAUTHENTICATED');
      assert.ok(!JSON.stringify(response.body).includes('shouldNeverReach'));
    }
    await request(server).post('/test-only/protected').send({ userId: 'owner' }).expect(401);
    await request(server).get('/api/v1/expenses').expect(401);
    await request(server).get('/api/v1/vendors').expect(401);
    await request(server).get('/api/v1/audit-events').expect(401);
    await request(server).get('/api/v1/me/preferences').expect(401);
    await request(server).get('/api/v1/admin/users').expect(401);
  });

  await t.test('malformed and oversized JSON (>256kb) use safe error envelopes', async () => {
    const invalid = await request(server)
      .post('/test-only/protected')
      .set('Content-Type', 'application/json')
      .send('{"secret":')
      .expect(400);
    assert.equal(invalid.body.code, 'VALIDATION_FAILED');
    assert.ok(!JSON.stringify(invalid.body).includes('secret'));
    await request(server).post('/test-only/protected').send({ content: 'x'.repeat(280000) }).expect(413);
  });

  await t.test('unexpected errors redact private exception details', async () => {
    const response = await request(server).get('/test-only/failure').expect(500);
    assert.equal(response.body.code, 'INTERNAL_ERROR');
    assert.ok(!JSON.stringify(response.body).includes('private-database'));
  });

  await t.test('compressed JSON is rejected safely and leaves the API available', async () => {
    for (const encoding of ['gzip', 'deflate', 'br']) {
      const result = await request(server)
        .post('/test-only/protected')
        .set('Content-Type', 'application/json')
        .set('Content-Encoding', encoding)
        .send(gzipSync('{"private":"text"}'))
        .expect(415);
      assert.equal(result.body.code, 'UNSUPPORTED_MEDIA_TYPE');
      assert.ok(!JSON.stringify(result.body).includes('private'));
      await request(server).get('/health/live').expect(200);
    }
  });

  await t.test('all browser command preflights permit method, CSRF and idempotency headers', async () => {
    for (const [path, method] of [
      ['/api/v1/me/preferences', 'PATCH'],
      ['/api/v1/expenses', 'POST'],
      ['/api/v1/expenses/00000000-0000-4000-8000-000000000001/decision', 'POST'],
    ]) {
      const result = await request(server)
        .options(path)
        .set('Origin', config.API_WEB_ORIGIN)
        .set('Access-Control-Request-Method', method)
        .set('Access-Control-Request-Headers', 'content-type,x-xsrf-token,idempotency-key')
        .expect(204);
      assert.ok(result.headers['access-control-allow-methods'].split(',').includes(method));
      const headers = result.headers['access-control-allow-headers'].toLowerCase().split(',');
      for (const header of ['content-type', 'x-xsrf-token', 'idempotency-key']) assert.ok(headers.includes(header));
      assert.equal(result.headers['access-control-allow-credentials'], 'true');
      const denied = await request(server)
        .options(path)
        .set('Origin', 'https://other.example')
        .set('Access-Control-Request-Method', method)
        .expect(204);
      assert.notEqual(denied.headers['access-control-allow-origin'], 'https://other.example');
    }
  });

  await t.test('CORS uses the configured origin and does not reflect arbitrary origins', async () => {
    const allowed = await request(server)
      .options('/health/live')
      .set('Origin', config.API_WEB_ORIGIN)
      .set('Access-Control-Request-Method', 'GET')
      .expect(204);
    assert.equal(allowed.headers['access-control-allow-origin'], config.API_WEB_ORIGIN);
    const denied = await request(server).get('/health/live').set('Origin', 'https://other.example').expect(200);
    assert.notEqual(denied.headers['access-control-allow-origin'], 'https://other.example');
  });
});

test('readiness success reports connectivity only with an injected reachable database', async t => {
  const config = readApiConfig({});
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(API_CONFIG).useValue(config)
    .overrideProvider(DatabaseService).useValue({ isReachable: async () => true }).compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: false, bodyParser: false });
  configureHttp(app, config);
  await app.init();
  t.after(() => app.close());
  await request(app.getHttpServer()).get('/health/ready').expect(200, {
    status: 'UP', service: 'core-api', stage: 'core', checks: { database: 'UP' },
  });
});
