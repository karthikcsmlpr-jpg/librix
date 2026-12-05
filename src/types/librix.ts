export type UserRole = 'admin' | 'student';
export type AccountStatus = 'active' | 'inactive' | 'suspended';
export type CopyStatus = 'available' | 'issued' | 'reserved' | 'lost' | 'damaged';
export type BorrowingStatus = 'active' | 'returned' | 'overdue' | 'lost';
export type ReservationStatus = 'pending' | 'approved' | 'fulfilled' | 'cancelled' | 'expired' | 'rejected';
export type FineStatus = 'unpaid' | 'paid' | 'waived';

export interface UserProfile {
  id: string;
  uid: string | null;
  email: string;
  fullName: string;
  role: UserRole;
  usn: string | null;
  department: string | null;
  semester: number | null;
  phone: string | null;
  accountStatus: AccountStatus;
  avatarUrl: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LibrarySettings {
  id: string;
  maxBooksPerStudent: number;
  borrowingDurationDays: number;
  dailyFineRate: string;
  reservationHoldHours: number;
  maxActiveReservations: number;
  libraryName: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  code: string;
  description: string | null;
  bookCount?: number;
}

export interface BookItem {
  id: string;
  isbn: string;
  title: string;
  author: string;
  publisher: string;
  categoryId: string;
  categoryName: string | null;
  categoryCode: string | null;
  publicationYear: number;
  description: string | null;
  coverImage: string | null;
  language: string;
  shelfLocation: string | null;
  isDemo: boolean;
  createdAt: string;
  totalCopies: number;
  availableCopies: number;
  issuedCopies: number;
  reservedCopies: number;
}

export interface BookCopy {
  id: string;
  bookId: string;
  accessionNumber: string;
  qrToken: string;
  status: CopyStatus;
  conditionNotes: string | null;
  addedDate: string;
  isDemo: boolean;
  bookTitle?: string;
  bookAuthor?: string;
  bookIsbn?: string;
  shelfLocation?: string | null;
}

export interface BookDetail extends BookItem {
  activeReservationCount: number;
  copies: BookCopy[];
}

export interface BorrowingItem {
  id: string;
  copyId: string;
  bookId: string;
  studentId: string;
  issueDate: string;
  dueDate: string;
  returnDate: string | null;
  status: BorrowingStatus;
  notes: string | null;
  isDemo: boolean;
  accessionNumber: string;
  bookTitle: string;
  bookAuthor: string;
  bookIsbn: string;
  studentName: string;
  studentUsn: string | null;
  studentEmail: string;
  studentDepartment: string | null;
  fineId: string | null;
  fineAmount: string | null;
  fineStatus: FineStatus | null;
  overdueDays: number;
  accruedFine: number;
}

export interface StudentSummary extends UserProfile {
  activeBorrowings: number;
  overdueBorrowings: number;
  totalBorrowings: number;
  unpaidFines: number;
}

export interface ReservationItem {
  id: string;
  bookId: string;
  copyId: string | null;
  studentId: string;
  status: ReservationStatus;
  queuePosition: number | null;
  requestedAt: string;
  approvedAt: string | null;
  expiresAt: string | null;
  notes: string | null;
  isDemo: boolean;
  bookTitle: string;
  bookAuthor: string;
  bookIsbn: string;
  studentName: string;
  studentUsn: string | null;
  studentEmail: string;
  accessionNumber: string | null;
}

export interface FineItem {
  id: string;
  borrowingId: string;
  studentId: string;
  amount: string;
  overdueDays: number;
  dailyRate: string;
  status: FineStatus;
  paidAt: string | null;
  notes: string | null;
  createdAt: string;
  isDemo: boolean;
  studentName: string;
  studentUsn: string | null;
  studentEmail: string;
  bookTitle: string;
  accessionNumber: string;
  issueDate: string;
  dueDate: string;
  returnDate: string | null;
}

export interface DashboardStats {
  kpis: {
    totalTitles: number;
    totalCopies: number;
    availableCopies: number;
    issuedCopies: number;
    reservedCopies: number;
    registeredStudents: number;
    overdueBooks: number;
    pendingReservations: number;
    outstandingFines: number;
  };
  monthlyTrends: Array<{ month: string; issued: number; returned: number }>;
  categoryDistribution: Array<{ name: string; code: string; titles: number; copies: number }>;
  recentCirculation: Array<{
    id: string;
    issueDate: string;
    dueDate: string;
    returnDate: string | null;
    status: BorrowingStatus;
    accessionNumber: string;
    bookTitle: string;
    studentName: string;
    studentUsn: string | null;
  }>;
  overdueBooks: Array<{
    id: string;
    dueDate: string;
    issueDate: string;
    accessionNumber: string;
    bookTitle: string;
    studentId: string;
    studentName: string;
    studentUsn: string | null;
    studentDepartment: string | null;
    overdueDays: number;
    accruedFine: number;
  }>;
  mostBorrowed: Array<{
    bookId: string;
    title: string;
    author: string;
    isbn: string;
    categoryName: string | null;
    borrowCount: number;
  }>;
}

export interface LookupResult {
  copy: {
    id: string;
    bookId: string;
    accessionNumber: string;
    qrToken: string;
    status: CopyStatus;
    conditionNotes: string | null;
    addedDate: string;
    bookTitle: string;
    bookAuthor: string;
    bookIsbn: string;
    bookPublisher: string;
    bookCoverImage: string | null;
    shelfLocation: string | null;
  };
  activeBorrowing: {
    id: string;
    issueDate: string;
    dueDate: string;
    status: BorrowingStatus;
    notes: string | null;
    studentId: string;
    studentName: string;
    studentEmail: string;
    studentUsn: string | null;
    studentDepartment: string | null;
    overdueDays: number;
    fineAmount: number;
    isOverdue: boolean;
  } | null;
  activeReservation: {
    id: string;
    status: ReservationStatus;
    studentId: string;
    studentName: string;
    studentUsn: string | null;
    expiresAt: string | null;
  } | null;
  policy: {
    borrowingDurationDays: number;
    dailyFineRate: number;
    maxBooksPerStudent: number;
  };
}
