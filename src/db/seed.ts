import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  bookCopies,
  books,
  borrowings,
  categories,
  fines,
  profiles,
  reservations,
} from './schema.ts';
import {
  generateQrToken,
  getLibrarySettings,
  logActivity,
} from './helpers.ts';

export async function seedDemoData(actorId?: string, actorEmail?: string) {
  await getLibrarySettings();

  const existingDemoBooks = await db
    .select({ id: books.id })
    .from(books)
    .where(eq(books.isDemo, true))
    .limit(1);

  if (existingDemoBooks.length > 0) {
    return { alreadySeeded: true, message: 'Demonstration dataset is already present.' };
  }

  const categorySeeds = [
    { name: 'Algorithms & Data Structures', code: 'CS-ALG', description: 'Algorithm design, complexity theory, and data structures' },
    { name: 'Operating Systems & Architecture', code: 'CS-SYS', description: 'Kernel design, concurrency, and computer architecture' },
    { name: 'Database Management Systems', code: 'CS-DBS', description: 'Relational engines, distributed storage, and query optimization' },
    { name: 'Computer Networks & Security', code: 'CS-NET', description: 'Protocols, distributed communication, and cryptography' },
    { name: 'Artificial Intelligence & ML', code: 'CS-AIML', description: 'Statistical learning, neural networks, and pattern recognition' },
    { name: 'Software Engineering', code: 'CS-SWE', description: 'Architecture, testing, compilers, and systems engineering' },
  ];

  const categoryMap = new Map<string, string>();
  for (const cat of categorySeeds) {
    const existing = await db
      .select()
      .from(categories)
      .where(eq(categories.code, cat.code))
      .limit(1);
    if (existing.length > 0) {
      categoryMap.set(cat.code, existing[0].id);
    } else {
      const [created] = await db.insert(categories).values(cat).returning();
      categoryMap.set(cat.code, created.id);
    }
  }

  const bookSeeds = [
    {
      isbn: '9780262046305',
      title: 'Introduction to Algorithms (4th Edition)',
      author: 'Thomas H. Cormen, Charles E. Leiserson, Ronald L. Rivest, Clifford Stein',
      publisher: 'MIT Press',
      categoryCode: 'CS-ALG',
      publicationYear: 2022,
      language: 'English',
      shelfLocation: 'Rack A-101',
      coverImage: '/src/assets/images/cover_algorithms_1796311327204.jpg',
      description: 'Comprehensive textbook covering sorting, graph algorithms, dynamic programming, amortized analysis, and NP-completeness.',
      copiesCount: 4,
    },
    {
      isbn: '9781119800361',
      title: 'Operating System Concepts (10th Edition)',
      author: 'Abraham Silberschatz, Peter B. Galvin, Greg Gagne',
      publisher: 'Wiley Academic',
      categoryCode: 'CS-SYS',
      publicationYear: 2021,
      language: 'English',
      shelfLocation: 'Rack B-204',
      coverImage: '/src/assets/images/cover_systems_1796311326186.jpg',
      description: 'Foundational text on process scheduling, deadlocks, virtual memory, file systems, and kernel synchronization.',
      copiesCount: 3,
    },
    {
      isbn: '9780078022159',
      title: 'Database System Concepts (7th Edition)',
      author: 'Abraham Silberschatz, Henry F. Korth, S. Sudarshan',
      publisher: 'McGraw-Hill Education',
      categoryCode: 'CS-DBS',
      publicationYear: 2020,
      language: 'English',
      shelfLocation: 'Rack C-112',
      coverImage: '/src/assets/images/cover_databases_1796311330066.jpg',
      description: 'Core relational database theory, SQL query processing, B+ tree indexing, concurrency control, and recovery.',
      copiesCount: 4,
    },
    {
      isbn: '9780136681557',
      title: 'Computer Networking: A Top-Down Approach (8th Edition)',
      author: 'James F. Kurose, Keith W. Ross',
      publisher: 'Pearson',
      categoryCode: 'CS-NET',
      publicationYear: 2021,
      language: 'English',
      shelfLocation: 'Rack D-305',
      coverImage: '/src/assets/images/cover_networks_1796311327762.jpg',
      description: 'Modern internet architecture from application layer protocols down to link-layer switching and wireless networks.',
      copiesCount: 3,
    },
    {
      isbn: '9781449373320',
      title: 'Designing Data-Intensive Applications',
      author: 'Martin Kleppmann',
      publisher: "O'Reilly Media",
      categoryCode: 'CS-DBS',
      publicationYear: 2017,
      language: 'English',
      shelfLocation: 'Rack C-118',
      coverImage: null,
      description: 'Architectural principles behind reliable, scalable, and maintainable distributed data systems, replication, and consensus.',
      copiesCount: 3,
    },
    {
      isbn: '9780134494166',
      title: 'Clean Architecture: A Craftsman Guide',
      author: 'Robert C. Martin',
      publisher: 'Pearson',
      categoryCode: 'CS-SWE',
      publicationYear: 2017,
      language: 'English',
      shelfLocation: 'Rack F-102',
      coverImage: null,
      description: 'Component principles, dependency inversion, and modular boundary design for long-lived software systems.',
      copiesCount: 2,
    },
    {
      isbn: '9780387310732',
      title: 'Pattern Recognition and Machine Learning',
      author: 'Christopher M. Bishop',
      publisher: 'Springer',
      categoryCode: 'CS-AIML',
      publicationYear: 2016,
      language: 'English',
      shelfLocation: 'Rack E-401',
      coverImage: null,
      description: 'Bayesian methods, kernel models, graphical inference, and probabilistic machine learning foundations.',
      copiesCount: 3,
    },
    {
      isbn: '9780128201091',
      title: 'Computer Organization and Design (RISC-V Edition)',
      author: 'David A. Patterson, John L. Hennessy',
      publisher: 'Morgan Kaufmann',
      categoryCode: 'CS-SYS',
      publicationYear: 2020,
      language: 'English',
      shelfLocation: 'Rack B-210',
      coverImage: null,
      description: 'Hardware/software interface, pipelined processor datapaths, cache hierarchies, and RISC-V instruction sets.',
      copiesCount: 2,
    },
    {
      isbn: '9780262035613',
      title: 'Deep Learning',
      author: 'Ian Goodfellow, Yoshua Bengio, Aaron Courville',
      publisher: 'MIT Press',
      categoryCode: 'CS-AIML',
      publicationYear: 2016,
      language: 'English',
      shelfLocation: 'Rack E-408',
      coverImage: null,
      description: 'Mathematical foundations of deep feedforward networks, convolutional architectures, and sequence modeling.',
      copiesCount: 2,
    },
    {
      isbn: '9780321486813',
      title: 'Compilers: Principles, Techniques, and Tools',
      author: 'Alfred V. Aho, Monica S. Lam, Ravi Sethi, Jeffrey D. Ullman',
      publisher: 'Pearson',
      categoryCode: 'CS-SWE',
      publicationYear: 2014,
      language: 'English',
      shelfLocation: 'Rack F-115',
      coverImage: null,
      description: 'Lexical analysis, LR parsing, syntax-directed translation, intermediate code generation, and optimization.',
      copiesCount: 2,
    },
  ];

  const createdBooks: Array<{ id: string; isbn: string; title: string; copyIds: string[] }> = [];
  let accSeq = 1001;

  for (const b of bookSeeds) {
    const existingBook = await db
      .select()
      .from(books)
      .where(eq(books.isbn, b.isbn))
      .limit(1);

    let bookId: string;
    if (existingBook.length > 0) {
      bookId = existingBook[0].id;
    } else {
      const [insertedBook] = await db
        .insert(books)
        .values({
          isbn: b.isbn,
          title: b.title,
          author: b.author,
          publisher: b.publisher,
          categoryId: categoryMap.get(b.categoryCode)!,
          publicationYear: b.publicationYear,
          language: b.language,
          shelfLocation: b.shelfLocation,
          coverImage: b.coverImage,
          description: b.description,
          isDemo: true,
        })
        .returning();
      bookId = insertedBook.id;
    }

    const copyIds: string[] = [];
    for (let i = 0; i < b.copiesCount; i++) {
      const accessionNumber = `DEMO-2026-${accSeq++}`;
      const existingCopy = await db
        .select()
        .from(bookCopies)
        .where(eq(bookCopies.accessionNumber, accessionNumber))
        .limit(1);
      if (existingCopy.length > 0) {
        copyIds.push(existingCopy[0].id);
      } else {
        const [insertedCopy] = await db
          .insert(bookCopies)
          .values({
            bookId,
            accessionNumber,
            qrToken: generateQrToken(),
            status: 'available',
            conditionNotes: 'Good academic condition (Demo copy)',
            isDemo: true,
          })
          .returning();
        copyIds.push(insertedCopy.id);
      }
    }
    createdBooks.push({ id: bookId, isbn: b.isbn, title: b.title, copyIds });
  }

  const studentSeeds = [
    {
      email: 'ananya.sharma.demo@librix.edu',
      fullName: 'Ananya Sharma (Demo)',
      usn: '1RV22CS014',
      department: 'Computer Science & Engineering',
      semester: 7,
      phone: '+91 98450 11201',
    },
    {
      email: 'rohan.kulkarni.demo@librix.edu',
      fullName: 'Rohan Kulkarni (Demo)',
      usn: '1RV22CS042',
      department: 'Computer Science & Engineering',
      semester: 7,
      phone: '+91 98450 22304',
    },
    {
      email: 'meera.iyer.demo@librix.edu',
      fullName: 'Meera Iyer (Demo)',
      usn: '1RV22IS019',
      department: 'Information Science',
      semester: 5,
      phone: '+91 98450 33409',
    },
    {
      email: 'vikram.nair.demo@librix.edu',
      fullName: 'Vikram Nair (Demo)',
      usn: '1RV23EC008',
      department: 'Electronics & Communication',
      semester: 3,
      phone: '+91 98450 44512',
    },
    {
      email: 'divya.patel.demo@librix.edu',
      fullName: 'Divya Patel (Demo)',
      usn: '1RV22AI031',
      department: 'AI & Machine Learning',
      semester: 5,
      phone: '+91 98450 55618',
    },
    {
      email: 'karthik.reddy.demo@librix.edu',
      fullName: 'Karthik Reddy (Demo)',
      usn: '1RV21CS088',
      department: 'Computer Science & Engineering',
      semester: 8,
      phone: '+91 98450 66725',
    },
  ];

  const studentIds: string[] = [];
  for (const s of studentSeeds) {
    const existing = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, s.email))
      .limit(1);
    if (existing.length > 0) {
      studentIds.push(existing[0].id);
    } else {
      const [inserted] = await db
        .insert(profiles)
        .values({
          ...s,
          role: 'student',
          accountStatus: 'active',
          isDemo: true,
        })
        .returning();
      studentIds.push(inserted.id);
    }
  }

  // Helper to get relative date
  const daysAgo = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d;
  };
  const daysAhead = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d;
  };

  // Create historical returned borrowings across recent months for real analytics
  const historicalBorrowings = [
    { bookIdx: 0, copyOffset: 0, studentIdx: 0, issuedDaysAgo: 145, dueDaysAgo: 131, returnedDaysAgo: 132, fine: 0 },
    { bookIdx: 2, copyOffset: 0, studentIdx: 1, issuedDaysAgo: 140, dueDaysAgo: 126, returnedDaysAgo: 124, fine: 4 },
    { bookIdx: 1, copyOffset: 0, studentIdx: 2, issuedDaysAgo: 112, dueDaysAgo: 98, returnedDaysAgo: 99, fine: 0 },
    { bookIdx: 4, copyOffset: 0, studentIdx: 0, issuedDaysAgo: 108, dueDaysAgo: 94, returnedDaysAgo: 95, fine: 0 },
    { bookIdx: 3, copyOffset: 0, studentIdx: 3, issuedDaysAgo: 85, dueDaysAgo: 71, returnedDaysAgo: 70, fine: 0 },
    { bookIdx: 6, copyOffset: 0, studentIdx: 4, issuedDaysAgo: 82, dueDaysAgo: 68, returnedDaysAgo: 64, fine: 8 },
    { bookIdx: 0, copyOffset: 1, studentIdx: 5, issuedDaysAgo: 55, dueDaysAgo: 41, returnedDaysAgo: 42, fine: 0 },
    { bookIdx: 5, copyOffset: 0, studentIdx: 1, issuedDaysAgo: 50, dueDaysAgo: 36, returnedDaysAgo: 37, fine: 0 },
    { bookIdx: 2, copyOffset: 1, studentIdx: 4, issuedDaysAgo: 48, dueDaysAgo: 34, returnedDaysAgo: 30, fine: 8 },
    { bookIdx: 8, copyOffset: 0, studentIdx: 2, issuedDaysAgo: 28, dueDaysAgo: 14, returnedDaysAgo: 15, fine: 0 },
    { bookIdx: 7, copyOffset: 0, studentIdx: 3, issuedDaysAgo: 24, dueDaysAgo: 10, returnedDaysAgo: 8, fine: 4 },
  ];

  for (let i = 0; i < historicalBorrowings.length; i++) {
    const h = historicalBorrowings[i];
    const book = createdBooks[h.bookIdx];
    const copyId = book.copyIds[h.copyOffset];
    const [borr] = await db
      .insert(borrowings)
      .values({
        copyId,
        bookId: book.id,
        studentId: studentIds[h.studentIdx],
        issuedById: actorId ?? null,
        returnedById: actorId ?? null,
        issueDate: daysAgo(h.issuedDaysAgo),
        dueDate: daysAgo(h.dueDaysAgo),
        returnDate: daysAgo(h.returnedDaysAgo),
        status: 'returned',
        notes: 'Demonstration historical borrowing record',
        isDemo: true,
      })
      .returning();

    if (h.fine > 0) {
      const isPaid = i % 2 === 1;
      await db.insert(fines).values({
        borrowingId: borr.id,
        studentId: studentIds[h.studentIdx],
        amount: h.fine.toFixed(2),
        overdueDays: Math.round(h.fine / 2),
        dailyRate: '2.00',
        status: isPaid ? 'paid' : 'unpaid',
        paidAt: isPaid ? daysAgo(h.returnedDaysAgo) : null,
        collectedById: isPaid ? actorId ?? null : null,
        notes: 'Demonstration overdue fine',
        isDemo: true,
      });
    }
  }

  // Current active borrowings (within due date)
  const activeBorrowings = [
    { bookIdx: 0, copyOffset: 0, studentIdx: 0, issuedDaysAgo: 4, dueDaysAhead: 10 },
    { bookIdx: 4, copyOffset: 1, studentIdx: 1, issuedDaysAgo: 6, dueDaysAhead: 8 },
    { bookIdx: 3, copyOffset: 1, studentIdx: 2, issuedDaysAgo: 2, dueDaysAhead: 12 },
    { bookIdx: 6, copyOffset: 1, studentIdx: 4, issuedDaysAgo: 5, dueDaysAhead: 9 },
  ];

  for (const a of activeBorrowings) {
    const book = createdBooks[a.bookIdx];
    const copyId = book.copyIds[a.copyOffset];
    await db.insert(borrowings).values({
      copyId,
      bookId: book.id,
      studentId: studentIds[a.studentIdx],
      issuedById: actorId ?? null,
      issueDate: daysAgo(a.issuedDaysAgo),
      dueDate: daysAhead(a.dueDaysAhead),
      status: 'active',
      notes: 'Demonstration active issue',
      isDemo: true,
    });
    await db
      .update(bookCopies)
      .set({ status: 'issued' })
      .where(eq(bookCopies.id, copyId));
  }

  // Current overdue borrowings
  const overdueBorrowings = [
    { bookIdx: 2, copyOffset: 2, studentIdx: 3, issuedDaysAgo: 20, dueDaysAgo: 6 },
    { bookIdx: 1, copyOffset: 1, studentIdx: 5, issuedDaysAgo: 18, dueDaysAgo: 4 },
  ];

  for (const o of overdueBorrowings) {
    const book = createdBooks[o.bookIdx];
    const copyId = book.copyIds[o.copyOffset];
    await db.insert(borrowings).values({
      copyId,
      bookId: book.id,
      studentId: studentIds[o.studentIdx],
      issuedById: actorId ?? null,
      issueDate: daysAgo(o.issuedDaysAgo),
      dueDate: daysAgo(o.dueDaysAgo),
      status: 'overdue',
      notes: 'Demonstration overdue issue',
      isDemo: true,
    });
    await db
      .update(bookCopies)
      .set({ status: 'issued' })
      .where(eq(bookCopies.id, copyId));
  }

  // Pending & Approved Reservations
  const reservedCopyId = createdBooks[9].copyIds[0];
  await db
    .update(bookCopies)
    .set({ status: 'reserved' })
    .where(eq(bookCopies.id, reservedCopyId));

  await db.insert(reservations).values([
    {
      bookId: createdBooks[9].id,
      copyId: reservedCopyId,
      studentId: studentIds[0],
      status: 'approved',
      queuePosition: 1,
      requestedAt: daysAgo(2),
      approvedAt: daysAgo(1),
      expiresAt: daysAhead(1),
      handledById: actorId ?? null,
      notes: 'Ready at circulation desk (Demo)',
      isDemo: true,
    },
    {
      bookId: createdBooks[0].id,
      studentId: studentIds[2],
      status: 'pending',
      queuePosition: 1,
      requestedAt: daysAgo(1),
      notes: 'Requested for semester exam prep (Demo)',
      isDemo: true,
    },
    {
      bookId: createdBooks[4].id,
      studentId: studentIds[4],
      status: 'pending',
      queuePosition: 1,
      requestedAt: daysAgo(0),
      notes: 'Distributed systems reference (Demo)',
      isDemo: true,
    },
  ]);

  await logActivity({
    actorId: actorId ?? null,
    actorEmail: actorEmail ?? 'system',
    action: 'DEMO_DATA_SEEDED',
    entityType: 'system',
    details: { books: bookSeeds.length, students: studentSeeds.length },
  });

  return {
    alreadySeeded: false,
    message: 'Demonstration catalog, physical copies, students, and circulation history seeded.',
  };
}

export async function clearDemoData(actorId?: string, actorEmail?: string) {
  await db.delete(fines).where(eq(fines.isDemo, true));
  await db.delete(reservations).where(eq(reservations.isDemo, true));
  await db.delete(borrowings).where(eq(borrowings.isDemo, true));
  await db.delete(bookCopies).where(eq(bookCopies.isDemo, true));
  await db.delete(books).where(eq(books.isDemo, true));
  await db.delete(profiles).where(eq(profiles.isDemo, true));

  await logActivity({
    actorId: actorId ?? null,
    actorEmail: actorEmail ?? 'system',
    action: 'DEMO_DATA_CLEARED',
    entityType: 'system',
  });

  return { message: 'All demonstration records removed.' };
}
