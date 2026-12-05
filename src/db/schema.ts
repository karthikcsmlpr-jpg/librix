import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable(
  'profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    uid: text('uid').unique(),
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull(),
    role: text('role').notNull().default('student'),
    usn: text('usn').unique(),
    department: text('department'),
    semester: integer('semester'),
    phone: text('phone'),
    accountStatus: text('account_status').notNull().default('active'),
    avatarUrl: text('avatar_url'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('profiles_role_idx').on(table.role),
    index('profiles_usn_idx').on(table.usn),
    check('profiles_role_check', sql`${table.role} IN ('admin', 'student')`),
    check(
      'profiles_status_check',
      sql`${table.accountStatus} IN ('active', 'inactive', 'suspended')`
    ),
    check(
      'profiles_semester_check',
      sql`${table.semester} IS NULL OR (${table.semester} >= 1 AND ${table.semester} <= 10)`
    ),
  ]
);

export const categories = pgTable('categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  code: text('code').notNull().unique(),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const books = pgTable(
  'books',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    isbn: text('isbn').notNull().unique(),
    title: text('title').notNull(),
    author: text('author').notNull(),
    publisher: text('publisher').notNull(),
    categoryId: uuid('category_id')
      .references(() => categories.id, { onDelete: 'restrict' })
      .notNull(),
    publicationYear: integer('publication_year').notNull(),
    description: text('description').default(''),
    coverImage: text('cover_image'),
    language: text('language').notNull().default('English'),
    shelfLocation: text('shelf_location'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('books_title_idx').on(table.title),
    index('books_author_idx').on(table.author),
    index('books_category_idx').on(table.categoryId),
    check(
      'books_pub_year_check',
      sql`${table.publicationYear} >= 1450 AND ${table.publicationYear} <= 2100`
    ),
  ]
);

export const bookCopies = pgTable(
  'book_copies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookId: uuid('book_id')
      .references(() => books.id, { onDelete: 'cascade' })
      .notNull(),
    accessionNumber: text('accession_number').notNull().unique(),
    qrToken: text('qr_token').notNull().unique(),
    status: text('status').notNull().default('available'),
    conditionNotes: text('condition_notes'),
    addedDate: timestamp('added_date', { withTimezone: true }).defaultNow().notNull(),
    isDemo: boolean('is_demo').notNull().default(false),
  },
  (table) => [
    index('book_copies_book_idx').on(table.bookId),
    index('book_copies_status_idx').on(table.status),
    check(
      'book_copies_status_check',
      sql`${table.status} IN ('available', 'issued', 'reserved', 'lost', 'damaged')`
    ),
  ]
);

