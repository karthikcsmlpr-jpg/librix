import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import * as dotenv from 'dotenv';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import { books, profiles } from './src/db/schema.ts';
import { getLibrarySettings } from './src/db/helpers.ts';
import { AuthRequest, requireAuth } from './src/middleware/auth.ts';
import booksRouter from './src/server/routes/books.ts';
import circulationRouter from './src/server/routes/circulation.ts';
import studentsRouter from './src/server/routes/students.ts';
import analyticsRouter from './src/server/routes/analytics.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'librix-api' });
});

// Current authenticated user & library context
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const settings = await getLibrarySettings();
    const [demoCheck] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(books)
      .where(eq(books.isDemo, true));

    res.json({
      profile: req.profile,
      settings,
      hasDemoData: (demoCheck?.count ?? 0) > 0,
    });
  } catch (error) {
    console.error('Failed to resolve /api/auth/me:', error);
    res.status(500).json({ error: 'Unable to load user session.' });
  }
});

// Self-service profile update (strictly disallows changing role or accountStatus)
const selfProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  usn: z.string().trim().min(3).max(40).toUpperCase().optional().nullable(),
  department: z.string().trim().min(2).max(120).optional().nullable(),
  semester: z.coerce.number().int().min(1).max(10).optional().nullable(),
  phone: z.string().trim().min(6).max(30).optional().nullable(),
});

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  const parsed = selfProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile fields.' });
  }

  try {
    const [updated] = await db
      .update(profiles)
      .set({
        fullName: parsed.data.fullName,
        usn: parsed.data.usn ?? req.profile!.usn,
        department: parsed.data.department ?? req.profile!.department,
        semester: parsed.data.semester ?? req.profile!.semester,
        phone: parsed.data.phone ?? req.profile!.phone,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, req.profile!.id))
      .returning();

    res.json(updated);
  } catch (error: unknown) {
    console.error('Self profile update failed:', error);
    const pgErr = error as { code?: string };
    if (pgErr.code === '23505') {
      return res.status(409).json({ error: 'That USN is already registered to another student.' });
    }
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

// Domain API routers
app.use('/api', booksRouter);
app.use('/api', circulationRouter);
app.use('/api', studentsRouter);
app.use('/api', analyticsRouter);

// API 404 fallback
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LIBRIX server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
