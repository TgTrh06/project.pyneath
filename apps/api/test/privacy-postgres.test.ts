import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import type { DatabaseService } from '../src/platform/database/database.service';
import { accounts } from '../src/modules/identity/infrastructure/identity.schema';
import { hashPassword } from '../src/modules/identity/infrastructure/password';
import { readApiConfig } from '../src/platform/config/api-config';
import {
  chessPuzzles,
  chessSessions,
  chessSkills,
} from '../src/modules/socratic/infrastructure/socratic.schema';
import { DrizzleAccountRepository } from '../src/modules/identity/infrastructure/account.repository';
import { createIdentity, createIdentityStore, createPrivacy, transactionsFor } from './helpers/module-fixtures';

test('PostgreSQL export isolates accounts and deletion notifies only after commit', { skip: !process.env.PYNEATH_TEST_DATABASE_URL }, async t => {
  const pool = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 1 });
  const client = await pool.connect();
  const schema = `privacy_test_${randomBytes(8).toString('hex')}`;
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    const folder = resolve(__dirname, '../../drizzle');
    for (const file of readdirSync(folder).filter(f => f.endsWith('.sql')).sort()) {
      await client.query(readFileSync(resolve(folder, file), 'utf8').replaceAll('"public"', `"${schema}"`));
    }
    const db = drizzle(client), database = { db } as unknown as DatabaseService;
    const store = createIdentityStore(database), identity = createIdentity(store, readApiConfig({}));
    const privacy = createPrivacy(database, identity.core);
    const [owner, outsider] = [randomUUID(), randomUUID()];
    const password = 'test-only-deletion-password';
    await db.insert(accounts).values(
      await Promise.all([owner, outsider].map(async (id, i) => ({ id, email: `privacy${i}@example.test`, passwordHash: await hashPassword(password) }))),
    );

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
      id: 'puzzle_priv_01',
      slug: 'priv-hanging-01',
      skillId: 'chess_hanging_piece',
      difficulty: 'foundational',
      titleVi: 'Thế cờ riêng tư',
      titleEn: 'Private Chess Puzzle',
      promptVi: 'Bắt quân đang treo',
      promptEn: 'Capture the hanging piece',
      fen: 'r1bq1rk1/ppp2ppp/2np4/8/2B1b3/5N2/PPPP1PPP/RNBQR1K1 w - - 0 8',
      sideToMove: 'w',
      solutionMovesJson: ['e1e4'],
      solutionSanJson: ['Rxe4'],
      tacticalMotifNotes: 'Secret motif note',
      isCustom: false,
    });
    const sessionId = randomUUID();
    await db.insert(chessSessions).values({
      id: sessionId,
      accountId: owner,
      mode: 'puzzle',
      botElo: null,
      playerColor: 'w',
      skillId: 'chess_hanging_piece',
      puzzleId: 'puzzle_priv_01',
      currentFen: 'r1bq1rk1/ppp2ppp/2np4/8/2B1b3/5N2/PPPP1PPP/RNBQR1K1 w - - 0 8',
      moveIndex: 0,
      pgnMovesJson: [],
      scratchpadText: '',
      status: 'active',
      language: 'vi',
      currentHintLevel: 1,
      turnCount: 0,
    });

    const ownerExport = await privacy.export(owner);
    const outsiderExport = await privacy.export(outsider);
    assert.equal(ownerExport.socraticSessions.length, 1);
    assert.equal(ownerExport.socraticSessions[0].id, sessionId);
    const exportedPuzzle = ownerExport.socraticSessions[0].puzzle;
    assert.ok(exportedPuzzle);
    assert.equal('solutionMovesUci' in exportedPuzzle, false);
    assert.equal('solutionSan' in exportedPuzzle, false);
    assert.equal('tacticalMotifNotes' in exportedPuzzle, false);
    assert.equal(outsiderExport.socraticSessions.length, 0);

    const deleted: string[] = [];
    identity.core.deletedAccounts.subscribe(id => deleted.push(id));
    await assert.rejects(privacy.remove(owner, 'incorrect-password'));
    assert.deepEqual(deleted, []);

    const failingDatabase = { db: { select: db.select.bind(db), transaction: async () => { throw new Error('transaction failed'); } } } as unknown as DatabaseService;
    await assert.rejects(createPrivacy(failingDatabase, identity.core).remove(owner, password));
    assert.deepEqual(deleted, []);
    assert.equal((await db.select().from(accounts).where(eq(accounts.id, owner))).length, 1);

    await t.test('account deletion rolls back on failure and notifies after commit', async () => {
      const accountStore = new DrizzleAccountRepository(transactionsFor(database));
      const failing = createPrivacy(database, identity.core, {
        email: accountStore.email.bind(accountStore),
        remove: async (id, context) => { await accountStore.remove(id, context); throw new Error('fixture failure after account deletion'); },
      });
      await assert.rejects(failing.remove(owner, password), /fixture failure after account deletion/);
      assert.deepEqual(deleted, []);
      assert.equal((await db.select().from(accounts).where(eq(accounts.id, owner))).length, 1);

      const observer = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 1, options: `-c search_path=${schema}` });
      let committed: Promise<unknown> | undefined;
      const subscription = identity.core.deletedAccounts.subscribe(id => {
        if (id === owner) {
          committed = observer.query('select id from identity_accounts where id = $1', [owner])
            .then(result => assert.equal(result.rowCount, 0));
        }
      });
      try {
        await privacy.remove(owner, password);
        assert.ok(committed);
        await committed;
        assert.deepEqual(deleted, [owner]);
        assert.equal((await db.select().from(chessSessions).where(eq(chessSessions.id, sessionId))).length, 0);
      } finally {
        subscription.unsubscribe();
        await observer.end();
      }
    });
  } finally {
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    client.release();
    await pool.end();
  }
});
