import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { accounts } from '../src/modules/identity/infrastructure/identity.schema';
import {
  chessPuzzles,
  chessSkills,
} from '../src/modules/socratic/infrastructure/socratic.schema';
import type { DatabaseService } from '../src/platform/database/database.service';
import { PostgresUnitOfWork } from '../src/platform/database/postgres-unit-of-work';
import { DrizzleProfileRepository } from '../src/modules/profile/infrastructure/profile.repository';
import { DrizzleSocraticRepository } from '../src/modules/socratic/infrastructure/socratic.repository';

test('owner repositories roll back together and commit together on the same PostgreSQL transaction', { skip: !process.env.PYNEATH_TEST_DATABASE_URL }, async () => {
  const schema = `uow_test_${randomBytes(8).toString('hex')}`;
  const setup = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 1 });
  let pool: Pool | undefined;
  try {
    await setup.query(`CREATE SCHEMA "${schema}"`);
    await setup.query(`SET search_path TO "${schema}"`);
    const migrations = resolve(__dirname, '../../drizzle');
    for (const name of readdirSync(migrations).filter(name => /^\d+.*\.sql$/.test(name)).sort()) {
      await setup.query(readFileSync(resolve(migrations, name), 'utf8').replaceAll('"public"', `"${schema}"`));
    }
    pool = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 2, options: `-c search_path=${schema}` });
    const db = drizzle(pool), accountId = randomUUID(), sessionId = randomUUID();
    await db.insert(accounts).values({ id: accountId, email: 'uow@example.test', passwordHash: 'fixture' });
    await db.insert(chessSkills).values({
      id: 'chess_hanging_piece',
      code: 'CHESS-SK-01',
      tier: 1,
      chapterNumber: 1,
      chapterTitleVi: 'An toàn quân & Chiếu hết',
      chapterTitleEn: 'Piece Safety & Checkmate',
      titleVi: 'Bắt quân không được bảo vệ & Tránh treo quân',
      titleEn: 'Hanging Pieces & Piece Safety',
      descriptionVi: 'Mô tả',
      descriptionEn: 'Description',
      bktParamsJson: { pL0: 0.42, pT: 0.28, pG: 0.18, pS: 0.12 },
      targetMastery: 0.85,
    });
    await db.insert(chessPuzzles).values({
      id: 'puzzle_uow_01',
      slug: 'uow-hanging-01',
      skillId: 'chess_hanging_piece',
      difficulty: 'foundational',
      titleVi: 'Thế cờ UOW',
      titleEn: 'UOW Chess Puzzle',
      promptVi: 'Bắt quân đang treo',
      promptEn: 'Capture the hanging piece',
      fen: 'r1bq1rk1/ppp2ppp/2np4/8/2B1b3/5N2/PPPP1PPP/RNBQR1K1 w - - 0 8',
      sideToMove: 'w',
      solutionMovesJson: ['e1e4'],
      solutionSanJson: ['Rxe4'],
      tacticalMotifNotes: 'Rxe4 wins the hanging bishop',
      isCustom: false,
    });

    const transactions = new PostgresUnitOfWork({ db } as unknown as DatabaseService);
    const profiles = new DrizzleProfileRepository(transactions);
    const socratic = new DrizzleSocraticRepository(transactions);

    const write = async (fail: boolean) => transactions.run(async context => {
      await profiles.save({ accountId, displayName: 'Fixture', timezone: 'UTC', updatedAt: new Date() }, context);
      await socratic.createSession({
        id: sessionId,
        accountId,
        mode: 'puzzle',
        botElo: null,
        playerColor: 'w',
        skillId: 'chess_hanging_piece',
        puzzleId: 'puzzle_uow_01',
        currentFen: 'r1bq1rk1/ppp2ppp/2np4/8/2B1b3/5N2/PPPP1PPP/RNBQR1K1 w - - 0 8',
        status: 'active',
        language: 'vi',
        currentHintLevel: 1,
      }, context);
      assert.ok(await profiles.get(accountId, context));
      if (fail) throw new Error('fixture failure after second owner write');
    });
    await assert.rejects(write(true), /fixture failure/);
    assert.equal(await profiles.get(accountId), null);
    assert.equal(await socratic.findSessionById(sessionId), undefined);
    await write(false);
    assert.equal((await profiles.get(accountId))?.displayName, 'Fixture');
    assert.equal((await socratic.findSessionById(sessionId))?.puzzleId, 'puzzle_uow_01');
    // A second connection commits while the first holds a repeatable-read snapshot.
    await transactions.run(async context => {
      assert.equal((await profiles.get(accountId, context))?.displayName, 'Fixture');
      await profiles.save({ accountId, displayName: 'Updated elsewhere', timezone: 'UTC', updatedAt: new Date() });
      assert.equal((await profiles.get(accountId, context))?.displayName, 'Fixture');
    }, { isolationLevel: 'repeatable read' });
    assert.equal((await profiles.get(accountId))?.displayName, 'Updated elsewhere');
  } finally {
    await pool?.end();
    await setup.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await setup.end();
  }
});
