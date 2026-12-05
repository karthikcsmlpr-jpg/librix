import { Router } from 'express';
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import { bookCopies, books, borrowings, categories, reservations } from '../../db/schema.ts';
import { AuthRequest, requireAdmin, requireAuth } from '../../middleware/auth.ts';
import { generateAccessionNumber, generateQrToken, logActivity } from '../../db/helpers.ts';

const router = Router();

const safeImageSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('/src/assets/') ||
      val.startsWith('https://') ||
      val.startsWith('http://'),
    'Cover image must be a valid asset path or HTTP/HTTPS URL.'
  )
  .optional()
  .nullable();

const bookCreateSchema = z.object({
  isbn: z.string().trim().min(5).max(32),
  title: z.string().trim().min(1).max(300),
  author: z.string().trim().min(1).max(300),
  publisher: z.string().trim().min(1).max(200),
  categoryId: z.string().uuid(),
  publicationYear: z.coerce.number().int().min(1450).max(2100),
  description: z.string().trim().max(3000).optional().default(''),
  coverImage: safeImageSchema,
  language: z.string().trim().min(1).max(60).optional().default('English'),
  shelfLocation: z.string().trim().max(100).optional().nullable(),
  initialCopies: z.coerce.number().int().min(1).max(50).optional().default(1),
});

const bookUpdateSchema = bookCreateSchema.omit({ initialCopies: true }).partial();

const categoryCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(2).max(20).toUpperCase(),
  description: z.string().trim().max(400).optional(),
});

const addCopiesSchema = z.object({
  count: z.coerce.number().int().min(1).max(50),
  accessionPrefix: z.string().trim().min(2).max(16).optional().default('LIB'),
  conditionNotes: z.string().trim().max(300).optional(),
});

const updateCopySchema = z.object({
  status: z.enum(['available', 'issued', 'reserved', 'lost', 'damaged']).optional(),
  conditionNotes: z.string().trim().max(300).optional().nullable(),
});

// List categories with book count
router.get('/categories', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: categories.id,
        name: categories.name,
        code: categories.code,
        description: categories.description,
        createdAt: categories.createdAt,
        bookCount: sql<number>`count(${books.id})::int`,
      })
      .from(categories)
      .leftJoin(books, eq(categories.id, books.categoryId))
      .groupBy(categories.id)
      .orderBy(asc(categories.name));

    res.json(rows);
  } catch (error) {
    console.error('Failed to list categories:', error);
    res.status(500).json({ error: 'Unable to load book categories.' });
  }
});

// Create category (Admin)
router.post('/categories', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const parsed = categoryCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category data.' });
  }

  try {
    const [created] = await db.insert(categories).values(parsed.data).returning();
    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'CATEGORY_CREATED',
      entityType: 'category',
      entityId: created.id,
      details: { name: created.name, code: created.code },
    });
    res.status(201).json(created);
  } catch (error: unknown) {
    console.error('Category creation failed:', error);
    const pgErr = error as { code?: string };
    if (pgErr.code === '23505') {
      return res.status(409).json({ error: 'A category with that name or code already exists.' });
    }
    res.status(500).json({ error: 'Failed to create category.' });
  }
});

