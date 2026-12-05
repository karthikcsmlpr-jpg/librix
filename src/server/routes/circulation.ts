import { Router } from 'express';
import { and, asc, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  bookCopies,
  books,
  borrowings,
  fines,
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

const router = Router();

const issueSchema = z.object({
  copyId: z.string().uuid(),
  studentId: z.string().uuid(),
  dueDate: z.string().datetime().optional(),
  notes: z.string().trim().max(400).optional(),
});

const returnSchema = z.object({
  copyId: z.string().uuid(),
  notes: z.string().trim().max(400).optional(),
});

const fineActionSchema = z.object({
  status: z.enum(['paid', 'waived']),
  notes: z.string().trim().max(300).optional(),
});

// QR Token or Accession Number lookup (Admin only for circulation counter)
router.get('/copies/lookup', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const rawQuery =
    (typeof req.query.token === 'string' && req.query.token.trim()) ||
    (typeof req.query.accession === 'string' && req.query.accession.trim()) ||
    (typeof req.query.q === 'string' && req.query.q.trim()) ||
    '';

  if (!rawQuery) {
    return res.status(400).json({ error: 'Provide a QR token or accession number to look up.' });
  }

  try {
    await syncOverdueBorrowings();
    const settings = await getLibrarySettings();

    const [copy] = await db
      .select({
        id: bookCopies.id,
        bookId: bookCopies.bookId,
        accessionNumber: bookCopies.accessionNumber,
        qrToken: bookCopies.qrToken,
        status: bookCopies.status,
        conditionNotes: bookCopies.conditionNotes,
        addedDate: bookCopies.addedDate,
        bookTitle: books.title,
        bookAuthor: books.author,
        bookIsbn: books.isbn,
        bookPublisher: books.publisher,
        bookCoverImage: books.coverImage,
        shelfLocation: books.shelfLocation,
      })
      .from(bookCopies)
      .innerJoin(books, eq(bookCopies.bookId, books.id))
      .where(
        or(
          eq(bookCopies.qrToken, rawQuery),
          ilike(bookCopies.accessionNumber, rawQuery)
        )
      )
      .limit(1);

    if (!copy) {
      return res.status(404).json({ error: 'No physical copy matched that QR code or accession number.' });
    }

    const [activeBorrowing] = await db
      .select({
        id: borrowings.id,
        issueDate: borrowings.issueDate,
        dueDate: borrowings.dueDate,
        status: borrowings.status,
        notes: borrowings.notes,
        studentId: profiles.id,
        studentName: profiles.fullName,
        studentEmail: profiles.email,
        studentUsn: profiles.usn,
        studentDepartment: profiles.department,
      })
      .from(borrowings)
      .innerJoin(profiles, eq(borrowings.studentId, profiles.id))
      .where(and(eq(borrowings.copyId, copy.id), isNull(borrowings.returnDate)))
      .limit(1);

    let overduePreview = { overdueDays: 0, fineAmount: 0, isOverdue: false };
    if (activeBorrowing) {
      overduePreview = calculateOverdueInfo(
        new Date(activeBorrowing.dueDate),
        new Date(),
        Number(settings.dailyFineRate)
      );
    }

    const activeReservation = await db
      .select({
        id: reservations.id,
        status: reservations.status,
        studentId: profiles.id,
        studentName: profiles.fullName,
        studentUsn: profiles.usn,
        expiresAt: reservations.expiresAt,
      })
      .from(reservations)
      .innerJoin(profiles, eq(reservations.studentId, profiles.id))
      .where(
        and(
          eq(reservations.bookId, copy.bookId),
          or(
            eq(reservations.copyId, copy.id),
            eq(reservations.status, 'pending')
          )
        )
      )
      .orderBy(asc(reservations.requestedAt))
      .limit(1);

    res.json({
      copy,
      activeBorrowing: activeBorrowing
        ? { ...activeBorrowing, ...overduePreview }
        : null,
      activeReservation: activeReservation[0] ?? null,
      policy: {
        borrowingDurationDays: settings.borrowingDurationDays,
        dailyFineRate: Number(settings.dailyFineRate),
        maxBooksPerStudent: settings.maxBooksPerStudent,
      },
    });
  } catch (error) {
    console.error('Copy lookup failed:', error);
    res.status(500).json({ error: 'Failed to look up physical copy.' });
  }
});

