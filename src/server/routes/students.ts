import { Router } from 'express';
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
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

const createStudentSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(200),
  usn: z.string().trim().min(3).max(40).toUpperCase(),
  department: z.string().trim().min(2).max(120),
  semester: z.coerce.number().int().min(1).max(10),
  phone: z.string().trim().min(6).max(30),
  accountStatus: z.enum(['active', 'inactive', 'suspended']).optional().default('active'),
});

const updateStudentSchema = createStudentSchema.partial();

const createReservationSchema = z.object({
  bookId: z.string().uuid(),
  studentId: z.string().uuid().optional(),
  notes: z.string().trim().max(300).optional(),
});

const updateReservationSchema = z.object({
  action: z.enum(['approve', 'reject', 'cancel', 'fulfill']),
  notes: z.string().trim().max(300).optional(),
});

// List students (Admin only)
router.get('/students', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    await syncOverdueBorrowings();
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';

    const conditions = [eq(profiles.role, 'student')];
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(profiles.fullName, pattern),
          ilike(profiles.usn, pattern),
          ilike(profiles.email, pattern),
          ilike(profiles.department, pattern)
        )!
      );
    }
    if (status && status !== 'all') {
      conditions.push(eq(profiles.accountStatus, status));
    }
    if (department && department !== 'all') {
      conditions.push(eq(profiles.department, department));
    }

    const students = await db
      .select()
      .from(profiles)
      .where(and(...conditions))
      .orderBy(asc(profiles.fullName));

    // Fetch aggregate borrowing & fine metrics per student
    const borrowingCounts = await db
      .select({
        studentId: borrowings.studentId,
        activeCount: sql<number>`count(*) filter (where ${borrowings.returnDate} is null)::int`,
        overdueCount: sql<number>`count(*) filter (where ${borrowings.returnDate} is null and ${borrowings.dueDate} < now())::int`,
        totalBorrowed: sql<number>`count(*)::int`,
      })
      .from(borrowings)
      .groupBy(borrowings.studentId);

    const fineTotals = await db
      .select({
        studentId: fines.studentId,
        unpaidAmount: sql<string>`coalesce(sum(${fines.amount}) filter (where ${fines.status} = 'unpaid'), 0)::text`,
      })
      .from(fines)
      .groupBy(fines.studentId);

    const borrMap = new Map(borrowingCounts.map((b) => [b.studentId, b]));
    const fineMap = new Map(fineTotals.map((f) => [f.studentId, Number(f.unpaidAmount)]));

    const result = students.map((s) => {
      const metrics = borrMap.get(s.id);
      return {
        ...s,
        activeBorrowings: metrics?.activeCount ?? 0,
        overdueBorrowings: metrics?.overdueCount ?? 0,
        totalBorrowings: metrics?.totalBorrowed ?? 0,
        unpaidFines: fineMap.get(s.id) ?? 0,
      };
    });

    res.json(result);
  } catch (error) {
    console.error('Failed to load students:', error);
    res.status(500).json({ error: 'Unable to load student directory.' });
  }
});

