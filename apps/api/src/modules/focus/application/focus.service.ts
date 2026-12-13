import { BusinessError } from '../../../shared/kernel/business-error';
import type { Clock } from '../../../shared/kernel/clock';
import type { TransactionContext, UnitOfWork } from '../../../shared/kernel/unit-of-work';
import type { Analytics } from '../../analytics/public-api';
import type { SeedAccess } from '../../seed/public-api';
import { ActiveSessionCollision, nextPresence, type CheckoutInput, type FocusSession, type FocusSnapshot, type Presence, type SoloInput, type StudyStepInput } from '../domain/focus';
import type { FocusAccess, FocusEvents, FocusRepository } from './focus.ports';

export class FocusService implements FocusAccess {
  exportSessions(accountId: string) {
    return this.repository.exportSessions(accountId);
  }

  exportStudySteps(accountId: string) {
    return this.repository.exportStudySteps(accountId);
  }

  async studyDashboard(accountId: string, timezone: string, offset: number, periodDays: 7 | 30 = 7) {
    const now = this.clock.now();
    const [counts, rows, openSeed, unrecordedSessions, timeline] = await Promise.all([
      this.repository.studyCounts(accountId, timezone, now),
      this.repository.studySteps(accountId, offset),
      this.seeds.get(accountId),
      this.repository.unrecordedSoloSessions(accountId),
      this.repository.studyTimeline(accountId, timezone, now, periodDays * 2),
    ]);
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
    const part = (type: string) => Number(parts.find(value => value.type === type)?.value);
    const todayDate = new Date(Date.UTC(part('year'), part('month') - 1, part('day')));
    const byDate = new Map(timeline.map(day => [day.date, day]));
    const days = Array.from({ length: periodDays * 2 }, (_, index) => {
      const date = new Date(todayDate.getTime() - (periodDays * 2 - index - 1) * 86400000).toISOString().slice(0, 10);
      return byDate.get(date) ?? { date, completed: 0, partial: 0, notStarted: 0, soloSessions: 0 };
    });
    return {
      ...counts,
      timezone,
      steps: rows.slice(0, 10),
      hasMore: rows.length > 10,
      openSeed,
      unrecordedSessions,
      progress: { periodDays, today: todayDate.toISOString().slice(0, 10), days },
    };
  }

  async recordStudyStep(sessionId: string, accountId: string, input: StudyStepInput & { openSeed?: string | null }) {
    return this.transactions.run(async context => {
      const session = await this.repository.find(sessionId, context, true);
      const mine = await this.repository.participant(sessionId, accountId, context, true);
      if (!session || session.kind !== 'solo' || !mine) throw new BusinessError('NOT_FOUND');
      if (session.status === 'active' && session.endsAt > this.clock.now()) throw new BusinessError('STATE_CONFLICT');
      const { openSeed, ...step } = input;
      const alreadyRecorded = await this.repository.hasStudyStep(sessionId, accountId, context);
      if (alreadyRecorded && openSeed !== undefined) {
        const currentSeed = await this.seeds.get(accountId, context);
        if ((currentSeed?.text ?? null) !== openSeed) throw new BusinessError('STATE_CONFLICT');
      }
      const saved = await this.repository.saveStudyStep(sessionId, accountId, step, this.clock.now(), context);
      // A replay of the original recording must not overwrite a newer context handover note.
      if (!alreadyRecorded && openSeed === null) await this.seeds.remove(accountId, context);
      else if (!alreadyRecorded && openSeed != null) await this.seeds.upsert(accountId, { text: openSeed, sourceSessionId: sessionId }, context);
      return saved;
    });
  }

  readonly changes;
  readonly presenceChanges;

  constructor(
    private readonly repository: FocusRepository,
    private readonly transactions: UnitOfWork,
    private readonly seeds: SeedAccess,
    private readonly analytics: Analytics,
    private readonly clock: Clock,
    private readonly events: FocusEvents,
  ) {
    this.changes = { subscribe: events.changes.subscribe.bind(events.changes) };
    this.presenceChanges = { subscribe: events.presenceChanges.subscribe.bind(events.presenceChanges) };
  }

  async startSolo(accountId: string, input: SoloInput, requestKey: string) {
    const existing = await this.repository.byRequest(accountId, requestKey);
    if (existing) return this.snapshot(existing.id, accountId);
    const now = this.clock.now();
    const endsAt = new Date(now.getTime() + input.durationMinutes * 60000);
    let id: string;
    try {
      id = await this.transactions.run(async context => {
        const session = await this.repository.create(
          { kind: 'solo', startedByAccountId: accountId, durationMinutes: input.durationMinutes, startedAt: now, endsAt, requestKey },
          context,
        );
        await this.repository.addParticipant(session.id, accountId, context, input.intention);
        return session.id;
      });
    } catch (error) {
      if (!(error instanceof ActiveSessionCollision)) throw error;
      const winner = await this.repository.byRequest(accountId, requestKey);
      if (winner) return this.snapshot(winner.id, accountId);
      throw new BusinessError('STATE_CONFLICT');
    }
    await this.analytics.record(accountId, 'solo_session_started', id, { durationMinutes: input.durationMinutes });
    this.events.changes.next(id);
    return this.snapshot(id, accountId);
  }

  async active(accountId: string) {
    const row = await this.repository.activeSlot(accountId);
    if (!row) return null;
    let session: FocusSnapshot;
    try {
      session = await this.snapshot(row.sessionId, accountId);
    } catch (error) {
      if (error instanceof BusinessError && error.code === 'NOT_FOUND') return null;
      throw error;
    }
    return session.status === 'active' && session.participants.some(person => person.accountId === accountId && person.presence !== 'checked_out')
      ? session
      : null;
  }