// Issue book copy transactionally (Admin only)
router.post('/circulation/issue', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const parsed = issueSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid issue request.' });
  }

  try {
    const settings = await getLibrarySettings();
    const { copyId, studentId, dueDate, notes } = parsed.data;

    const result = await db.transaction(async (tx) => {
      // Lock physical copy row FOR UPDATE to prevent concurrent double-issuing
      const lockedCopyRes = await tx.execute(
        sql`SELECT id, book_id, accession_number, status FROM book_copies WHERE id = ${copyId}::uuid FOR UPDATE`
      );
      const lockedCopy = lockedCopyRes.rows[0] as
        | { id: string; book_id: string; accession_number: string; status: string }
        | undefined;

      if (!lockedCopy) {
        throw Object.assign(new Error('Physical copy not found.'), { statusCode: 404 });
      }

      if (lockedCopy.status !== 'available' && lockedCopy.status !== 'reserved') {
        throw Object.assign(
          new Error(`Cannot issue copy: current status is "${lockedCopy.status}".`),
          { statusCode: 409 }
        );
      }

      // Lock student profile row
      const lockedStudentRes = await tx.execute(
        sql`SELECT id, full_name, usn, role, account_status FROM profiles WHERE id = ${studentId}::uuid FOR UPDATE`
      );
      const student = lockedStudentRes.rows[0] as
        | { id: string; full_name: string; usn: string | null; role: string; account_status: string }
        | undefined;

      if (!student) {
        throw Object.assign(new Error('Student record not found.'), { statusCode: 404 });
      }
      if (student.account_status !== 'active') {
        throw Object.assign(
          new Error(`Cannot issue book: student account is ${student.account_status}.`),
          { statusCode: 403 }
        );
      }

      // Verify no active borrowing exists for this copy
      const existingCopyBorrowing = await tx
        .select({ id: borrowings.id })
        .from(borrowings)
        .where(and(eq(borrowings.copyId, copyId), isNull(borrowings.returnDate)))
        .limit(1);

      if (existingCopyBorrowing.length > 0) {
        throw Object.assign(
          new Error('This physical copy already has an active borrowing record.'),
          { statusCode: 409 }
        );
      }

      // Check if copy is reserved specifically for someone else
      if (lockedCopy.status === 'reserved') {
        const [hold] = await tx
          .select()
          .from(reservations)
          .where(
            and(
              eq(reservations.copyId, copyId),
              eq(reservations.status, 'approved')
            )
          )
          .limit(1);

        if (hold && hold.studentId !== studentId) {
          throw Object.assign(
            new Error('This copy is currently held on an approved reservation for another student.'),
            { statusCode: 409 }
          );
        }
      }

      // Enforce student borrowing limit
      const activeCountRes = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(borrowings)
        .where(and(eq(borrowings.studentId, studentId), isNull(borrowings.returnDate)));

      if ((activeCountRes[0]?.count ?? 0) >= settings.maxBooksPerStudent) {
        throw Object.assign(
          new Error(
            `Student has reached the maximum active limit of ${settings.maxBooksPerStudent} borrowed books.`
          ),
          { statusCode: 409 }
        );
      }

      const computedDueDate = dueDate
        ? new Date(dueDate)
        : new Date(Date.now() + settings.borrowingDurationDays * 24 * 60 * 60 * 1000);

      const [createdBorrowing] = await tx
        .insert(borrowings)
        .values({
          copyId: lockedCopy.id,
          bookId: lockedCopy.book_id,
          studentId,
          issuedById: req.profile!.id,
          issueDate: new Date(),
          dueDate: computedDueDate,
          status: 'active',
          notes: notes || null,
          isDemo: false,
        })
        .returning();

      await tx
        .update(bookCopies)
        .set({ status: 'issued' })
        .where(eq(bookCopies.id, lockedCopy.id));

      // Fulfill any matching pending or approved reservation by this student for this book
      await tx
        .update(reservations)
        .set({
          status: 'fulfilled',
          copyId: lockedCopy.id,
          handledById: req.profile!.id,
        })
        .where(
          and(
            eq(reservations.bookId, lockedCopy.book_id),
            eq(reservations.studentId, studentId),
            or(
              eq(reservations.status, 'pending'),
              eq(reservations.status, 'approved')
            )
          )
        );

      return { borrowing: createdBorrowing, studentName: student.full_name, accessionNumber: lockedCopy.accession_number };
    });

    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'BOOK_ISSUED',
      entityType: 'borrowing',
      entityId: result.borrowing.id,
      details: {
        accessionNumber: result.accessionNumber,
        studentName: result.studentName,
        dueDate: result.borrowing.dueDate,
      },
    });

    res.status(201).json(result.borrowing);
  } catch (error: unknown) {
    console.error('Circulation issue failed:', error);
    const err = error as { statusCode?: number; message?: string };
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    res.status(500).json({ error: 'Unable to complete book issue transaction.' });
  }
});