// Get single student details + current borrowings + history + fines (Admin or self)
router.get('/students/:id', requireAuth, async (req: AuthRequest, res) => {
  const { id } = req.params;
  if (!z.string().uuid().safeParse(id).success) {
    return res.status(400).json({ error: 'Invalid student ID.' });
  }

  if (req.profile!.role !== 'admin' && req.profile!.id !== id) {
    return res.status(403).json({ error: 'You are not permitted to view another student profile.' });
  }

  try {
    await syncOverdueBorrowings();
    const settings = await getLibrarySettings();
    const dailyRate = Number(settings.dailyFineRate);

    const [student] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, id))
      .limit(1);

    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const allBorrowings = await db
      .select({
        id: borrowings.id,
        copyId: borrowings.copyId,
        bookId: borrowings.bookId,
        issueDate: borrowings.issueDate,
        dueDate: borrowings.dueDate,
        returnDate: borrowings.returnDate,
        status: borrowings.status,
        accessionNumber: bookCopies.accessionNumber,
        bookTitle: books.title,
        bookAuthor: books.author,
        bookIsbn: books.isbn,
      })
      .from(borrowings)
      .innerJoin(bookCopies, eq(borrowings.copyId, bookCopies.id))
      .innerJoin(books, eq(borrowings.bookId, books.id))
      .where(eq(borrowings.studentId, id))
      .orderBy(desc(borrowings.issueDate));

    const enrichedBorrowings = allBorrowings.map((b) => {
      const overdue = !b.returnDate
        ? calculateOverdueInfo(new Date(b.dueDate), new Date(), dailyRate)
        : { overdueDays: 0, fineAmount: 0, isOverdue: false };
      return { ...b, ...overdue };
    });

    const studentFines = await db
      .select({
        id: fines.id,
        borrowingId: fines.borrowingId,
        amount: fines.amount,
        overdueDays: fines.overdueDays,
        status: fines.status,
        paidAt: fines.paidAt,
        createdAt: fines.createdAt,
        bookTitle: books.title,
        accessionNumber: bookCopies.accessionNumber,
      })
      .from(fines)
      .innerJoin(borrowings, eq(fines.borrowingId, borrowings.id))
      .innerJoin(books, eq(borrowings.bookId, books.id))
      .innerJoin(bookCopies, eq(borrowings.copyId, bookCopies.id))
      .where(eq(fines.studentId, id))
      .orderBy(desc(fines.createdAt));

    res.json({
      student,
      currentBorrowings: enrichedBorrowings.filter((b) => !b.returnDate),
      overdueBorrowings: enrichedBorrowings.filter((b) => !b.returnDate && b.isOverdue),
      borrowingHistory: enrichedBorrowings,
      fines: studentFines,
    });
  } catch (error) {
    console.error('Failed to fetch student details:', error);
    res.status(500).json({ error: 'Unable to load student details.' });
  }
});

// Add student (Admin only)
router.post('/students', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const parsed = createStudentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student fields.' });
  }

  try {
    const [created] = await db
      .insert(profiles)
      .values({
        ...parsed.data,
        email: parsed.data.email.toLowerCase(),
        role: 'student',
        isDemo: false,
      })
      .returning();

    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'STUDENT_CREATED',
      entityType: 'student',
      entityId: created.id,
      details: { fullName: created.fullName, usn: created.usn },
    });

    res.status(201).json(created);
  } catch (error: unknown) {
    console.error('Student creation failed:', error);
    const pgErr = error as { code?: string };
    if (pgErr.code === '23505') {
      return res.status(409).json({ error: 'A student with that email or USN already exists.' });
    }
    res.status(500).json({ error: 'Unable to register student.' });
  }
});

// Edit or activate/deactivate student (Admin only)
router.patch('/students/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const { id } = req.params;
  if (!z.string().uuid().safeParse(id).success) {
    return res.status(400).json({ error: 'Invalid student ID.' });
  }

  const parsed = updateStudentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student update.' });
  }

  try {
    const [updated] = await db
      .update(profiles)
      .set({
        ...parsed.data,
        email: parsed.data.email ? parsed.data.email.toLowerCase() : undefined,
        updatedAt: new Date(),
      })
      .where(and(eq(profiles.id, id), eq(profiles.role, 'student')))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'STUDENT_UPDATED',
      entityType: 'student',
      entityId: updated.id,
      details: { usn: updated.usn, accountStatus: updated.accountStatus },
    });

    res.json(updated);
  } catch (error: unknown) {
    console.error('Student update failed:', error);
    const pgErr = error as { code?: string };
    if (pgErr.code === '23505') {
      return res.status(409).json({ error: 'Another user already has this email or USN.' });
    }
    res.status(500).json({ error: 'Unable to update student.' });
  }
});