export const borrowings = pgTable(
  'borrowings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    copyId: uuid('copy_id')
      .references(() => bookCopies.id, { onDelete: 'restrict' })
      .notNull(),
    bookId: uuid('book_id')
      .references(() => books.id, { onDelete: 'restrict' })
      .notNull(),
    studentId: uuid('student_id')
      .references(() => profiles.id, { onDelete: 'restrict' })
      .notNull(),
    issuedById: uuid('issued_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    returnedById: uuid('returned_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    issueDate: timestamp('issue_date', { withTimezone: true }).defaultNow().notNull(),
    dueDate: timestamp('due_date', { withTimezone: true }).notNull(),
    returnDate: timestamp('return_date', { withTimezone: true }),
    status: text('status').notNull().default('active'),
    notes: text('notes'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('borrowings_student_idx').on(table.studentId),
    index('borrowings_book_idx').on(table.bookId),
    index('borrowings_status_idx').on(table.status),
    index('borrowings_due_date_idx').on(table.dueDate),
    uniqueIndex('borrowings_active_copy_uidx')
      .on(table.copyId)
      .where(sql`${table.returnDate} IS NULL`),
    check(
      'borrowings_status_check',
      sql`${table.status} IN ('active', 'returned', 'overdue', 'lost')`
    ),
  ]
);

export const reservations = pgTable(
  'reservations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookId: uuid('book_id')
      .references(() => books.id, { onDelete: 'cascade' })
      .notNull(),
    copyId: uuid('copy_id').references(() => bookCopies.id, {
      onDelete: 'set null',
    }),
    studentId: uuid('student_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull().default('pending'),
    queuePosition: integer('queue_position'),
    requestedAt: timestamp('requested_at', { withTimezone: true }).defaultNow().notNull(),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    handledById: uuid('handled_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    notes: text('notes'),
    isDemo: boolean('is_demo').notNull().default(false),
  },
  (table) => [
    index('reservations_book_idx').on(table.bookId),
    index('reservations_student_idx').on(table.studentId),
    index('reservations_status_idx').on(table.status),
    check(
      'reservations_status_check',
      sql`${table.status} IN ('pending', 'approved', 'fulfilled', 'cancelled', 'expired', 'rejected')`
    ),
  ]
);

export const fines = pgTable(
  'fines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    borrowingId: uuid('borrowing_id')
      .references(() => borrowings.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    studentId: uuid('student_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    amount: numeric('amount', { precision: 10, scale: 2 }).notNull(),
    overdueDays: integer('overdue_days').notNull().default(0),
    dailyRate: numeric('daily_rate', { precision: 10, scale: 2 }).notNull().default('2.00'),
    status: text('status').notNull().default('unpaid'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    collectedById: uuid('collected_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    notes: text('notes'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('fines_student_idx').on(table.studentId),
    index('fines_status_idx').on(table.status),
    check('fines_status_check', sql`${table.status} IN ('unpaid', 'paid', 'waived')`),
    check('fines_amount_check', sql`${table.amount} >= 0`),
  ]
);

export const librarySettings = pgTable('library_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  maxBooksPerStudent: integer('max_books_per_student').notNull().default(3),
  borrowingDurationDays: integer('borrowing_duration_days').notNull().default(14),
  dailyFineRate: numeric('daily_fine_rate', { precision: 10, scale: 2 }).notNull().default('2.00'),
  reservationHoldHours: integer('reservation_hold_hours').notNull().default(48),
  maxActiveReservations: integer('max_active_reservations').notNull().default(2),
  libraryName: text('library_name').notNull().default('LIBRIX Central Academic Library'),
  updatedById: uuid('updated_by_id').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorId: uuid('actor_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    actorEmail: text('actor_email'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    details: jsonb('details'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('activity_logs_created_idx').on(table.createdAt),
    index('activity_logs_entity_idx').on(table.entityType),
  ]
);

// Drizzle Relations
export const categoriesRelations = relations(categories, ({ many }) => ({
  books: many(books),
}));

export const booksRelations = relations(books, ({ one, many }) => ({
  category: one(categories, {
    fields: [books.categoryId],
    references: [categories.id],
  }),
  copies: many(bookCopies),
  borrowings: many(borrowings),
  reservations: many(reservations),
}));

export const bookCopiesRelations = relations(bookCopies, ({ one, many }) => ({
  book: one(books, {
    fields: [bookCopies.bookId],
    references: [books.id],
  }),
  borrowings: many(borrowings),
}));

export const profilesRelations = relations(profiles, ({ many }) => ({
  borrowings: many(borrowings, { relationName: 'studentBorrowings' }),
  reservations: many(reservations),
  fines: many(fines, { relationName: 'studentFines' }),
}));

export const borrowingsRelations = relations(borrowings, ({ one }) => ({
  copy: one(bookCopies, {
    fields: [borrowings.copyId],
    references: [bookCopies.id],
  }),
  book: one(books, {
    fields: [borrowings.bookId],
    references: [books.id],
  }),
  student: one(profiles, {
    fields: [borrowings.studentId],
    references: [profiles.id],
    relationName: 'studentBorrowings',
  }),
  fine: one(fines, {
    fields: [borrowings.id],
    references: [fines.borrowingId],
  }),
}));

export const reservationsRelations = relations(reservations, ({ one }) => ({
  book: one(books, {
    fields: [reservations.bookId],
    references: [books.id],
  }),
  copy: one(bookCopies, {
    fields: [reservations.copyId],
    references: [bookCopies.id],
  }),
  student: one(profiles, {
    fields: [reservations.studentId],
    references: [profiles.id],
  }),
}));

export const finesRelations = relations(fines, ({ one }) => ({
  borrowing: one(borrowings, {
    fields: [fines.borrowingId],
    references: [borrowings.id],
  }),
  student: one(profiles, {
    fields: [fines.studentId],
    references: [profiles.id],
    relationName: 'studentFines',
  }),
}));
