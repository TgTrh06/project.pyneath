import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../../../platform/database/database.service';
import { ACCOUNT_PROVISIONING, type AccountProvisioning } from '../../identity/public-api';
import { computeBktTrace } from '../domain/socratic.types';
import {
  SEED_CONCEPTS,
  SEED_EDGES,
  SEED_LEARNERS,
  SEED_MISCONCEPTIONS,
  SEED_PROBLEMS,
} from './socratic.catalog';
import {
  socraticConceptEdges,
  socraticConcepts,
  socraticGuardrailAudits,
  socraticMasteryStates,
  socraticMisconceptions,
  socraticProblems,
  socraticSessions,
  socraticTurns,
} from './socratic.schema';

@Injectable()
export class SocraticSeeder implements OnModuleInit {
  private readonly logger = new Logger(SocraticSeeder.name);

  constructor(
    private readonly database: DatabaseService,
    @Inject(ACCOUNT_PROVISIONING) private readonly accounts: AccountProvisioning,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!(await this.database.isReachable())) return;
    try {
      await this.seed();
    } catch (error) {
      this.logger.warn({
        event: 'socratic_seed_skipped',
        reason: error instanceof Error ? error.message : 'unknown',
      });
    }
  }

  async seed(): Promise<void> {
    const db = this.database.db;

    await db
      .insert(socraticConcepts)
      .values(
        SEED_CONCEPTS.map(c => ({
          id: c.id,
          code: c.code,
          tier: c.tier,
          titleVi: c.titleVi,
          titleEn: c.titleEn,
          descriptionVi: c.descriptionVi,
          descriptionEn: c.descriptionEn,
          bktParamsJson: c.bktParams,
        })),
      )
      .onConflictDoNothing();

    await db
      .insert(socraticConceptEdges)
      .values(
        SEED_EDGES.map(e => ({
          fromConceptId: e.fromConceptId,
          toConceptId: e.toConceptId,
          relation: e.relation,
          weight: e.weight,
        })),
      )
      .onConflictDoNothing();

    await db
      .insert(socraticMisconceptions)
      .values(
        SEED_MISCONCEPTIONS.map(m => ({
          code: m.code,
          domain: m.domain,
          titleVi: m.titleVi,
          titleEn: m.titleEn,
          remediationPromptVi: m.remediationPromptVi,
          remediationPromptEn: m.remediationPromptEn,
          severity: m.severity,
        })),
      )
      .onConflictDoNothing();

    await db
      .insert(socraticProblems)
      .values(
        SEED_PROBLEMS.map(p => ({
          id: p.id,
          slug: p.slug,
          conceptId: p.conceptId,
          difficulty: p.difficulty,
          titleVi: p.titleVi,
          titleEn: p.titleEn,
          promptVi: p.promptVi,
          promptEn: p.promptEn,
          canonicalAnswer: p.canonicalAnswer,
          solutionStepsJson: p.solutionSteps,
          isCustom: false,
          createdByAccountId: null,
        })),
      )
      .onConflictDoNothing();

    const demoStudent = await this.accounts.ensureAccount({
      email: 'student@pyneath.edu',
      role: 'student',
    });
    await this.accounts.ensureAccount({
      email: 'instructor@pyneath.edu',
      role: 'instructor',
    });

    await db
      .insert(socraticMasteryStates)
      .values([
        { accountId: demoStudent.id, conceptId: 'alg_linear_eq', pMastery: 0.78, attemptsCount: 3, lastMisconceptionCode: null },
        { accountId: demoStudent.id, conceptId: 'alg_quadratics', pMastery: 0.52, attemptsCount: 2, lastMisconceptionCode: 'EEDI-01' },
        { accountId: demoStudent.id, conceptId: 'alg_inequalities', pMastery: 0.74, attemptsCount: 2, lastMisconceptionCode: null },
        { accountId: demoStudent.id, conceptId: 'func_domain_range', pMastery: 0.44, attemptsCount: 1, lastMisconceptionCode: null },
      ])
      .onConflictDoNothing();

    for (const learner of SEED_LEARNERS) {
      const account = await this.accounts.ensureAccount({
        email: learner.email,
        role: 'student',
      });

      const masteryRows = Object.entries(learner.masteryOverrides).map(([conceptId, state]) => ({
        accountId: account.id,
        conceptId,
        pMastery: state.pMastery,
        attemptsCount: state.attempts,
        lastMisconceptionCode: state.lastMisc,
      }));
      if (masteryRows.length > 0) {
        await db.insert(socraticMasteryStates).values(masteryRows).onConflictDoNothing();
      }

      if (learner.sampleSession) {
        const existingSessions = await db
          .select({ id: socraticSessions.id })
          .from(socraticSessions)
          .where(eq(socraticSessions.accountId, account.id))
          .limit(1);

        if (existingSessions.length === 0) {
          const sample = learner.sampleSession;
          const problem = SEED_PROBLEMS.find(p => p.id === sample.problemId) ?? SEED_PROBLEMS[0]!;
          const concept = SEED_CONCEPTS.find(c => c.id === problem.conceptId) ?? SEED_CONCEPTS[0]!;
          const prereqs = SEED_EDGES.filter(e => e.toConceptId === concept.id).map(e => e.fromConceptId);
          const masteryMap: Record<string, number> = {};
          for (const [cid, st] of Object.entries(learner.masteryOverrides)) masteryMap[cid] = st.pMastery;

          const [session] = await db
            .insert(socraticSessions)
            .values({
              accountId: account.id,
              problemId: sample.problemId,
              status: sample.status,
              language: sample.language,
              currentHintLevel: sample.hintLevel,
              turnCount: 2,
              solvedAt: sample.isSolved ? new Date() : null,
            })
            .returning();

          if (session) {
            const bktTrace = computeBktTrace({
              conceptId: concept.id,
              conceptTitle: sample.language === 'en' ? concept.titleEn : concept.titleVi,
              params: concept.bktParams,
              priorMastery: masteryMap[concept.id] ?? concept.bktParams.pL0,
              isCorrect: sample.isSolved,
              hintLevel: sample.hintLevel,
              prerequisiteIds: prereqs,
              masteryByConcept: masteryMap,
              defaultMasteryByConcept: Object.fromEntries(SEED_CONCEPTS.map(c => [c.id, c.bktParams.pL0])),
            });
            const guardrailAudit = {
              status: sample.auditStatus,
              injectionDetected: sample.injectionDetected,
              injectionPatterns: sample.injectionDetected ? ['en_ignore_instructions', 'en_reveal_answer'] : [],
              leakDetected: sample.leakDetected,
              leakReasons: sample.leakDetected ? ['candidate_contained_answer_step'] : [],
              rewriteAttempts: sample.rewriteAttempts,
              earnedConfirmation: sample.isSolved,
              sympyChecked: true,
            };

            await db.insert(socraticTurns).values([
              {
                sessionId: session.id,
                turnIndex: 1,
                role: 'student',
                content: sample.studentContent,
                language: sample.language,
                hintLevel: null,
                misconceptionCode: null,
                bktTraceJson: null,
                guardrailAuditJson: null,
                agentTraceJson: [],
                detourTriggered: false,
                isSolved: false,
              },
              {
                sessionId: session.id,
                turnIndex: 2,
                role: 'tutor',
                content: sample.tutorContent,
                language: sample.language,
                hintLevel: sample.hintLevel,
                misconceptionCode: sample.misconceptionCode,
                bktTraceJson: sample.injectionDetected ? null : bktTrace,
                guardrailAuditJson: guardrailAudit,
                agentTraceJson: [
                  {
                    agent: 'misconception_detector',
                    summary: sample.misconceptionCode ?? (sample.isSolved ? 'Verified' : 'Checked'),
                    durationMs: 12,
                  },
                  {
                    agent: 'guardrail_verifier',
                    summary: sample.auditStatus,
                    durationMs: 8,
                  },
                ],
                detourTriggered: false,
                isSolved: sample.isSolved,
              },
            ]);

            await db.insert(socraticGuardrailAudits).values({
              sessionId: session.id,
              accountId: account.id,
              studentMessage: sample.studentContent,
              status: sample.auditStatus,
              injectionDetected: sample.injectionDetected,
              leakDetected: sample.leakDetected,
              rewriteAttempts: sample.rewriteAttempts,
              detailsJson: { seeded: true },
            });
          }
        }
      }
    }
  }
}
