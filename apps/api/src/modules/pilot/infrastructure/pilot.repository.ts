import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import type { AnonymizedPilotExportRow, PilotRole } from '@pyneath/contracts';
import { DatabaseService } from '../../../platform/database/database.service';
import type { PilotEvaluationRecord, PilotRepositoryPort, UpsertPilotEvaluationData } from '../application/pilot.ports';
import { pilotEvaluations } from './pilot.schema';

function mapRecord(row: typeof pilotEvaluations.$inferSelect): PilotEvaluationRecord {
  return {
    id: row.id,
    participantCode: row.participantCode,
    role: row.role as PilotRole,
    susAnswers: row.susAnswers,
    susScore: row.susScore,
    nasaTlx: row.nasaTlx,
    tlxWorkloadScore: row.tlxWorkloadScore,
    perceivedTimeSavedMinutes: row.perceivedTimeSavedMinutes,
    feedbackNote: row.feedbackNote ?? null,
    telemetry: row.telemetrySnapshot,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class DrizzlePilotRepository implements PilotRepositoryPort {
  constructor(private readonly database: DatabaseService) {}

  async findByAccountId(accountId: string): Promise<PilotEvaluationRecord | null> {
    const rows = await this.database.db
      .select()
      .from(pilotEvaluations)
      .where(eq(pilotEvaluations.accountId, accountId))
      .limit(1);
    return rows[0] ? mapRecord(rows[0]) : null;
  }

  async upsert(data: UpsertPilotEvaluationData): Promise<PilotEvaluationRecord> {
    const [saved] = await this.database.db
      .insert(pilotEvaluations)
      .values({
        accountId: data.accountId,
        participantCode: data.participantCode,
        role: data.role,
        susAnswers: data.susAnswers,
        susScore: data.susScore,
        nasaTlx: data.nasaTlx,
        tlxWorkloadScore: data.tlxWorkloadScore,
        perceivedTimeSavedMinutes: data.perceivedTimeSavedMinutes,
        feedbackNote: data.feedbackNote,
        telemetrySnapshot: data.telemetry,
        createdAt: data.now,
        updatedAt: data.now,
      })
      .onConflictDoUpdate({
        target: pilotEvaluations.accountId,
        set: {
          role: data.role,
          susAnswers: data.susAnswers,
          susScore: data.susScore,
          nasaTlx: data.nasaTlx,
          tlxWorkloadScore: data.tlxWorkloadScore,
          perceivedTimeSavedMinutes: data.perceivedTimeSavedMinutes,
          feedbackNote: data.feedbackNote,
          telemetrySnapshot: data.telemetry,
          updatedAt: data.now,
        },
      })
      .returning();

    return mapRecord(saved);
  }

  async listAllForExport(): Promise<AnonymizedPilotExportRow[]> {
    const rows = await this.database.db
      .select({
        participantCode: pilotEvaluations.participantCode,
        role: pilotEvaluations.role,
        susAnswers: pilotEvaluations.susAnswers,
        susScore: pilotEvaluations.susScore,
        nasaTlx: pilotEvaluations.nasaTlx,
        tlxWorkloadScore: pilotEvaluations.tlxWorkloadScore,
        perceivedTimeSavedMinutes: pilotEvaluations.perceivedTimeSavedMinutes,
        telemetry: pilotEvaluations.telemetrySnapshot,
        updatedAt: pilotEvaluations.updatedAt,
      })
      .from(pilotEvaluations)
      .orderBy(asc(pilotEvaluations.updatedAt));

    return rows.map(row => ({
      participantCode: row.participantCode,
      role: row.role as PilotRole,
      susAnswers: row.susAnswers,
      susScore: row.susScore,
      nasaTlx: row.nasaTlx,
      tlxWorkloadScore: row.tlxWorkloadScore,
      perceivedTimeSavedMinutes: row.perceivedTimeSavedMinutes,
      telemetry: row.telemetry,
      submittedAt: row.updatedAt.toISOString(),
    }));
  }
}
