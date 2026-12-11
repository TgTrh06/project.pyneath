import type {
  AnonymizedPilotExportRow,
  DemoSeedResult,
  PilotEvaluation,
  PilotTelemetrySummary,
  SubmitPilotEvaluation,
} from '@pyneath/contracts';
import { mutation, request } from '../transport';

export const seedDemoWorkspace = () =>
  mutation<{ result: DemoSeedResult }>('/me/pilot/demo-seed', 'POST', {});

export const getPilotSummary = () =>
  request<{ telemetry: PilotTelemetrySummary; evaluation: PilotEvaluation | null }>('/me/pilot/summary');

export const submitPilotEvaluation = (input: SubmitPilotEvaluation) =>
  mutation<{ evaluation: PilotEvaluation }>('/me/pilot/evaluation', 'POST', input);

export const exportPilotDataset = () =>
  request<{ generatedAt: string; count: number; rows: AnonymizedPilotExportRow[] }>('/me/pilot/export');