// List reservations (Admin sees all; Student sees strictly their own)
router.get('/reservations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const conditions = [];
    if (req.profile!.role !== 'admin') {
      conditions.push(eq(reservations.studentId, req.profile!.id));
    }
    if (status && status !== 'all') {
      conditions.push(eq(reservations.status, status));
    }

    const rows = await db
      .select({
        id: reservations.id,
        bookId: reservations.bookId,
        copyId: reservations.copyId,
        studentId: reservations.studentId,
        status: reservations.status,
        queuePosition: reservations.queuePosition,
        requestedAt: reservations.requestedAt,
        approvedAt: reservations.approvedAt,
        expiresAt: reservations.expiresAt,
        notes: reservations.notes,
        isDemo: reservations.isDemo,
        bookTitle: books.title,
        bookAuthor: books.author,
        bookIsbn: books.isbn,
        studentName: profiles.fullName,
        studentUsn: profiles.usn,
        studentEmail: profiles.email,
        accessionNumber: bookCopies.accessionNumber,
      })
      .from(reservations)
      .innerJoin(books, eq(reservations.bookId, books.id))
      .innerJoin(profiles, eq(reservations.studentId, profiles.id))
      .leftJoin(bookCopies, eq(reservations.copyId, bookCopies.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(reservations.requestedAt));

    res.json(rows);
  } catch (error) {
    console.error('Failed to list reservations:', error);
    res.status(500).json({ error: 'Unable to load reservations.' });
  }
});

// Create reservation (Student or Admin)
router.post('/reservations', requireAuth, async (req: AuthRequest, res) => {
  const parsed = createReservationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reservation request.' });
  }

  const targetStudentId =
    req.profile!.role === 'admin' && parsed.data.studentId
      ? parsed.data.studentId
      : req.profile!.id;

  try {
    const settings = await getLibrarySettings();

    const [student] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, targetStudentId))
      .limit(1);

    if (!student || student.accountStatus !== 'active') {
      return res.status(403).json({ error: 'Only active patron accounts may place reservations.' });
    }

    const [book] = await db
      .select()
      .from(books)
      .where(eq(books.id, parsed.data.bookId))
      .limit(1);

    if (!book) {
      return res.status(404).json({ error: 'Book not found.' });
    }

    // Check if student already holds an active borrowing for this book
    const alreadyBorrowed = await db
      .select({ id: borrowings.id })
      .from(borrowings)
      .where(
        and(
          eq(borrowings.studentId, targetStudentId),
          eq(borrowings.bookId, parsed.data.bookId),
          isNull(borrowings.returnDate)
        )
      )
      .limit(1);

    if (alreadyBorrowed.length > 0) {
      return res.status(409).json({ error: 'You already have an active borrowing for this title.' });
    }

    // Check duplicate active reservation for this book
    const existingRes = await db
      .select({ id: reservations.id })
      .from(reservations)
      .where(
        and(
          eq(reservations.studentId, targetStudentId),
          eq(reservations.bookId, parsed.data.bookId),
          inArray(reservations.status, ['pending', 'approved'])
        )
      )
      .limit(1);

    if (existingRes.length > 0) {
      return res.status(409).json({ error: 'You already have an active reservation for this book.' });
    }

    // Check max active reservations rule
    const activeResCount = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(reservations)
      .where(
        and(
          eq(reservations.studentId, targetStudentId),
          inArray(reservations.status, ['pending', 'approved'])
        )
      );

    if ((activeResCount[0]?.count ?? 0) >= settings.maxActiveReservations) {
      return res.status(409).json({
        error: `Reservation limit reached (maximum ${settings.maxActiveReservations} active reservations allowed).`,
      });
    }

    // Check total active borrowings + reservations against policy if needed, and compute queue position
    const pendingQueue = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(reservations)
      .where(
        and(
          eq(reservations.bookId, parsed.data.bookId),
          inArray(reservations.status, ['pending', 'approved'])
        )
      );

    const queuePosition = (pendingQueue[0]?.count ?? 0) + 1;

    const [created] = await db
      .insert(reservations)
      .values({
        bookId: parsed.data.bookId,
        studentId: targetStudentId,
        status: 'pending',
        queuePosition,
        notes: parsed.data.notes || null,
        isDemo: false,
      })
      .returning();

    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'RESERVATION_CREATED',
      entityType: 'reservation',
      entityId: created.id,
      details: { bookTitle: book.title, queuePosition },
    });

    res.status(201).json(created);
  } catch (error) {
    console.error('Failed to create reservation:', error);
    res.status(500).json({ error: 'Unable to place book reservation.' });
  }
});

