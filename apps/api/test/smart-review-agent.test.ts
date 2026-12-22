import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { HttpReconciliationAgentClient } from '../src/modules/reconciliation/infrastructure/agent-client';
import { readApiConfig } from '../src/platform/config/api-config';
import type { EvaluateBundleInput } from '../src/modules/reconciliation/application/reconciliation.ports';

for (const mode of ['error', 'incomplete', 'false-string']) test(`authoritative review refuses ${mode} Agent response instead of returning local success`, async t => {
  const server = createServer((_request, response) => {
    response.writeHead(mode === 'error' ? 503 : 200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(mode === 'false-string' ? { recommendedStatus: 'proposed_approval', overallStatus: 'matched', riskLevel: 'low', threeWaySummary: { poMatched: true, grnMatched: true, withinTolerance: true, invoiceTotalVnd: 1 }, discrepancies: [{ code: 'TOTAL_AMOUNT_MISMATCH', field: 'totalVnd', withinTolerance: 'false' }], fraudFindings: [], semanticMatches: [] } : mode === 'incomplete' ? { recommendedStatus: 'proposed_approval', overallStatus: 'matched', threeWaySummary: {}, discrepancies: [], fraudFindings: [], semanticMatches: [] } : {}));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const address = server.address() as { port: number };
  const client = new HttpReconciliationAgentClient(readApiConfig({ API_AGENT_SERVICE_URL: `http://127.0.0.1:${address.port}`, API_AGENT_TIMEOUT_MS: '500' }));
  await assert.rejects(client.evaluateBundle({ requireAuthoritativeEvaluation: true, documents: [] } as unknown as EvaluateBundleInput), error => (error as {getStatus():number}).getStatus() === 503);
});


test('authoritative review accepts the native Python summary aliases and derives tolerance only from boolean discrepancies', async t => {
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ recommendedStatus: 'proposed_approval', overallStatus: 'matched', riskLevel: 'low', threeWaySummary: { poMatched: true, grnMatched: true, invoiceTotalVnd: 110000, deltaTotalVnd: 0, totalInvoiceLines: 1 }, discrepancies: [], fraudFindings: [], semanticMatches: [] }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const client = new HttpReconciliationAgentClient(readApiConfig({ API_AGENT_SERVICE_URL: `http://127.0.0.1:${(server.address() as {port:number}).port}` }));
  const result = await client.evaluateBundle({ requireAuthoritativeEvaluation: true, documents: [] } as unknown as EvaluateBundleInput);
  assert.equal(result.threeWaySummary.withinTolerance, true); assert.equal(result.threeWaySummary.totalLinesCount, 1);
});
