import { Injectable } from '@nestjs/common';
import { and, desc, eq, or } from 'drizzle-orm';
import type { WerewolfRoomSummary, WerewolfTournamentReport } from '@pyneath/contracts';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type { WerewolfRepository } from '../application/werewolf.ports';
import { toRoomSummary, type EngineGameState } from '../domain/werewolf.types';
import {
  werewolfMessages,
  werewolfRooms,
  werewolfSeats,
  werewolfTournaments,
  werewolfVotes,
} from './werewolf.schema';

@Injectable()
export class DrizzleWerewolfRepository implements WerewolfRepository {
  constructor(private readonly transactions: PostgresUnitOfWork) {}

  async listRooms(accountId: string): Promise<WerewolfRoomSummary[]> {
    const db = this.transactions.reader();
    const mySeatRows = await db
      .select({ roomId: werewolfSeats.roomId })
      .from(werewolfSeats)
      .where(eq(werewolfSeats.accountId, accountId));
    const myRoomIds = new Set(mySeatRows.map(r => r.roomId));

    const rows = await db
      .select()
      .from(werewolfRooms)
      .where(or(eq(werewolfRooms.hostAccountId, accountId), eq(werewolfRooms.status, 'lobby'), eq(werewolfRooms.mode, 'ai_arena')))
      .orderBy(desc(werewolfRooms.updatedAt))
      .limit(30);

    const extraIds = [...myRoomIds].filter(id => rows.every(r => r.id !== id));
    const combined = [...rows];
    for (const id of extraIds) {
      const found = (await db.select().from(werewolfRooms).where(eq(werewolfRooms.id, id)))[0];
      if (found) combined.push(found);
    }

    combined.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    return combined.slice(0, 30).map(row => toRoomSummary(row.stateJson as EngineGameState));
  }

  async listOwnedOrJoinedRooms(accountId: string): Promise<WerewolfRoomSummary[]> {
    const db = this.transactions.reader();
    const mySeatRows = await db
      .select({ roomId: werewolfSeats.roomId })
      .from(werewolfSeats)
      .where(eq(werewolfSeats.accountId, accountId));
    const myRoomIds = new Set(mySeatRows.map(r => r.roomId));

    const hosted = await db
      .select()
      .from(werewolfRooms)
      .where(eq(werewolfRooms.hostAccountId, accountId))
      .orderBy(desc(werewolfRooms.updatedAt))
      .limit(50);

    const extraIds = [...myRoomIds].filter(id => hosted.every(r => r.id !== id));
    const combined = [...hosted];
    for (const id of extraIds) {
      const found = (await db.select().from(werewolfRooms).where(eq(werewolfRooms.id, id)))[0];
      if (found) combined.push(found);
    }

    combined.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    return combined.map(row => toRoomSummary(row.stateJson as EngineGameState));
  }

