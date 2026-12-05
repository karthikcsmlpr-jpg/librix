import { Router } from 'express';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  activityLogs,
  bookCopies,
  books,
  borrowings,
  categories,
  fines,
  librarySettings,
  profiles,
  reservations,
} from '../../db/schema.ts';
import { AuthRequest, requireAdmin, requireAuth } from '../../middleware/auth.ts';
import {
  calculateOverdueInfo,
  getLibrarySettings,
  logActivity,
  syncOverdueBorrowings,
} from '../../db/helpers.ts';
import { clearDemoData, seedDemoData } from '../../db/seed.ts';

const router = Router();

const settingsUpdateSchema = z.object({
  maxBooksPerStudent: z.coerce.number().int().min(1).max(20),
  borrowingDurationDays: z.coerce.number().int().min(1).max(180),
  dailyFineRate: z.coerce.number().min(0).max(500),
  reservationHoldHours: z.coerce.number().int().min(1).max(336),
  maxActiveReservations: z.coerce.number().int().min(1).max(10),
  libraryName: z.string().trim().min(2).max(160),
});

// Admin Dashboard statistics & charts — 100% real database queries
router.get('/dashboard/stats', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    await syncOverdueBorrowings();
    const settings = await getLibrarySettings();
    const dailyRate = Number(settings.dailyFineRate);

    const [bookCountRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(books);

    const [copyStatsRow] = await db
      .select({
        total: sql<number>`count(*)::int`,
        available: sql<number>`count(*) filter (where ${bookCopies.status} = 'available')::int`,
        issued: sql<number>`count(*) filter (where ${bookCopies.status} = 'issued')::int`,
        reserved: sql<number>`count(*) filter (where ${bookCopies.status} = 'reserved')::int`,
        damagedOrLost: sql<number>`count(*) filter (where ${bookCopies.status} in ('lost', 'damaged'))::int`,
      })
      .from(bookCopies);

    const [studentCountRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(profiles)
      .where(eq(profiles.role, 'student'));

    const [overdueCountRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(borrowings)
      .where(and(isNull(borrowings.returnDate), sql`${borrowings.dueDate} < now()`));

    const [pendingResRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(reservations)
      .where(eq(reservations.status, 'pending'));

    const [unpaidFineRow] = await db
      .select({
        total: sql<string>`coalesce(sum(${fines.amount}), 0)::text`,
      })
      .from(fines)
      .where(eq(fines.status, 'unpaid'));

    // Monthly borrowing vs return trends (last 6 months)
    const monthlyTrendsRes = await db.execute(sql`
      WITH months AS (
        SELECT generate_series(
          date_trunc('month', now()) - interval '5 months',
          date_trunc('month', now()),
          interval '1 month'
        ) AS month_start
      )
      SELECT
        to_char(m.month_start, 'Mon YYYY') AS month,
        count(b.id) FILTER (WHERE date_trunc('month', b.issue_date) = m.month_start)::int AS issued,
        count(b.id) FILTER (WHERE b.return_date IS NOT NULL AND date_trunc('month', b.return_date) = m.month_start)::int AS returned
      FROM months m
      LEFT JOIN borrowings b
        ON date_trunc('month', b.issue_date) = m.month_start
        OR (b.return_date IS NOT NULL AND date_trunc('month', b.return_date) = m.month_start)
      GROUP BY m.month_start
      ORDER BY m.month_start ASC
    `);

    // Category distribution
    const categoryDistribution = await db
      .select({
        name: categories.name,
        code: categories.code,
        titles: sql<number>`count(distinct ${books.id})::int`,
        copies: sql<number>`count(${bookCopies.id})::int`,
      })
      .from(categories)
      .leftJoin(books, eq(categories.id, books.categoryId))
      .leftJoin(bookCopies, eq(books.id, bookCopies.bookId))
      .groupBy(categories.id)
      .orderBy(desc(sql`count(${bookCopies.id})`));

    // Recent issue & return activity
    const recentCirculation = await db
      .select({
        id: borrowings.id,
        issueDate: borrowings.issueDate,
        dueDate: borrowings.dueDate,
        returnDate: borrowings.returnDate,
        status: borrowings.status,
        accessionNumber: bookCopies.accessionNumber,
        bookTitle: books.title,
        studentName: profiles.fullName,
        studentUsn: profiles.usn,
      })
      .from(borrowings)
      .innerJoin(bookCopies, eq(borrowings.copyId, bookCopies.id))
      .innerJoin(books, eq(borrowings.bookId, books.id))
      .innerJoin(profiles, eq(borrowings.studentId, profiles.id))
      .orderBy(desc(sql`coalesce(${borrowings.returnDate}, ${borrowings.issueDate})`))
      .limit(8);

    // Overdue books table
    const overdueRows = await db
      .select({
        id: borrowings.id,
        dueDate: borrowings.dueDate,
        issueDate: borrowings.issueDate,
        accessionNumber: bookCopies.accessionNumber,
        bookTitle: books.title,
        studentId: profiles.id,
        studentName: profiles.fullName,
        studentUsn: profiles.usn,
        studentDepartment: profiles.department,
      })
      .from(borrowings)
      .innerJoin(bookCopies, eq(borrowings.copyId, bookCopies.id))
      .innerJoin(books, eq(borrowings.bookId, books.id))
      .innerJoin(profiles, eq(borrowings.studentId, profiles.id))
      .where(and(isNull(borrowings.returnDate), sql`${borrowings.dueDate} < now()`))
      .orderBy(borrowings.dueDate)
      .limit(10);

    const overdueBooks = overdueRows.map((row) => {
      const calc = calculateOverdueInfo(new Date(row.dueDate), new Date(), dailyRate);
      return {
        ...row,
        overdueDays: calc.overdueDays,
        accruedFine: calc.fineAmount,
      };
    });

    // Most borrowed books
    const mostBorrowed = await db
      .select({
        bookId: books.id,
        title: books.title,
        author: books.author,
        isbn: books.isbn,
        categoryName: categories.name,
        borrowCount: sql<number>`count(${borrowings.id})::int`,
      })
      .from(borrowings)
      .innerJoin(books, eq(borrowings.bookId, books.id))
      .leftJoin(categories, eq(books.categoryId, categories.id))
      .groupBy(books.id, categories.id)
      .orderBy(desc(sql`count(${borrowings.id})`))
      .limit(5);

    res.json({
      kpis: {
        totalTitles: bookCountRow?.count ?? 0,
        totalCopies: copyStatsRow?.total ?? 0,
        availableCopies: copyStatsRow?.available ?? 0,
        issuedCopies: copyStatsRow?.issued ?? 0,
        reservedCopies: copyStatsRow?.reserved ?? 0,
        registeredStudents: studentCountRow?.count ?? 0,
        overdueBooks: overdueCountRow?.count ?? 0,
        pendingReservations: pendingResRow?.count ?? 0,
        outstandingFines: Number(unpaidFineRow?.total ?? 0),
      },
      monthlyTrends: monthlyTrendsRes.rows,
      categoryDistribution,
      recentCirculation,
      overdueBooks,
      mostBorrowed,
    });
  } catch (error) {
    console.error('Failed to compute dashboard statistics:', error);
    res.status(500).json({ error: 'Unable to load dashboard analytics.' });
  }
});

// Reports endpoint (Admin)
router.get('/reports/:type', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const { type } = req.params;
  try {
    await syncOverdueBorrowings();
    const settings = await getLibrarySettings();
    const dailyRate = Number(settings.dailyFineRate);

    switch (type) {
      case 'total-books': {
        const rows = await db
          .select({
            isbn: books.isbn,
            title: books.title,
            author: books.author,
            publisher: books.publisher,
            category: categories.name,
            publicationYear: books.publicationYear,
            language: books.language,
            totalCopies: sql<number>`count(${bookCopies.id})::int`,
            availableCopies: sql<number>`count(${bookCopies.id}) filter (where ${bookCopies.status} = 'available')::int`,
          })
          .from(books)
          .leftJoin(categories, eq(books.categoryId, categories.id))
          .leftJoin(bookCopies, eq(books.id, bookCopies.bookId))
          .groupBy(books.id, categories.id)
          .orderBy(books.title);
        return res.json({ title: 'Total Books Catalog Report', rows });
      }

      case 'available-copies': {
        const rows = await db
          .select({
            accessionNumber: bookCopies.accessionNumber,
            qrToken: bookCopies.qrToken,
            title: books.title,
            author: books.author,
            isbn: books.isbn,
            shelfLocation: books.shelfLocation,
            addedDate: bookCopies.addedDate,
          })
          .from(bookCopies)
          .innerJoin(books, eq(bookCopies.bookId, books.id))
          .where(eq(bookCopies.status, 'available'))
          .orderBy(bookCopies.accessionNumber);
        return res.json({ title: 'Available Physical Copies Report', rows });
      }

      case 'issued-books': {
        const rows = await db
          .select({
            accessionNumber: bookCopies.accessionNumber,
            title: books.title,
            studentName: profiles.fullName,
            usn: profiles.usn,
            department: profiles.department,
            issueDate: borrowings.issueDate,
            dueDate: borrowings.dueDate,
            status: borrowings.status,
          })
          .from(borrowings)
          .innerJoin(bookCopies, eq(borrowings.copyId, bookCopies.id))
          .innerJoin(books, eq(borrowings.bookId, books.id))
          .innerJoin(profiles, eq(borrowings.studentId, profiles.id))
          .where(isNull(borrowings.returnDate))
          .orderBy(borrowings.dueDate);
        return res.json({ title: 'Currently Issued Books Report', rows });
      }

      case 'overdue-books': {
        const raw = await db
          .select({
            accessionNumber: bookCopies.accessionNumber,
            title: books.title,
            studentName: profiles.fullName,
            usn: profiles.usn,
            email: profiles.email,
            phone: profiles.phone,
            issueDate: borrowings.issueDate,
            dueDate: borrowings.dueDate,
          })
          .from(borrowings)
          .innerJoin(bookCopies, eq(borrowings.copyId, bookCopies.id))
          .innerJoin(books, eq(borrowings.bookId, books.id))
          .innerJoin(profiles, eq(borrowings.studentId, profiles.id))
          .where(and(isNull(borrowings.returnDate), sql`${borrowings.dueDate} < now()`))
          .orderBy(borrowings.dueDate);
        const rows = raw.map((r) => {
          const calc = calculateOverdueInfo(new Date(r.dueDate), new Date(), dailyRate);
          return {
            ...r,
            overdueDays: calc.overdueDays,
            estimatedFine: calc.fineAmount,
          };
        });
        return res.json({ title: 'Overdue Books & Accrued Fines Report', rows });
      }

      case 'student-borrowings': {
        const rows = await db
          .select({
            fullName: profiles.fullName,
            usn: profiles.usn,
            department: profiles.department,
            semester: profiles.semester,
            accountStatus: profiles.accountStatus,
            activeLoans: sql<number>`count(${borrowings.id}) filter (where ${borrowings.returnDate} is null)::int`,
            totalLoans: sql<number>`count(${borrowings.id})::int`,
          })
          .from(profiles)
          .leftJoin(borrowings, eq(profiles.id, borrowings.studentId))
          .where(eq(profiles.role, 'student'))
          .groupBy(profiles.id)
          .orderBy(desc(sql`count(${borrowings.id})`));
        return res.json({ title: 'Student Borrowing Summary Report', rows });
      }

      case 'fine-collection': {
        const rows = await db
          .select({
            studentName: profiles.fullName,
            usn: profiles.usn,
            bookTitle: books.title,
            accessionNumber: bookCopies.accessionNumber,
            overdueDays: fines.overdueDays,
            amount: fines.amount,
            status: fines.status,
            paidAt: fines.paidAt,
            createdAt: fines.createdAt,
          })
          .from(fines)
          .innerJoin(profiles, eq(fines.studentId, profiles.id))
          .innerJoin(borrowings, eq(fines.borrowingId, borrowings.id))
          .innerJoin(books, eq(borrowings.bookId, books.id))
          .innerJoin(bookCopies, eq(borrowings.copyId, bookCopies.id))
          .orderBy(desc(fines.createdAt));
        return res.json({ title: 'Fine Collection Ledger Report', rows });
      }

      case 'monthly-trends': {
        const result = await db.execute(sql`
          WITH months AS (
            SELECT generate_series(
              date_trunc('month', now()) - interval '11 months',
              date_trunc('month', now()),
              interval '1 month'
            ) AS month_start
          )
          SELECT
            to_char(m.month_start, 'Mon YYYY') AS month,
            count(b.id) FILTER (WHERE date_trunc('month', b.issue_date) = m.month_start)::int AS issued,
            count(b.id) FILTER (WHERE b.return_date IS NOT NULL AND date_trunc('month', b.return_date) = m.month_start)::int AS returned
          FROM months m
          LEFT JOIN borrowings b
            ON date_trunc('month', b.issue_date) = m.month_start
            OR (b.return_date IS NOT NULL AND date_trunc('month', b.return_date) = m.month_start)
          GROUP BY m.month_start
          ORDER BY m.month_start ASC
        `);
        return res.json({ title: '12-Month Borrowing Trends Report', rows: result.rows });
      }

      case 'most-borrowed': {
        const rows = await db
          .select({
            title: books.title,
            author: books.author,
            isbn: books.isbn,
            category: categories.name,
            totalBorrows: sql<number>`count(${borrowings.id})::int`,
          })
          .from(borrowings)
          .innerJoin(books, eq(borrowings.bookId, books.id))
          .leftJoin(categories, eq(books.categoryId, categories.id))
          .groupBy(books.id, categories.id)
          .orderBy(desc(sql`count(${borrowings.id})`));
        return res.json({ title: 'Most Borrowed Books Report', rows });
      }

      default:
        return res.status(404).json({ error: 'Unknown report type.' });
    }
  } catch (error) {
    console.error('Report generation failed:', error);
    res.status(500).json({ error: 'Unable to generate report.' });
  }
});

// Get settings
router.get('/settings', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const settings = await getLibrarySettings();
    res.json(settings);
  } catch (error) {
    console.error('Failed to get settings:', error);
    res.status(500).json({ error: 'Unable to load library policy settings.' });
  }
});

