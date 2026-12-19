import { relations } from 'drizzle-orm';
import { integer, numeric, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const trips = pgTable('trips', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  destination: text('destination').notNull(),
  startDate: text('start_date').notNull(), // YYYY-MM-DD
  endDate: text('end_date').notNull(), // YYYY-MM-DD
  currency: text('currency').notNull().default('INR'),
  notes: text('notes'),
  coverImage: text('cover_image'),
  status: text('status').notNull().default('active'), // 'active' | 'completed'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const members = pgTable('members', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  phone: text('phone'),
  initialCash: numeric('initial_cash', { precision: 12, scale: 2 }).notNull().default('0'),
  initialUpi: numeric('initial_upi', { precision: 12, scale: 2 }).notNull().default('0'),
  avatarColor: text('avatar_color').notNull().default('#0F766E'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const transactions = pgTable('transactions', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull().default('expense'), // 'expense' | 'contribution'
  title: text('title').notNull(),
  category: text('category').notNull().default('food'), // 'stay' | 'food' | 'transport' | 'activities' | 'shopping' | 'other' | 'topup'
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  paymentMode: text('payment_mode').notNull(), // 'cash' | 'upi'
  memberId: integer('member_id').references(() => members.id, { onDelete: 'set null' }),
  txDate: text('tx_date').notNull(), // YYYY-MM-DD
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  trips: many(trips),
}));

export const tripsRelations = relations(trips, ({ one, many }) => ({
  owner: one(users, {
    fields: [trips.userId],
    references: [users.id],
  }),
  members: many(members),
  transactions: many(transactions),
}));

export const membersRelations = relations(members, ({ one, many }) => ({
  trip: one(trips, {
    fields: [members.tripId],
    references: [trips.id],
  }),
  transactions: many(transactions),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  trip: one(trips, {
    fields: [transactions.tripId],
    references: [trips.id],
  }),
  member: one(members, {
    fields: [transactions.memberId],
    references: [members.id],
  }),
}));