// Return book copy transactionally (Admin only)
router.post('/circulation/return', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const parsed = returnSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid return request.' });
  }

  try {
    const settings = await getLibrarySettings();
    const { copyId, notes } = parsed.data;

    const result = await db.transaction(async (tx) => {
      const lockedCopyRes = await tx.execute(
        sql`SELECT id, book_id, accession_number, status FROM book_copies WHERE id = ${copyId}::uuid FOR UPDATE`
      );
      const lockedCopy = lockedCopyRes.rows[0] as
        | { id: string; book_id: string; accession_number: string; status: string }
        | undefined;

      if (!lockedCopy) {
        throw Object.assign(new Error('Physical copy not found.'), { statusCode: 404 });
      }

      const [activeBorrowing] = await tx
        .select()
        .from(borrowings)
        .where(and(eq(borrowings.copyId, copyId), isNull(borrowings.returnDate)))
        .limit(1);

      if (!activeBorrowing) {
        throw Object.assign(
          new Error('No active borrowing record exists for this physical copy.'),
          { statusCode: 409 }
        );
      }

      const returnTime = new Date();
      const dailyRate = Number(settings.dailyFineRate);
      const overdueInfo = calculateOverdueInfo(
        new Date(activeBorrowing.dueDate),
        returnTime,
        dailyRate
      );

      const [updatedBorrowing] = await tx
        .update(borrowings)
        .set({
          returnDate: returnTime,
          returnedById: req.profile!.id,
          status: 'returned',
          notes: notes ? `${activeBorrowing.notes ? activeBorrowing.notes + ' | ' : ''}${notes}` : activeBorrowing.notes,
        })
        .where(eq(borrowings.id, activeBorrowing.id))
        .returning();

      let createdFine = null;
      if (overdueInfo.fineAmount > 0) {
        const [fineRow] = await tx
          .insert(fines)
          .values({
            borrowingId: activeBorrowing.id,
            studentId: activeBorrowing.studentId,
            amount: overdueInfo.fineAmount.toFixed(2),
            overdueDays: overdueInfo.overdueDays,
            dailyRate: dailyRate.toFixed(2),
            status: 'unpaid',
            notes: `Auto-assessed on return (${overdueInfo.overdueDays} overdue day${overdueInfo.overdueDays === 1 ? '' : 's'})`,
            isDemo: false,
          })
          .returning();
        createdFine = fineRow;
      }

      // Check reservation queue priority: assign copy to oldest pending reservation if one exists
      const [nextPendingReservation] = await tx
        .select()
        .from(reservations)
        .where(
          and(
            eq(reservations.bookId, lockedCopy.book_id),
            eq(reservations.status, 'pending')
          )
        )
        .orderBy(asc(reservations.requestedAt))
        .limit(1);

      let nextCopyStatus: 'available' | 'reserved' = 'available';
      let assignedReservation = null;

      if (nextPendingReservation) {
        nextCopyStatus = 'reserved';
        const expiresAt = new Date(
          Date.now() + settings.reservationHoldHours * 60 * 60 * 1000
        );
        const [approvedRes] = await tx
          .update(reservations)
          .set({
            status: 'approved',
            copyId: lockedCopy.id,
            approvedAt: returnTime,
            expiresAt,
            handledById: req.profile!.id,
            notes: `Automatically held from returned copy ${lockedCopy.accession_number}`,
          })
          .where(eq(reservations.id, nextPendingReservation.id))
          .returning();
        assignedReservation = approvedRes;
      }

      await tx
        .update(bookCopies)
        .set({ status: nextCopyStatus })
        .where(eq(bookCopies.id, lockedCopy.id));

      return {
        borrowing: updatedBorrowing,
        fine: createdFine,
        overdueInfo,
        nextCopyStatus,
        assignedReservation,
        accessionNumber: lockedCopy.accession_number,
      };
    });

    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'BOOK_RETURNED',
      entityType: 'borrowing',
      entityId: result.borrowing.id,
      details: {
        accessionNumber: result.accessionNumber,
        overdueDays: result.overdueInfo.overdueDays,
        fineAmount: result.overdueInfo.fineAmount,
        nextCopyStatus: result.nextCopyStatus,
      },
    });

    res.json(result);
  } catch (error: unknown) {
    console.error('Circulation return failed:', error);
    const err = error as { statusCode?: number; message?: string };
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    res.status(500).json({ error: 'Unable to complete book return transaction.' });
  }
});

