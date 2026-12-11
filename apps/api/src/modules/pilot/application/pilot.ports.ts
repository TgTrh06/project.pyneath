import type {
  AnonymizedPilotExportRow,
  DemoSeedResult,
  NasaTlxRaw,
  PilotEvaluation,
  PilotRole,
  PilotTelemetrySummary,
  SubmitPilotEvaluation,
} from '@pyneath/contracts';

export const PILOT_ACCESS = Symbol('PILOT_ACCESS');
export const PILOT_REPOSITORY = Symbol('PILOT_REPOSITORY');

export interface PilotEvaluationRecord {
  id: string;
  participantCode: string;
  role: PilotRole;
  susAnswers: number[];
  susScore: number;
  nasaTlx: NasaTlxRaw;
  tlxWorkloadScore: number;
  perceivedTimeSavedMinutes: number;
  feedbackNote: string | null;
  telemetry: PilotTelemetrySummary;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertPilotEvaluationData {
  accountId: string;
  participantCode: string;
  role: PilotRole;
  susAnswers: number[];
  susScore: number;
  nasaTlx: NasaTlxRaw;
  tlxWorkloadScore: number;
  perceivedTimeSavedMinutes: number;
  feedbackNote: string | null;
  telemetry: PilotTelemetrySummary;
  now: Date;
}

export interface PilotRepositoryPort {
  findByAccountId(accountId: string): Promise<PilotEvaluationRecord | null>;
  upsert(data: UpsertPilotEvaluationData): Promise<PilotEvaluationRecord>;
  listAllForExport(): Promise<AnonymizedPilotExportRow[]>;
}

export interface PilotAccess {
  seedDemoWorkspace(accountId: string): Promise<DemoSeedResult>;
  getSummary(accountId: string): Promise<{
    telemetry: PilotTelemetrySummary;
    evaluation: PilotEvaluation | null;
  }>;
  submitEvaluation(accountId: string, input: SubmitPilotEvaluation): Promise<PilotEvaluation>;
  exportAnonymizedDataset(): Promise<{
    generatedAt: string;
    count: number;
    rows: AnonymizedPilotExportRow[];
  }>;
}
