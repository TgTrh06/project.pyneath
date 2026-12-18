import { pgTable, uuid, text, integer, boolean, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { accounts } from '../../identity/infrastructure/identity.schema';

export const werewolfRooms = pgTable('werewolf_rooms', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  hostAccountId: uuid('host_account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  mode: text('mode').notNull().default('human_ai_mix'),
  status: text('status').notNull().default('lobby'),
  phase: text('phase').notNull().default('lobby'),
  dayNumber: integer('day_number').notNull().default(0),
  version: integer('version').notNull().default(1),
  winner: text('winner'),
  maxPlayers: integer('max_players').notNull().default(6),
  roleSet: jsonb('role_set').notNull().default([]),
  stateJson: jsonb('state_json').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('werewolf_rooms_host_idx').on(table.hostAccountId, table.updatedAt)]);

export const werewolfSeats = pgTable('werewolf_seats', {
  id: text('id').primaryKey(),
  roomId: uuid('room_id').notNull().references(() => werewolfRooms.id, { onDelete: 'cascade' }),
  seatIndex: integer('seat_index').notNull(),
  accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
  displayName: text('display_name').notNull(),
  isAi: boolean('is_ai').notNull().default(false),
  aiStrategy: text('ai_strategy'),
  role: text('role').notNull().default('villager'),
  alive: boolean('alive').notNull().default(true),
  revealedRole: text('revealed_role'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [
  index('werewolf_seats_room_idx').on(table.roomId, table.seatIndex),
  index('werewolf_seats_account_idx').on(table.accountId),
]);

export const werewolfMessages = pgTable('werewolf_messages', {
  id: text('id').primaryKey(),
  roomId: uuid('room_id').notNull().references(() => werewolfRooms.id, { onDelete: 'cascade' }),
  dayNumber: integer('day_number').notNull().default(0),
  phase: text('phase').notNull(),
  channel: text('channel').notNull(),
  senderSeatId: text('sender_seat_id'),
  senderName: text('sender_name').notNull(),
  content: text('content').notNull(),
  threadId: text('thread_id'),
  citedMessageIds: jsonb('cited_message_ids').notNull().default([]),
  privateThought: text('private_thought'),
  suspicionSnapshot: jsonb('suspicion_snapshot'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('werewolf_messages_room_created_idx').on(table.roomId, table.createdAt)]);

export const werewolfVotes = pgTable('werewolf_votes', {
  id: text('id').primaryKey(),
  roomId: uuid('room_id').notNull().references(() => werewolfRooms.id, { onDelete: 'cascade' }),
  dayNumber: integer('day_number').notNull(),
  voterSeatId: text('voter_seat_id').notNull(),
  targetSeatId: text('target_seat_id'),
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('werewolf_votes_room_day_idx').on(table.roomId, table.dayNumber)]);

export const werewolfTournaments = pgTable('werewolf_tournaments', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  createdByAccountId: uuid('created_by_account_id').references(() => accounts.id, { onDelete: 'set null' }),
  playerCount: integer('player_count').notNull(),
  totalGames: integer('total_games').notNull(),
  reportJson: jsonb('report_json').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