// List books with search, category filter, sorting, pagination, and real copy counts
router.get('/books', requireAuth, async (req: AuthRequest, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId.trim() : '';
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'createdAt';
    const sortOrder = req.query.sortOrder === 'asc' ? 'asc' : 'desc';
    const availableOnly = req.query.availableOnly === 'true';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 12));
    const offset = (page - 1) * limit;

    const conditions = [];
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(books.title, pattern),
          ilike(books.author, pattern),
          ilike(books.isbn, pattern),
          ilike(books.publisher, pattern)
        )
      );
    }
    if (categoryId && categoryId !== 'all') {
      conditions.push(eq(books.categoryId, categoryId));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const allMatchingBooks = await db
      .select({
        id: books.id,
        isbn: books.isbn,
        title: books.title,
        author: books.author,
        publisher: books.publisher,
        categoryId: books.categoryId,
        categoryName: categories.name,
        categoryCode: categories.code,
        publicationYear: books.publicationYear,
        description: books.description,
        coverImage: books.coverImage,
        language: books.language,
        shelfLocation: books.shelfLocation,
        isDemo: books.isDemo,
        createdAt: books.createdAt,
        totalCopies: sql<number>`count(${bookCopies.id})::int`,
        availableCopies: sql<number>`count(${bookCopies.id}) filter (where ${bookCopies.status} = 'available')::int`,
        issuedCopies: sql<number>`count(${bookCopies.id}) filter (where ${bookCopies.status} = 'issued')::int`,
        reservedCopies: sql<number>`count(${bookCopies.id}) filter (where ${bookCopies.status} = 'reserved')::int`,
      })
      .from(books)
      .leftJoin(categories, eq(books.categoryId, categories.id))
      .leftJoin(bookCopies, eq(books.id, bookCopies.bookId))
      .where(whereClause)
      .groupBy(books.id, categories.id)
      .orderBy(
        sortBy === 'publicationYear'
          ? sortOrder === 'asc'
            ? asc(books.publicationYear)
            : desc(books.publicationYear)
          : sortBy === 'title'
            ? sortOrder === 'asc'
              ? asc(books.title)
              : desc(books.title)
            : sortOrder === 'asc'
              ? asc(books.createdAt)
              : desc(books.createdAt)
      );

    const filtered = availableOnly
      ? allMatchingBooks.filter((b) => b.availableCopies > 0)
      : allMatchingBooks;

    const total = filtered.length;
    const items = filtered.slice(offset, offset + limit);

    res.json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error('Failed to query books:', error);
    res.status(500).json({ error: 'Unable to fetch book catalogue.' });
  }
});

// Get book details + physical copies
router.get('/books/:id', requireAuth, async (req: AuthRequest, res) => {
  const { id } = req.params;
  if (!z.string().uuid().safeParse(id).success) {
    return res.status(400).json({ error: 'Invalid book identifier.' });
  }

  try {
    const [bookRow] = await db
      .select({
        id: books.id,
        isbn: books.isbn,
        title: books.title,
        author: books.author,
        publisher: books.publisher,
        categoryId: books.categoryId,
        categoryName: categories.name,
        categoryCode: categories.code,
        publicationYear: books.publicationYear,
        description: books.description,
        coverImage: books.coverImage,
        language: books.language,
        shelfLocation: books.shelfLocation,
        isDemo: books.isDemo,
        createdAt: books.createdAt,
      })
      .from(books)
      .leftJoin(categories, eq(books.categoryId, categories.id))
      .where(eq(books.id, id))
      .limit(1);

    if (!bookRow) {
      return res.status(404).json({ error: 'Book not found.' });
    }

    const copies = await db
      .select()
      .from(bookCopies)
      .where(eq(bookCopies.bookId, id))
      .orderBy(asc(bookCopies.accessionNumber));

    const activeReservationCount = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(reservations)
      .where(
        and(
          eq(reservations.bookId, id),
          inArray(reservations.status, ['pending', 'approved'])
        )
      );

    const isAdmin = req.profile!.role === 'admin';

    res.json({
      ...bookRow,
      totalCopies: copies.length,
      availableCopies: copies.filter((c) => c.status === 'available').length,
      issuedCopies: copies.filter((c) => c.status === 'issued').length,
      reservedCopies: copies.filter((c) => c.status === 'reserved').length,
      activeReservationCount: activeReservationCount[0]?.count ?? 0,
      copies: isAdmin
        ? copies
        : copies.map((c) => ({
            id: c.id,
            accessionNumber: c.accessionNumber,
            status: c.status,
            addedDate: c.addedDate,
          })),
    });
  } catch (error) {
    console.error('Failed to fetch book detail:', error);
    res.status(500).json({ error: 'Unable to load book details.' });
  }
});