// Update settings (Admin)
router.patch('/settings', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const parsed = settingsUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid policy settings.' });
  }

  try {
    const current = await getLibrarySettings();
    const [updated] = await db
      .update(librarySettings)
      .set({
        maxBooksPerStudent: parsed.data.maxBooksPerStudent,
        borrowingDurationDays: parsed.data.borrowingDurationDays,
        dailyFineRate: parsed.data.dailyFineRate.toFixed(2),
        reservationHoldHours: parsed.data.reservationHoldHours,
        maxActiveReservations: parsed.data.maxActiveReservations,
        libraryName: parsed.data.libraryName,
        updatedById: req.profile!.id,
        updatedAt: new Date(),
      })
      .where(eq(librarySettings.id, current.id))
      .returning();

    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'SETTINGS_UPDATED',
      entityType: 'library_settings',
      entityId: updated.id,
      details: parsed.data,
    });

    res.json(updated);
  } catch (error) {
    console.error('Settings update failed:', error);
    res.status(500).json({ error: 'Unable to update library policy settings.' });
  }
});

// Recent admin audit logs (Admin)
router.get('/activity-logs', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const logs = await db
      .select()
      .from(activityLogs)
      .orderBy(desc(activityLogs.createdAt))
      .limit(50);
    res.json(logs);
  } catch (error) {
    console.error('Failed to load activity logs:', error);
    res.status(500).json({ error: 'Unable to load audit logs.' });
  }
});

// Seed or Clear Demonstration Dataset (Admin)
router.post('/admin/seed-demo', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const result = await seedDemoData(req.profile!.id, req.profile!.email);
    res.json(result);
  } catch (error) {
    console.error('Demo seed failed:', error);
    res.status(500).json({ error: 'Unable to seed demonstration data.' });
  }
});

router.delete('/admin/seed-demo', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const result = await clearDemoData(req.profile!.id, req.profile!.email);
    res.json(result);
  } catch (error) {
    console.error('Demo clear failed:', error);
    res.status(500).json({ error: 'Unable to remove demonstration data.' });
  }
});

export default router;
