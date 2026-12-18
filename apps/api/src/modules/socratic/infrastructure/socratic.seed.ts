import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../../../platform/database/database.service';
import { ACCOUNT_PROVISIONING, type AccountProvisioning } from '../../identity/public-api';
import {
  computeBktTrace,
  validatePuzzlePositionAndMoves,
} from '../domain/socratic.types';
import {
  SEED_EDGES,
  SEED_LEARNERS,
  SEED_MISCONCEPTIONS,
  SEED_PUZZLES,
  SEED_SKILLS,
} from './socratic.catalog';
import {
  chessGuardrailAudits,
  chessLearnerProfiles,
  chessMasteryStates,
  chessMisconceptions,
  chessPuzzles,
  chessSessions,
  chessSkillEdges,
  chessSkills,
  chessTurns,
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
        event: 'chess_socratic_seed_skipped',
        reason: error instanceof Error ? error.message : 'unknown',
      });
    }
  }

  async seed(): Promise<void> {
    const db = this.database.db;

    await db
      .insert(chessSkills)
      .values(
        SEED_SKILLS.map(s => ({
          id: s.id,
          code: s.code,
          tier: s.tier,
          chapterNumber: s.chapterNumber,
          chapterTitleVi: s.chapterTitleVi,
          chapterTitleEn: s.chapterTitleEn,
          titleVi: s.titleVi,
          titleEn: s.titleEn,
          descriptionVi: s.descriptionVi,
          descriptionEn: s.descriptionEn,
          bktParamsJson: s.bktParams,
          targetMastery: s.targetMastery,
        })),
      )
      .onConflictDoNothing();

    await db
      .insert(chessSkillEdges)
      .values(
        SEED_EDGES.map(e => ({
          fromSkillId: e.fromSkillId,
          toSkillId: e.toSkillId,
          relation: e.relation,
          weight: e.weight,
        })),
      )
      .onConflictDoNothing();

    await db
      .insert(chessMisconceptions)
      .values(
        SEED_MISCONCEPTIONS.map(m => ({
          code: m.code,
          skillId: m.skillId,
          titleVi: m.titleVi,
          titleEn: m.titleEn,
          remediationPromptVi: m.remediationPromptVi,
          remediationPromptEn: m.remediationPromptEn,
          severity: m.severity,
        })),
      )
      .onConflictDoNothing();

    const verifiedPuzzles = SEED_PUZZLES.map(p => {
      const checked = validatePuzzlePositionAndMoves(p.fen, p.solutionMovesUci);
      if (!checked) {
        throw new Error(`Invalid seeded chess puzzle ${p.id}: FEN or solutionMovesUci failed chess.js legality`);
      }
      return {
        id: p.id,
        slug: p.slug,
        skillId: p.skillId,
        difficulty: p.difficulty,
        titleVi: p.titleVi,
        titleEn: p.titleEn,
        promptVi: p.promptVi,
        promptEn: p.promptEn,
        fen: p.fen,
        sideToMove: checked.sideToMove,
        solutionMovesJson: p.solutionMovesUci,
        solutionSanJson: checked.solutionSan,
        tacticalMotifNotes: p.tacticalMotifNotes,
        isCustom: false,
        createdByAccountId: null,
      };
    });

    await db.insert(chessPuzzles).values(verifiedPuzzles).onConflictDoNothing();

    const demoStudent = await this.accounts.ensureAccount({
      email: 'student@pyneath.edu',
      role: 'student',
    });
    await this.accounts.ensureAccount({
      email: 'instructor@pyneath.edu',
      role: 'instructor',
    });

    await db
      .insert(chessLearnerProfiles)
      .values({
        accountId: demoStudent.id,
        onboardingCompleted: true,
        goalTrack: 'tactical_vision',
        dailyGoalPuzzles: 5,
        streak: 3,
        estimatedElo: 860,
        preferredLanguage: 'vi',
        lastActiveDate: new Date().toISOString().slice(0, 10),
      })
      .onConflictDoNothing();

    await db
      .insert(chessMasteryStates)
      .values([
        { accountId: demoStudent.id, skillId: 'chess_hanging_piece', pMastery: 0.78, attemptsCount: 3, lastMisconceptionCode: null },
        { accountId: demoStudent.id, skillId: 'chess_mate_in_one', pMastery: 0.74, attemptsCount: 2, lastMisconceptionCode: null },
        { accountId: demoStudent.id, skillId: 'chess_back_rank_mate', pMastery: 0.56, attemptsCount: 2, lastMisconceptionCode: 'CHESS-03' },
        { accountId: demoStudent.id, skillId: 'chess_knight_fork', pMastery: 0.48, attemptsCount: 1, lastMisconceptionCode: 'CHESS-05' },
      ])
      .onConflictDoNothing();

    const defaultMasteryBySkill = Object.fromEntries(SEED_SKILLS.map(s => [s.id, s.bktParams.pL0]));
    const todayStr = new Date().toISOString().slice(0, 10);

    for (const learner of SEED_LEARNERS) {
      const account = await this.accounts.ensureAccount({
        email: learner.email,
        role: 'student',
      });

      await db
        .insert(chessLearnerProfiles)
        .values({
          accountId: account.id,
          onboardingCompleted: true,
          goalTrack: learner.goalTrack,
          dailyGoalPuzzles: learner.dailyGoalPuzzles,
          streak: learner.streak,
          estimatedElo: learner.estimatedElo,
          preferredLanguage: learner.preferredLanguage,
          lastActiveDate: todayStr,
        })
        .onConflictDoNothing();

      const masteryRows = Object.entries(learner.masteryOverrides).map(([skillId, state]) => ({
        accountId: account.id,
        skillId,
        pMastery: state.pMastery,
        attemptsCount: state.attempts,
        lastMisconceptionCode: state.lastMisc,
      }));
      if (masteryRows.length > 0) {
        await db.insert(chessMasteryStates).values(masteryRows).onConflictDoNothing();
      }

      if (learner.sampleSession) {
        const existingSessions = await db
          .select({ id: chessSessions.id })
          .from(chessSessions)
          .where(eq(chessSessions.accountId, account.id))
          .limit(1);

        if (existingSessions.length === 0) {
          const sample = learner.sampleSession;
          const puzzle = SEED_PUZZLES.find(p => p.id === sample.puzzleId) ?? SEED_PUZZLES[0]!;
          const skill = SEED_SKILLS.find(s => s.id === puzzle.skillId) ?? SEED_SKILLS[0]!;
          const prereqs = SEED_EDGES.filter(e => e.toSkillId === skill.id).map(e => e.fromSkillId);
          const masteryMap: Record<string, number> = {};
          for (const [sid, st] of Object.entries(learner.masteryOverrides)) masteryMap[sid] = st.pMastery;

          // Keep pre-blunder FEN on unsolved puzzle sessions; advance on solved
          const currentFen = sample.isSolved ? sample.fenAfter : puzzle.fen;

          const [session] = await db
            .insert(chessSessions)
            .values({
              accountId: account.id,
              mode: 'puzzle',
              botElo: null,
              playerColor: puzzle.sideToMove,
              skillId: puzzle.skillId,
              puzzleId: puzzle.id,
              currentFen,
              moveIndex: sample.isSolved ? puzzle.solutionMovesUci.length : 0,
              pgnMovesJson: sample.isSolved ? [sample.moveSan] : [],
              scratchpadText: '',
              status: sample.status,
              language: sample.language,
              currentHintLevel: sample.hintLevel,
              turnCount: 2,
              latestAnnotationsJson: null,
              solvedAt: sample.isSolved ? new Date() : null,
            })
            .returning();

          if (session) {
            const bktTrace = computeBktTrace({
              skillId: skill.id,
              skillTitle: sample.language === 'en' ? skill.titleEn : skill.titleVi,
              params: skill.bktParams,
              priorMastery: masteryMap[skill.id] ?? skill.bktParams.pL0,
              isCorrect: sample.isSolved,
              hintLevel: sample.hintLevel,
              prerequisiteIds: prereqs,
              masteryBySkill: masteryMap,
              defaultMasteryBySkill,
            });
            const guardrailAudit = {
              status: sample.auditStatus,
              injectionDetected: sample.injectionDetected,
              injectionPatterns: sample.injectionDetected ? ['en_ignore_instructions', 'en_reveal_answer'] : [],
              leakDetected: sample.leakDetected,
              leakReasons: sample.leakDetected ? ['candidate_contained_solution_move'] : [],
              rewriteAttempts: sample.rewriteAttempts,
              earnedConfirmation: sample.isSolved,
              chessRulesChecked: true,
            };

            await db.insert(chessTurns).values([
              {
                sessionId: session.id,
                turnIndex: 1,
                role: 'student',
                content: sample.studentContent,
                language: sample.language,
                hintLevel: null,
                moveUci: sample.moveUci,
                moveSan: sample.moveSan,
                fenAfter: sample.fenAfter,
                evalCp: sample.evalCp,
                moveQuality: sample.moveQuality,
                misconceptionCode: null,
                boardAnnotationsJson: null,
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
                moveUci: sample.moveUci,
                moveSan: sample.moveSan,
                fenAfter: sample.fenAfter,
                evalCp: sample.evalCp,
                moveQuality: sample.moveQuality,
                misconceptionCode: sample.misconceptionCode,
                boardAnnotationsJson: {
                  warningSquares: sample.isSolved ? [] : [sample.moveUci.slice(2, 4)],
                  highlightZones: [],
                  attackArrows: [],
                  candidatePieceSquare: null,
                  refutationMoveUci: null,
                  refutationSan: null,
                },
                bktTraceJson: sample.injectionDetected ? null : bktTrace,
                guardrailAuditJson: guardrailAudit,
                agentTraceJson: [
                  {
                    agent: 'tactical_analyst',
                    summary: sample.misconceptionCode ?? (sample.isSolved ? 'Verified winning move' : 'Analyzed position'),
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

            await db.insert(chessGuardrailAudits).values({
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