// Create book + initial physical copies (Admin)
router.post('/books', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const parsed = bookCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid book input.' });
  }

  try {
    const { initialCopies, coverImage, ...bookData } = parsed.data;
    const result = await db.transaction(async (tx) => {
      const [createdBook] = await tx
        .insert(books)
        .values({
          ...bookData,
          coverImage: coverImage && coverImage.length > 0 ? coverImage : null,
          isDemo: false,
        })
        .returning();

      const copiesToCreate = [];
      for (let i = 0; i < initialCopies; i++) {
        copiesToCreate.push({
          bookId: createdBook.id,
          accessionNumber: generateAccessionNumber('LIB'),
          qrToken: generateQrToken(),
          status: 'available',
          isDemo: false,
        });
      }

      const createdCopies = await tx
        .insert(bookCopies)
        .values(copiesToCreate)
        .returning();

      return { book: createdBook, copies: createdCopies };
    });

    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'BOOK_CREATED',
      entityType: 'book',
      entityId: result.book.id,
      details: { title: result.book.title, isbn: result.book.isbn, copies: result.copies.length },
    });

    res.status(201).json(result);
  } catch (error: unknown) {
    console.error('Failed to create book:', error);
    const pgErr = error as { code?: string };
    if (pgErr.code === '23505') {
      return res.status(409).json({ error: 'A book with this ISBN already exists in the catalog.' });
    }
    res.status(500).json({ error: 'Unable to create book.' });
  }
});

// Edit book (Admin)
router.patch('/books/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const { id } = req.params;
  if (!z.string().uuid().safeParse(id).success) {
    return res.status(400).json({ error: 'Invalid book ID.' });
  }

  const parsed = bookUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update fields.' });
  }

  try {
    const updatePayload = {
      ...parsed.data,
      coverImage:
        parsed.data.coverImage === '' ? null : parsed.data.coverImage,
      updatedAt: new Date(),
    };

    const [updated] = await db
      .update(books)
      .set(updatePayload)
      .where(eq(books.id, id))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Book not found.' });
    }

    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'BOOK_UPDATED',
      entityType: 'book',
      entityId: updated.id,
      details: { title: updated.title },
    });

    res.json(updated);
  } catch (error: unknown) {
    console.error('Book update failed:', error);
    const pgErr = error as { code?: string };
    if (pgErr.code === '23505') {
      return res.status(409).json({ error: 'Another book already uses this ISBN.' });
    }
    res.status(500).json({ error: 'Failed to update book.' });
  }
});

// Delete book with validation (Admin)
router.delete('/books/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const { id } = req.params;
  if (!z.string().uuid().safeParse(id).success) {
    return res.status(400).json({ error: 'Invalid book ID.' });
  }

  try {
    const activeBorrowings = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(borrowings)
      .where(and(eq(borrowings.bookId, id), isNull(borrowings.returnDate)));

    if ((activeBorrowings[0]?.count ?? 0) > 0) {
      return res.status(409).json({
        error: 'Cannot delete book while physical copies are currently issued.',
      });
    }

    const totalBorrowings = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(borrowings)
      .where(eq(borrowings.bookId, id));

    if ((totalBorrowings[0]?.count ?? 0) > 0) {
      return res.status(409).json({
        error: 'Cannot delete a book that has historical borrowing audit records.',
      });
    }

    const [deleted] = await db.delete(books).where(eq(books.id, id)).returning();
    if (!deleted) {
      return res.status(404).json({ error: 'Book not found.' });
    }

    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'BOOK_DELETED',
      entityType: 'book',
      entityId: id,
      details: { title: deleted.title, isbn: deleted.isbn },
    });

    res.json({ deletedId: id });
  } catch (error) {
    console.error('Failed to delete book:', error);
    res.status(500).json({ error: 'Failed to delete book.' });
  }
});

