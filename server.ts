import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  addMemberToTrip,
  addTransactionToTrip,
  createTripWithMembers,
  deleteMemberFromTrip,
  deleteTransactionFromTrip,
  deleteTripForUser,
  getOrCreateUser,
  getTripDetailForUser,
  listTripsForUser,
  seedSampleGoaTrip,
  updateMemberInTrip,
  updateTransactionInTrip,
  updateTripForUser,
} from './src/db/trips.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] || 3000);
const isProd = process.env['NODE_ENV'] === 'production';

const currencyEnum = z.enum(['INR', 'USD', 'EUR', 'GBP']);
const paymentModeEnum = z.enum(['cash', 'upi']);
const txTypeEnum = z.enum(['expense', 'contribution']);
const categoryEnum = z.enum([
  'stay',
  'food',
  'transport',
  'activities',
  'shopping',
  'other',
  'topup',
]);
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const memberInputSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  phone: z.string().trim().max(30).nullable().optional(),
  initialCash: z.coerce.number().finite().min(0).max(100000000).default(0),
  initialUpi: z.coerce.number().finite().min(0).max(100000000).default(0),
  avatarColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .default('#0F766E'),
});

const createTripSchema = z.object({
  name: z.string().trim().min(1, 'Trip name is required').max(100),
  destination: z.string().trim().min(1, 'Destination is required').max(100),
  startDate: z.string().regex(dateRegex, 'Invalid start date'),
  endDate: z.string().regex(dateRegex, 'Invalid end date'),
  currency: currencyEnum.default('INR'),
  notes: z.string().trim().max(500).nullable().optional(),
  coverImage: z.string().trim().max(300).nullable().optional(),
  members: z.array(memberInputSchema).max(50).default([]),
});

const updateTripSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  destination: z.string().trim().min(1).max(100).optional(),
  startDate: z.string().regex(dateRegex).optional(),
  endDate: z.string().regex(dateRegex).optional(),
  currency: currencyEnum.optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  coverImage: z.string().trim().max(300).nullable().optional(),
  status: z.enum(['active', 'completed']).optional(),
});

const updateMemberSchema = memberInputSchema.partial();

const createTxSchema = z.object({
  type: txTypeEnum.default('expense'),
  title: z.string().trim().min(1, 'Title is required').max(120),
  category: categoryEnum.default('food'),
  amount: z.coerce.number().finite().positive('Amount must be greater than zero').max(100000000),
  paymentMode: paymentModeEnum,
  memberId: z.coerce.number().int().positive().nullable().optional(),
  txDate: z.string().regex(dateRegex, 'Invalid date'),
  notes: z.string().trim().max(300).nullable().optional(),
});

const updateTxSchema = createTxSchema.partial();

function parsePositiveId(raw: string): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

