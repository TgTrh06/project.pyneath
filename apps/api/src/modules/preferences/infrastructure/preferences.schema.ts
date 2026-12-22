import { integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from '../../identity/infrastructure/identity.schema';

export const userPreferences = pgTable('user_preferences', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  theme: text('theme').notNull().default('system'),
  palette: text('palette').notNull().default('pine'),
  ocrConfidenceThreshold: integer('ocr_confidence_threshold').notNull().default(85),
  locale: text('locale').notNull().default('vi'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