// List physical copies (Admin)
router.get('/copies', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const bookId = typeof req.query.bookId === 'string' ? req.query.bookId.trim() : '';

    const conditions = [];
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(bookCopies.accessionNumber, pattern),
          ilike(bookCopies.qrToken, pattern),
          ilike(books.title, pattern),
          ilike(books.isbn, pattern)
        )
      );
    }
    if (status && status !== 'all') {
      conditions.push(eq(bookCopies.status, status));
    }
    if (bookId) {
      conditions.push(eq(bookCopies.bookId, bookId));
    }

    const rows = await db
      .select({
        id: bookCopies.id,
        bookId: bookCopies.bookId,
        accessionNumber: bookCopies.accessionNumber,
        qrToken: bookCopies.qrToken,
        status: bookCopies.status,
        conditionNotes: bookCopies.conditionNotes,
        addedDate: bookCopies.addedDate,
        isDemo: bookCopies.isDemo,
        bookTitle: books.title,
        bookAuthor: books.author,
        bookIsbn: books.isbn,
        shelfLocation: books.shelfLocation,
      })
      .from(bookCopies)
      .innerJoin(books, eq(bookCopies.bookId, books.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(bookCopies.addedDate), asc(bookCopies.accessionNumber));

    res.json(rows);
  } catch (error) {
    console.error('Failed to list copies:', error);
    res.status(500).json({ error: 'Unable to load physical book copies.' });
  }
});

// Add physical copies to an existing book (Admin)
router.post('/books/:bookId/copies', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const { bookId } = req.params;
  if (!z.string().uuid().safeParse(bookId).success) {
    return res.status(400).json({ error: 'Invalid book ID.' });
  }

  const parsed = addCopiesSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid copy payload.' });
  }

  try {
    const existingBook = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
    if (existingBook.length === 0) {
      return res.status(404).json({ error: 'Book not found.' });
    }

    const copiesPayload = Array.from({ length: parsed.data.count }, () => ({
      bookId,
      accessionNumber: generateAccessionNumber(parsed.data.accessionPrefix),
      qrToken: generateQrToken(),
      status: 'available',
      conditionNotes: parsed.data.conditionNotes || null,
      isDemo: false,
    }));

    const inserted = await db.insert(bookCopies).values(copiesPayload).returning();

    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'COPIES_ADDED',
      entityType: 'book_copy',
      entityId: bookId,
      details: { count: inserted.length, bookTitle: existingBook[0].title },
    });

    res.status(201).json(inserted);
  } catch (error) {
    console.error('Failed to add physical copies:', error);
    res.status(500).json({ error: 'Unable to add physical copies.' });
  }
});

// Update physical copy status or condition notes (Admin)
router.patch('/copies/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const { id } = req.params;
  if (!z.string().uuid().safeParse(id).success) {
    return res.status(400).json({ error: 'Invalid copy ID.' });
  }

  const parsed = updateCopySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update.' });
  }

  try {
    const activeBorrowing = await db
      .select({ id: borrowings.id })
      .from(borrowings)
      .where(and(eq(borrowings.copyId, id), isNull(borrowings.returnDate)))
      .limit(1);

    if (activeBorrowing.length > 0 && parsed.data.status && parsed.data.status !== 'issued') {
      return res.status(409).json({
        error: 'This copy has an active borrowing. Return the book via circulation before changing its status.',
      });
    }

    const [updated] = await db
      .update(bookCopies)
      .set(parsed.data)
      .where(eq(bookCopies.id, id))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Physical copy not found.' });
    }

    await logActivity({
      actorId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'COPY_UPDATED',
      entityType: 'book_copy',
      entityId: updated.id,
      details: { accessionNumber: updated.accessionNumber, status: updated.status },
    });

    res.json(updated);
  } catch (error) {
    console.error('Failed to update copy:', error);
    res.status(500).json({ error: 'Unable to update copy.' });
  }
});

export default router;