async function resolveDbUser(req: AuthRequest) {
  const decoded = req.user!;
  return getOrCreateUser(
    decoded.uid,
    decoded.email ?? '',
    decoded.name ?? null,
    decoded.picture ?? null,
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Current user profile sync
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveDbUser(req);
      res.json({
        user: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          photoUrl: user.photoUrl,
        },
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load profile',
      });
    }
  });

  // List trips for signed-in user
  app.get('/api/trips', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveDbUser(req);
      const list = await listTripsForUser(user.id);
      res.json({ trips: list });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load trips',
      });
    }
  });

  // Create a new trip (with optional initial members)
  app.post('/api/trips', requireAuth, async (req: AuthRequest, res) => {
    const parsed = createTripSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trip details' });
      return;
    }
    if (parsed.data.endDate < parsed.data.startDate) {
      res.status(400).json({ error: 'End date cannot be earlier than start date' });
      return;
    }

    try {
      const user = await resolveDbUser(req);
      const detail = await createTripWithMembers(user.id, parsed.data);
      res.status(201).json(detail);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to create trip',
      });
    }
  });

  // User-triggered sample trip generator (inserts real records into PostgreSQL)
  app.post('/api/trips/sample', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveDbUser(req);
      const detail = await seedSampleGoaTrip(user.id);
      res.status(201).json(detail);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to create sample trip',
      });
    }
  });

  // Get single trip detail
  app.get('/api/trips/:tripId', requireAuth, async (req: AuthRequest, res) => {
    const tripId = parsePositiveId(req.params.tripId);
    if (!tripId) {
      res.status(400).json({ error: 'Invalid trip ID' });
      return;
    }

    try {
      const user = await resolveDbUser(req);
      const detail = await getTripDetailForUser(user.id, tripId);
      if (!detail) {
        res.status(404).json({ error: 'Trip not found' });
        return;
      }
      res.json(detail);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load trip',
      });
    }
  });

  // Update trip metadata
  app.patch('/api/trips/:tripId', requireAuth, async (req: AuthRequest, res) => {
    const tripId = parsePositiveId(req.params.tripId);
    if (!tripId) {
      res.status(400).json({ error: 'Invalid trip ID' });
      return;
    }

    const parsed = updateTripSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trip update' });
      return;
    }

    try {
      const user = await resolveDbUser(req);
      const updated = await updateTripForUser(user.id, tripId, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Trip not found' });
        return;
      }
      res.json({ trip: updated });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to update trip',
      });
    }
  });

  // Delete trip
  app.delete('/api/trips/:tripId', requireAuth, async (req: AuthRequest, res) => {
    const tripId = parsePositiveId(req.params.tripId);
    if (!tripId) {
      res.status(400).json({ error: 'Invalid trip ID' });
      return;
    }

    try {
      const user = await resolveDbUser(req);
      const ok = await deleteTripForUser(user.id, tripId);
      if (!ok) {
        res.status(404).json({ error: 'Trip not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to delete trip',
      });
    }
  });

  // Add member
  app.post('/api/trips/:tripId/members', requireAuth, async (req: AuthRequest, res) => {
    const tripId = parsePositiveId(req.params.tripId);
    if (!tripId) {
      res.status(400).json({ error: 'Invalid trip ID' });
      return;
    }

    const parsed = memberInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid member details' });
      return;
    }

    try {
      const user = await resolveDbUser(req);
      const member = await addMemberToTrip(user.id, tripId, parsed.data);
      if (!member) {
        res.status(404).json({ error: 'Trip not found' });
        return;
      }
      res.status(201).json({ member });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to add member',
      });
    }
  });

  // Update member
  app.patch('/api/trips/:tripId/members/:memberId', requireAuth, async (req: AuthRequest, res) => {
    const tripId = parsePositiveId(req.params.tripId);
    const memberId = parsePositiveId(req.params.memberId);
    if (!tripId || !memberId) {
      res.status(400).json({ error: 'Invalid ID' });
      return;
    }

    const parsed = updateMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid member update' });
      return;
    }

    try {
      const user = await resolveDbUser(req);
      const member = await updateMemberInTrip(user.id, tripId, memberId, parsed.data);
      if (!member) {
        res.status(404).json({ error: 'Member not found' });
        return;
      }
      res.json({ member });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to update member',
      });
    }
  });

  // Delete member
  app.delete('/api/trips/:tripId/members/:memberId', requireAuth, async (req: AuthRequest, res) => {
    const tripId = parsePositiveId(req.params.tripId);
    const memberId = parsePositiveId(req.params.memberId);
    if (!tripId || !memberId) {
      res.status(400).json({ error: 'Invalid ID' });
      return;
    }

    try {
      const user = await resolveDbUser(req);
      const ok = await deleteMemberFromTrip(user.id, tripId, memberId);
      if (!ok) {
        res.status(404).json({ error: 'Member not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to remove member',
      });
    }
  });

  // Add transaction (expense or contribution top-up)
  app.post('/api/trips/:tripId/transactions', requireAuth, async (req: AuthRequest, res) => {
    const tripId = parsePositiveId(req.params.tripId);
    if (!tripId) {
      res.status(400).json({ error: 'Invalid trip ID' });
      return;
    }

    const parsed = createTxSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transaction details' });
      return;
    }

    try {
      const user = await resolveDbUser(req);
      const transaction = await addTransactionToTrip(user.id, tripId, parsed.data);
      if (!transaction) {
        res.status(404).json({ error: 'Trip not found' });
        return;
      }
      res.status(201).json({ transaction });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to add transaction';
      const status = message.includes('Selected member') ? 400 : 500;
      res.status(status).json({ error: message });
    }
  });

  // Update transaction
  app.patch('/api/trips/:tripId/transactions/:txId', requireAuth, async (req: AuthRequest, res) => {
    const tripId = parsePositiveId(req.params.tripId);
    const txId = parsePositiveId(req.params.txId);
    if (!tripId || !txId) {
      res.status(400).json({ error: 'Invalid ID' });
      return;
    }

    const parsed = updateTxSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transaction update' });
      return;
    }

    try {
      const user = await resolveDbUser(req);
      const transaction = await updateTransactionInTrip(user.id, tripId, txId, parsed.data);
      if (!transaction) {
        res.status(404).json({ error: 'Transaction not found' });
        return;
      }
      res.json({ transaction });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update transaction';
      const status = message.includes('Selected member') ? 400 : 500;
      res.status(status).json({ error: message });
    }
  });

  // Delete transaction
  app.delete('/api/trips/:tripId/transactions/:txId', requireAuth, async (req: AuthRequest, res) => {
    const tripId = parsePositiveId(req.params.tripId);
    const txId = parsePositiveId(req.params.txId);
    if (!tripId || !txId) {
      res.status(400).json({ error: 'Invalid ID' });
      return;
    }

    try {
      const user = await resolveDbUser(req);
      const ok = await deleteTransactionFromTrip(user.id, tripId, txId);
      if (!ok) {
        res.status(404).json({ error: 'Transaction not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to delete transaction',
      });
    }
  });

  // Vite middleware in development, static dist in production
  if (!isProd) {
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
    console.log(`TripPool server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