  async findRoomById(roomId: string): Promise<EngineGameState | undefined> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(roomId)) {
      return undefined;
    }
    const row = (await this.transactions.reader().select().from(werewolfRooms).where(eq(werewolfRooms.id, roomId)))[0];
    return row ? (row.stateJson as EngineGameState) : undefined;
  }

  async findRoomByCode(code: string): Promise<EngineGameState | undefined> {
    const row = (await this.transactions.reader().select().from(werewolfRooms).where(eq(werewolfRooms.code, code.toUpperCase())))[0];
    return row ? (row.stateJson as EngineGameState) : undefined;
  }

  async createRoom(state: EngineGameState, outerContext?: TransactionContext): Promise<EngineGameState> {
    const write = async (context: TransactionContext) => {
      const tx = this.transactions.reader(context);
      await tx.insert(werewolfRooms).values({
        id: state.roomId,
        code: state.code,
        title: state.title,
        hostAccountId: state.hostAccountId,
        mode: state.mode,
        status: state.status,
        phase: state.phase,
        dayNumber: state.dayNumber,
        version: state.version,
        winner: state.winner,
        maxPlayers: state.maxPlayers,
        roleSet: state.roleSet,
        stateJson: state,
      });
      await this.syncChildTables(tx, state);
      return state;
    };
    return outerContext ? write(outerContext) : this.transactions.run(write);
  }

  async saveRoomState(
    roomId: string,
    expectedVersion: number,
    state: EngineGameState,
    outerContext?: TransactionContext,
  ): Promise<boolean> {
    const write = async (context: TransactionContext) => {
      const tx = this.transactions.reader(context);
      const updated = await tx
        .update(werewolfRooms)
        .set({
          status: state.status,
          phase: state.phase,
          dayNumber: state.dayNumber,
          version: state.version,
          winner: state.winner,
          roleSet: state.roleSet,
          stateJson: state,
          updatedAt: new Date(state.updatedAt),
        })
        .where(and(eq(werewolfRooms.id, roomId), eq(werewolfRooms.version, expectedVersion)))
        .returning({ id: werewolfRooms.id });

      if (updated.length === 0) return false;
      await this.syncChildTables(tx, state);
      return true;
    };
    return outerContext ? write(outerContext) : this.transactions.run(write);
  }

  private async syncChildTables(
    tx: ReturnType<PostgresUnitOfWork['reader']>,
    state: EngineGameState,
  ): Promise<void> {
    await tx.delete(werewolfSeats).where(eq(werewolfSeats.roomId, state.roomId));
    if (state.seats.length > 0) {
      await tx.insert(werewolfSeats).values(
        state.seats.map(s => ({
          id: s.id,
          roomId: state.roomId,
          seatIndex: s.seatIndex,
          accountId: s.accountId,
          displayName: s.displayName,
          isAi: s.isAi,
          aiStrategy: s.aiStrategy,
          role: s.role,
          alive: s.alive,
          revealedRole: s.revealedRole,
        })),
      );
    }

    if (state.messages.length > 0) {
      await tx
        .insert(werewolfMessages)
        .values(
          state.messages.map(m => ({
            id: m.id,
            roomId: state.roomId,
            dayNumber: m.dayNumber,
            phase: m.phase,
            channel: m.channel,
            senderSeatId: m.senderSeatId,
            senderName: m.senderName,
            content: m.content,
            threadId: m.threadId,
            citedMessageIds: m.citedMessageIds,
            privateThought: m.privateThought,
            suspicionSnapshot: m.suspicionSnapshot,
            createdAt: new Date(m.createdAt),
          })),
        )
        .onConflictDoNothing();
    }

    await tx.delete(werewolfVotes).where(eq(werewolfVotes.roomId, state.roomId));
    if (state.votes.length > 0) {
      await tx.insert(werewolfVotes).values(
        state.votes.map(v => ({
          id: v.id,
          roomId: state.roomId,
          dayNumber: v.dayNumber,
          voterSeatId: v.voterSeatId,
          targetSeatId: v.targetSeatId,
          reason: v.reason,
          createdAt: new Date(v.createdAt),
        })),
      );
    }
  }

  async appendTournamentReport(
    accountId: string,
    report: WerewolfTournamentReport,
  ): Promise<WerewolfTournamentReport & { id: string }> {
    const [row] = await this.transactions
      .reader()
      .insert(werewolfTournaments)
      .values({
        name: report.name,
        createdByAccountId: accountId,
        playerCount: report.playerCount,
        totalGames: report.totalGames,
        reportJson: report,
      })
      .returning();
    return { ...report, id: row.id };
  }

  async listTournaments(limit = 12): Promise<Array<WerewolfTournamentReport & { id: string }>> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(werewolfTournaments)
      .orderBy(desc(werewolfTournaments.createdAt))
      .limit(limit);
    return rows.map(row => ({
      ...(row.reportJson as WerewolfTournamentReport),
      id: row.id,
    }));
  }
}