  async snapshot(sessionId: string, accountId: string): Promise<FocusSnapshot> {
    const hint = await this.repository.find(sessionId);
    if (!hint) throw new BusinessError('NOT_FOUND');
    await this.reconcile(hint);
    return this.transactions.run(async context => {
      const session = await this.repository.find(sessionId, context);
      if (!session) throw new BusinessError('NOT_FOUND');
      const mine = await this.repository.participant(sessionId, accountId, context);
      if (!mine) throw new BusinessError('NOT_FOUND');
      const participants = await this.repository.participantViews(sessionId, context);
      return {
        id: session.id,
        kind: 'solo',
        status: session.status,
        startedAt: session.startedAt,
        endsAt: session.endsAt,
        serverNow: this.clock.now(),
        intention: mine.intention,
        participants,
      };
    }, { isolationLevel: 'repeatable read' });
  }

  async checkout(sessionId: string, accountId: string, input: CheckoutInput) {
    const hint = await this.repository.find(sessionId);
    if (!hint) throw new BusinessError('NOT_FOUND');
    const result = await this.transactions.run(async context => {
      const current = await this.repository.find(sessionId, context, true);
      if (!current) throw new BusinessError('NOT_FOUND');
      const mine = await this.repository.participant(sessionId, accountId, context, true);
      if (!mine) throw new BusinessError('NOT_FOUND');
      if (mine.presence === 'checked_out' || current.status !== 'active') return { changed: false, finished: false };
      const now = this.clock.now();
      if (current.endsAt <= now) {
        await this.repository.complete(sessionId, now, context, 'expired');
        await this.repository.stopParticipants(sessionId, now, context);
        if (input.studyStep) {
          await this.repository.saveStudyStep(sessionId, accountId, input.studyStep, now, context);
          if (input.openSeed === null) await this.seeds.remove(accountId, context);
          else if (input.openSeed !== undefined) await this.seeds.upsert(accountId, { text: input.openSeed, sourceSessionId: sessionId }, context);
        }
        return { changed: false, finished: true };
      }
      await this.repository.checkOutParticipant(mine.id, input.outcome, now, context);
      if (input.studyStep) await this.repository.saveStudyStep(sessionId, accountId, input.studyStep, now, context);
      if (input.openSeed === null) await this.seeds.remove(accountId, context);
      else if (input.openSeed !== undefined) await this.seeds.upsert(accountId, { text: input.openSeed, sourceSessionId: sessionId }, context);
      const remaining = await this.repository.hasRemaining(sessionId, context);
      let finished = false;
      if (!remaining) {
        finished = await this.repository.complete(sessionId, now, context, 'active');
      }
      return { changed: true, finished };
    });
    if (result.changed) await this.analytics.record(accountId, 'session_checked_out', sessionId, { outcome: input.outcome });
    if (result.changed || result.finished) this.events.changes.next(sessionId);
    return this.snapshot(sessionId, accountId);
  }

  setPresence(sessionId: string, accountId: string, presence: Presence) {
    return this.updatePresence(sessionId, accountId, presence, false);
  }

  markConnected(sessionId: string, accountId: string) {
    return this.updatePresence(sessionId, accountId, 'active', true);
  }

  private async updatePresence(sessionId: string, accountId: string, presence: Presence, preserveBreak: boolean) {
    const hint = await this.repository.find(sessionId);
    if (!hint) throw new BusinessError('NOT_FOUND');
    const result = await this.transactions.run(async context => {
      const session = await this.repository.find(sessionId, context, true);
      if (!session) throw new BusinessError('NOT_FOUND');
      const participant = await this.repository.participant(sessionId, accountId, context, true);
      if (!participant) throw new BusinessError('NOT_FOUND');
      const now = this.clock.now();
      if (session.status === 'active' && session.endsAt <= now) {
        await this.repository.complete(sessionId, now, context, 'expired');
        await this.repository.stopParticipants(sessionId, now, context);
        return { changed: false, finished: true, presence: null };
      }
      if (session.status !== 'active' || participant.presence === 'checked_out') {
        if (preserveBreak) return { changed: false, finished: false, presence: null };
        throw new BusinessError('STATE_CONFLICT');
      }
      const next = nextPresence(participant.presence, presence, preserveBreak);
      if (participant.presence === next) return { changed: false, finished: false, presence: null };
      await this.repository.setPresence(participant.id, next, context);
      return { changed: true, finished: false, presence: next };
    });
    if (result.finished) {
      this.events.changes.next(sessionId);
      throw new BusinessError('STATE_CONFLICT');
    }
    if (result.changed) {
      this.events.changes.next(sessionId);
      this.events.presenceChanges.next({ sessionId, accountId, presence: result.presence! });
    }
  }

  history(accountId: string) {
    return this.repository.history(accountId);
  }

  private async reconcile(session: FocusSession) {
    if (session.status !== 'active') return;
    if (session.endsAt <= this.clock.now()) await this.finishExpiredSession(session.id);
  }

  private async finishExpiredSession(sessionId: string) {
    const finished = await this.transactions.run(async context => {
      const session = await this.repository.find(sessionId, context, true);
      const now = this.clock.now();
      if (!session || session.status !== 'active' || session.endsAt > now) return false;
      if (!await this.repository.complete(sessionId, now, context, 'expired')) return false;
      await this.repository.stopParticipants(sessionId, now, context);
      return true;
    });
    if (finished) this.events.changes.next(sessionId);
  }

  async finalizeExpired() {
    for (const id of await this.repository.expired(this.clock.now())) await this.finishExpiredSession(id);
  }
}
