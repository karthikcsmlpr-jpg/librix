import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { activityLogs, librarySettings } from './schema.ts';

export function generateQrToken(): string {
  return `LBX-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
}

export function generateAccessionNumber(prefix = 'LIB', seq?: number): string {
  const year = new Date().getFullYear();
  if (typeof seq === 'number') {
    return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
  }
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${year}-${rand}`;
}

export async function getLibrarySettings() {
  try {
    const rows = await db.select().from(librarySettings).limit(1);
    if (rows.length > 0) {
      return rows[0];
    }
    const [created] = await db
      .insert(librarySettings)
      .values({
        maxBooksPerStudent: 3,
        borrowingDurationDays: 14,
        dailyFineRate: '2.00',
        reservationHoldHours: 48,
        maxActiveReservations: 2,
        libraryName: 'LIBRIX Central Academic Library',
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Failed to fetch library settings:', error);
    throw new Error('Failed to load library settings.', { cause: error });
  }
}

export function calculateOverdueInfo(
  dueDate: Date,
  referenceDate: Date = new Date(),
  dailyRate: number = 2
): { overdueDays: number; fineAmount: number; isOverdue: boolean } {
  const dueMidnight = new Date(dueDate);
  dueMidnight.setHours(23, 59, 59, 999);
  const diffMs = referenceDate.getTime() - dueMidnight.getTime();
  if (diffMs <= 0) {
    return { overdueDays: 0, fineAmount: 0, isOverdue: false };
  }
  const overdueDays = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  const fineAmount = Number((overdueDays * dailyRate).toFixed(2));
  return { overdueDays, fineAmount, isOverdue: true };
}

export async function logActivity(params: {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
}) {
  try {
    await db.insert(activityLogs).values({
      actorId: params.actorId ?? null,
      actorEmail: params.actorEmail ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      details: params.details ?? null,
    });
  } catch (error) {
    console.error('Failed to log activity:', error);
  }
}

export async function syncOverdueBorrowings() {
  const { and, eq, isNull, lt } = await import('drizzle-orm');
  const { borrowings } = await import('./schema.ts');
  try {
    await db
      .update(borrowings)
      .set({ status: 'overdue' })
      .where(
        and(
          isNull(borrowings.returnDate),
          eq(borrowings.status, 'active'),
          lt(borrowings.dueDate, new Date())
        )
      );
  } catch (error) {
    console.error('Failed to sync overdue status:', error);
  }
}