// List borrowings (Admin sees all; Student sees strictly their own)
router.get('/borrowings', requireAuth, async (req: AuthRequest, res) => {
  try {
    await syncOverdueBorrowings();
    const settings = await getLibrarySettings();
    const dailyRate = Number(settings.dailyFineRate);

    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    const conditions = [];
    if (req.profile!.role !== 'admin') {
      conditions.push(eq(borrowings.studentId, req.profile!.id));
    }
    if (status && status !== 'all') {
      if (status === 'current') {
        conditions.push(isNull(borrowings.returnDate));
      } else {
        conditions.push(eq(borrowings.status, status));
      }
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(books.title, pattern),
          ilike(bookCopies.accessionNumber, pattern),
          ilike(profiles.fullName, pattern),
          ilike(profiles.usn, pattern)
        )
      );
    }

    const rows = await db
      .select({
        id: borrowings.id,
        copyId: borrowings.copyId,
        bookId: borrowings.bookId,
        studentId: borrowings.studentId,
        issueDate: borrowings.issueDate,
        dueDate: borrowings.dueDate,
        returnDate: borrowings.returnDate,
        status: borrowings.status,
        notes: borrowings.notes,
        isDemo: borrowings.isDemo,
        accessionNumber: bookCopies.accessionNumber,
        bookTitle: books.title,
        bookAuthor: books.author,
        bookIsbn: books.isbn,
        studentName: profiles.fullName,
        studentUsn: profiles.usn,
        studentEmail: profiles.email,
        studentDepartment: profiles.department,
        fineId: fines.id,
        fineAmount: fines.amount,
        fineStatus: fines.status,
      })
      .from(borrowings)
      .innerJoin(bookCopies, eq(borrowings.copyId, bookCopies.id))
      .innerJoin(books, eq(borrowings.bookId, books.id))
      .innerJoin(profiles, eq(borrowings.studentId, profiles.id))
      .leftJoin(fines, eq(borrowings.id, fines.borrowingId))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(borrowings.issueDate));

    const enriched = rows.map((row) => {
      const overdue = !row.returnDate
        ? calculateOverdueInfo(new Date(row.dueDate), new Date(), dailyRate)
        : { overdueDays: 0, fineAmount: Number(row.fineAmount || 0), isOverdue: false };
      return {
        ...row,
        overdueDays: overdue.overdueDays,
        accruedFine: overdue.fineAmount,
      };
    });

    const total = enriched.length;
    res.json({
      items: enriched.slice(offset, offset + limit),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error('Failed to load borrowings:', error);
    res.status(500).json({ error: 'Unable to load borrowing records.' });
  }
});

// List fines (Admin sees all; Student sees strictly their own)
router.get('/fines', requireAuth, async (req: AuthRequest, res) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const conditions = [];
    if (req.profile!.role !== 'admin') {
      conditions.push(eq(fines.studentId, req.profile!.id));
    }
    if (status && status !== 'all') {
      conditions.push(eq(fines.status, status));
    }

    const rows = await db
      .select({
        id: fines.id,
        borrowingId: fines.borrowingId,
        studentId: fines.studentId,
        amount: fines.amount,
        overdueDays: fines.overdueDays,
        dailyRate: fines.dailyRate,
        status: fines.status,
        paidAt: fines.paidAt,
        notes: fines.notes,
        createdAt: fines.createdAt,
        isDemo: fines.isDemo,
        studentName: profiles.fullName,
        studentUsn: profiles.usn,
        studentEmail: profiles.email,
        bookTitle: books.title,
        accessionNumber: bookCopies.accessionNumber,
        issueDate: borrowings.issueDate,
        dueDate: borrowings.dueDate,
        returnDate: borrowings.returnDate,
      })
      .from(fines)
      .innerJoin(profiles, eq(fines.studentId, profiles.id))
      .innerJoin(borrowings, eq(fines.borrowingId, borrowings.id))
      .innerJoin(books, eq(borrowings.bookId, books.id))
      .innerJoin(bookCopies, eq(borrowings.copyId, bookCopies.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(fines.createdAt));

    res.json(rows);
  } catch (error) {
    console.error('Failed to load fines:', error);
    res.status(500).json({ error: 'Unable to load fines.' });
  }
});

// Mark fine paid or waived (Admin)
router.patch('/fines/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const { id } = req.params;
  if (!z.string().uuid().safeParse(id).success) {
    return res.status(400).json({ error: 'Invalid fine ID.' });
  }

  const parsed = fineActionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid fine action.' });
  }

  try {
    const [updated] = await db
      .update(fines)
      .set({
        status: parsed.data.status,
        paidAt: new Date(),
        collectedById: req.profile!.id,
        notes: parsed.data.notes || undefined,
      })
      .where(eq(fines.id, id))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Fine record not found.' });
    }

    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: parsed.data.status === 'paid' ? 'FINE_PAID' : 'FINE_WAIVED',
      entityType: 'fine',
      entityId: updated.id,
      details: { amount: updated.amount },
    });

    res.json(updated);
  } catch (error) {
    console.error('Failed to update fine:', error);
    res.status(500).json({ error: 'Unable to update fine status.' });
  }
});

export default router;
