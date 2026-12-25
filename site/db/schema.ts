import { sqliteTable, text, integer, primaryKey, unique, foreignKey, index } from 'drizzle-orm/sqlite-core';

export const trackerData = sqliteTable('tracker_data', {
  userId: text('user_id').primaryKey(),
  payload: text('payload').notNull(),
  revision: integer('revision').notNull().default(1),
});

export const trackerAccounts = sqliteTable('tracker_accounts', {
  userId: text('user_id').primaryKey(),
  legacyRevision: integer('legacy_revision').notNull(),
  generation: integer('generation').notNull().default(0),
  envelope: text('envelope').notNull(),
});

export const trackerQuestions = sqliteTable('tracker_questions', {
  userId: text('user_id').notNull().references(() => trackerAccounts.userId),
  id: text('id').notNull(),
  sourceKey: text('source_key').notNull(),
  payload: text('payload').notNull(),
}, t => [primaryKey({columns: [t.userId, t.id]}), unique().on(t.userId, t.sourceKey)]);

export const trackerAttempts = sqliteTable('tracker_attempts', {
  userId: text('user_id').notNull(),
  id: text('id').notNull(),
  questionId: text('question_id').notNull(),
  attemptedAt: text('attempted_at').notNull(),
  payload: text('payload').notNull(),
}, t => [
  primaryKey({columns: [t.userId, t.id]}),
  foreignKey({columns: [t.userId, t.questionId], foreignColumns: [trackerQuestions.userId, trackerQuestions.id]}),
  index('tracker_attempts_question').on(t.userId, t.questionId, t.attemptedAt),
]);

export const trackerZetamac = sqliteTable('tracker_zetamac', {
  userId: text('user_id').notNull().references(() => trackerAccounts.userId),
  id: text('id').notNull(),
  playedAt: text('played_at').notNull(),
  payload: text('payload').notNull(),
}, t => [primaryKey({columns: [t.userId, t.id]})]);

export const trackerReceipts = sqliteTable('tracker_receipts', {
  userId: text('user_id').notNull().references(() => trackerAccounts.userId),
  operationId: text('operation_id').notNull(),
  fingerprint: text('fingerprint').notNull(),
}, t => [primaryKey({columns: [t.userId, t.operationId]})]);
