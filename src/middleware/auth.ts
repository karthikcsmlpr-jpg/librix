import { Request, Response, NextFunction } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { profiles } from '../db/schema.ts';

export type UserProfile = typeof profiles.$inferSelect;

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  profile?: UserProfile;
}

const INITIAL_ADMIN_EMAILS = new Set(
  ['rakshitha02oct@gmail.com', process.env.ADMIN_EMAIL?.toLowerCase()]
    .filter((v): v is string => Boolean(v))
    .map((v) => v.toLowerCase())
);

export async function getOrCreateProfile(
  uid: string,
  email: string,
  fullName?: string,
  avatarUrl?: string
): Promise<UserProfile> {
  try {
    const normalizedEmail = email.trim().toLowerCase();

    const byUid = await db
      .select()
      .from(profiles)
      .where(eq(profiles.uid, uid))
      .limit(1);

    if (byUid.length > 0) {
      const existing = byUid[0];
      if (avatarUrl && existing.avatarUrl !== avatarUrl) {
        const [updated] = await db
          .update(profiles)
          .set({ avatarUrl, updatedAt: new Date() })
          .where(eq(profiles.id, existing.id))
          .returning();
        return updated;
      }
      return existing;
    }

    const byEmail = await db
      .select()
      .from(profiles)
      .where(sql`lower(${profiles.email}) = ${normalizedEmail}`)
      .limit(1);

    if (byEmail.length > 0) {
      const existing = byEmail[0];
      const [linked] = await db
        .update(profiles)
        .set({
          uid,
          avatarUrl: avatarUrl || existing.avatarUrl,
          fullName: existing.fullName || fullName || normalizedEmail.split('@')[0],
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, existing.id))
        .returning();
      return linked;
    }

    const adminCheck = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(profiles)
      .where(eq(profiles.role, 'admin'));

    const hasAdmin = (adminCheck[0]?.count ?? 0) > 0;
    const assignedRole =
      !hasAdmin || INITIAL_ADMIN_EMAILS.has(normalizedEmail) ? 'admin' : 'student';

    const displayName =
      (fullName && fullName.trim()) ||
      normalizedEmail.split('@')[0].replace(/[._]/g, ' ');

    const inserted = await db
      .insert(profiles)
      .values({
        uid,
        email: normalizedEmail,
        fullName: displayName,
        role: assignedRole,
        avatarUrl: avatarUrl ?? null,
        accountStatus: 'active',
        isDemo: false,
      })
      .onConflictDoNothing()
      .returning();

    if (inserted.length > 0) {
      return inserted[0];
    }

    const refetched = await db
      .select()
      .from(profiles)
      .where(eq(profiles.uid, uid))
      .limit(1);
    if (refetched.length > 0) {
      return refetched[0];
    }
    throw new Error('Failed to resolve user profile after upsert.');
  } catch (error) {
    console.error('Database profile sync failed:', error);
    throw new Error('Unable to verify user profile.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication token is missing.' });
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) {
      return res.status(401).json({ error: 'Verified account email is required.' });
    }
    req.firebaseUser = decoded;
    req.profile = await getOrCreateProfile(
      decoded.uid,
      decoded.email,
      decoded.name,
      decoded.picture
    );
    next();
  } catch (error) {
    console.error('Token verification failed:', error);
    return res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.profile) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.profile.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator privileges are required for this action.' });
  }
  if (req.profile.accountStatus !== 'active') {
    return res.status(403).json({ error: 'Administrator account is not active.' });
  }
  next();
};