// Update reservation: approve / reject / cancel (Admin: approve, reject, cancel; Student: cancel own)
router.patch('/reservations/:id', requireAuth, async (req: AuthRequest, res) => {
  const { id } = req.params;
  if (!z.string().uuid().safeParse(id).success) {
    return res.status(400).json({ error: 'Invalid reservation ID.' });
  }

  const parsed = updateReservationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reservation action.' });
  }

  const { action, notes } = parsed.data;
  const isAdmin = req.profile!.role === 'admin';

  if ((action === 'approve' || action === 'reject' || action === 'fulfill') && !isAdmin) {
    return res.status(403).json({ error: 'Only administrators can approve, reject, or fulfill reservations.' });
  }

  try {
    const settings = await getLibrarySettings();

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(reservations)
        .where(eq(reservations.id, id))
        .limit(1);

      if (!existing) {
        throw Object.assign(new Error('Reservation not found.'), { statusCode: 404 });
      }

      if (!isAdmin && existing.studentId !== req.profile!.id) {
        throw Object.assign(new Error('You may only cancel your own reservations.'), { statusCode: 403 });
      }

      if (action === 'cancel') {
        if (!['pending', 'approved'].includes(existing.status)) {
          throw Object.assign(new Error('Only pending or approved reservations can be cancelled.'), { statusCode: 409 });
        }
        if (existing.copyId) {
          await tx
            .update(bookCopies)
            .set({ status: 'available' })
            .where(and(eq(bookCopies.id, existing.copyId), eq(bookCopies.status, 'reserved')));
        }
        const [cancelled] = await tx
          .update(reservations)
          .set({ status: 'cancelled', notes: notes ?? existing.notes })
          .where(eq(reservations.id, id))
          .returning();
        return cancelled;
      }

      if (action === 'reject') {
        if (existing.copyId) {
          await tx
            .update(bookCopies)
            .set({ status: 'available' })
            .where(and(eq(bookCopies.id, existing.copyId), eq(bookCopies.status, 'reserved')));
        }
        const [rejected] = await tx
          .update(reservations)
          .set({
            status: 'rejected',
            handledById: req.profile!.id,
            notes: notes ?? existing.notes,
          })
          .where(eq(reservations.id, id))
          .returning();
        return rejected;
      }

      if (action === 'approve') {
        if (existing.status !== 'pending') {
          throw Object.assign(new Error('Only pending reservations can be approved.'), { statusCode: 409 });
        }

        // Find an available physical copy to hold
        const [availableCopy] = await tx
          .select()
          .from(bookCopies)
          .where(and(eq(bookCopies.bookId, existing.bookId), eq(bookCopies.status, 'available')))
          .limit(1);

        if (!availableCopy) {
          throw Object.assign(
            new Error('No available physical copy to assign right now. It will auto-assign when a copy is returned.'),
            { statusCode: 409 }
          );
        }

        await tx
          .update(bookCopies)
          .set({ status: 'reserved' })
          .where(eq(bookCopies.id, availableCopy.id));

        const expiresAt = new Date(Date.now() + settings.reservationHoldHours * 60 * 60 * 1000);
        const [approved] = await tx
          .update(reservations)
          .set({
            status: 'approved',
            copyId: availableCopy.id,
            approvedAt: new Date(),
            expiresAt,
            handledById: req.profile!.id,
            notes: notes ?? `Held copy ${availableCopy.accessionNumber}`,
          })
          .where(eq(reservations.id, id))
          .returning();
        return approved;
      }

      const [fulfilled] = await tx
        .update(reservations)
        .set({ status: 'fulfilled', handledById: req.profile!.id })
        .where(eq(reservations.id, id))
        .returning();
      return fulfilled;
    });

    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: `RESERVATION_${action.toUpperCase()}`,
      entityType: 'reservation',
      entityId: updated.id,
    });

    res.json(updated);
  } catch (error: unknown) {
    console.error('Reservation update failed:', error);
    const err = error as { statusCode?: number; message?: string };
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    res.status(500).json({ error: 'Unable to update reservation.' });
  }
});

export default router;
