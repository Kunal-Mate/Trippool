import { and, asc, desc, eq } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from './index.ts';
import { members, transactions, trips, users } from './schema.ts';
import {
  TRIP_COVER_PRESETS,
  type CurrencyCode,
  type ExpenseCategory,
  type Member,
  type PaymentMode,
  type Transaction,
  type TransactionType,
  type Trip,
  type TripDetail,
  type TripStatus,
  type TripSummaryCard,
} from '../shared/types.ts';
import { computeTripBudgetMetrics } from '../shared/budget.ts';

interface MemUser {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  createdAt: Date;
}

const memStore = {
  nextUserId: 1,
  nextTripId: 1,
  nextMemberId: 1,
  nextTxId: 1,
  users: new Map<string, MemUser>(),
  trips: new Map<number, Trip>(),
  members: new Map<number, Member>(),
  transactions: new Map<number, Transaction>(),
};

let loggedMemWarning = false;
function useMemoryStore(): boolean {
  if (!isDatabaseConfigured()) {
    if (!loggedMemWarning) {
      console.warn('[AI Studio] PostgreSQL env vars not set — running with in-memory store (data resets on restart).');
      loggedMemWarning = true;
    }
    return true;
  }
  return false;
}

function toTrip(row: typeof trips.$inferSelect): Trip {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    destination: row.destination,
    startDate: row.startDate,
    endDate: row.endDate,
    currency: (row.currency as CurrencyCode) || 'INR',
    notes: row.notes,
    coverImage: row.coverImage,
    status: (row.status as TripStatus) || 'active',
    createdAt: row.createdAt.toISOString(),
  };
}

function toMember(row: typeof members.$inferSelect): Member {
  return {
    id: row.id,
    tripId: row.tripId,
    name: row.name,
    phone: row.phone,
    initialCash: Number(row.initialCash) || 0,
    initialUpi: Number(row.initialUpi) || 0,
    avatarColor: row.avatarColor,
    createdAt: row.createdAt.toISOString(),
  };
}

function toTransaction(row: typeof transactions.$inferSelect): Transaction {
  return {
    id: row.id,
    tripId: row.tripId,
    type: (row.type as TransactionType) || 'expense',
    title: row.title,
    category: (row.category as ExpenseCategory) || 'other',
    amount: Number(row.amount) || 0,
    paymentMode: (row.paymentMode as PaymentMode) || 'upi',
    memberId: row.memberId,
    txDate: row.txDate,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
  };
}

function wrapDbError(context: string, error: unknown): Error {
  console.error(`Database error (${context}):`, error);
  return new Error('Database operation failed. Please try again later.', { cause: error });
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null,
) {
  if (useMemoryStore()) {
    const existing = memStore.users.get(uid);
    if (existing) {
      existing.email = email;
      existing.displayName = displayName ?? null;
      existing.photoUrl = photoUrl ?? null;
      return existing;
    }
    const created: MemUser = {
      id: memStore.nextUserId++,
      uid,
      email,
      displayName: displayName ?? null,
      photoUrl: photoUrl ?? null,
      createdAt: new Date(),
    };
    memStore.users.set(uid, created);
    return created;
  }

  try {
    const db = getDb();
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
        photoUrl: photoUrl ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName ?? null,
          photoUrl: photoUrl ?? null,
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    throw wrapDbError('upsertUser', error);
  }
}

export async function listTripsForUser(userId: number): Promise<TripSummaryCard[]> {
  if (useMemoryStore()) {
    const userTrips = Array.from(memStore.trips.values())
      .filter((t) => t.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return userTrips.map((trip) => {
      const mappedMembers = Array.from(memStore.members.values()).filter((m) => m.tripId === trip.id);
      const mappedTx = Array.from(memStore.transactions.values()).filter((t) => t.tripId === trip.id);
      const metrics = computeTripBudgetMetrics(trip, mappedMembers, mappedTx);

      return {
        ...trip,
        memberCount: mappedMembers.length,
        transactionCount: mappedTx.length,
        totalCollected: metrics.totalCollected,
        totalSpent: metrics.totalSpent,
        cashRemaining: metrics.cashRemaining,
        upiRemaining: metrics.upiRemaining,
        totalRemaining: metrics.totalRemaining,
        role: 'owner' as const,
      };
    });
  }

  try {
    const db = getDb();
    const userTrips = await db
      .select()
      .from(trips)
      .where(eq(trips.userId, userId))
      .orderBy(desc(trips.createdAt));

    const summaries: TripSummaryCard[] = [];
    for (const row of userTrips) {
      const trip = toTrip(row);
      const [tripMembers, tripTx] = await Promise.all([
        db.select().from(members).where(eq(members.tripId, trip.id)),
        db.select().from(transactions).where(eq(transactions.tripId, trip.id)),
      ]);
      const mappedMembers = tripMembers.map(toMember);
      const mappedTx = tripTx.map(toTransaction);
      const metrics = computeTripBudgetMetrics(trip, mappedMembers, mappedTx);

      summaries.push({
        ...trip,
        memberCount: mappedMembers.length,
        transactionCount: mappedTx.length,
        totalCollected: metrics.totalCollected,
        totalSpent: metrics.totalSpent,
        cashRemaining: metrics.cashRemaining,
        upiRemaining: metrics.upiRemaining,
        totalRemaining: metrics.totalRemaining,
        role: 'owner',
      });
    }

    return summaries;
  } catch (error) {
    throw wrapDbError('listTripsForUser', error);
  }
}

export async function getTripDetailForUser(
  userId: number,
  tripId: number,
): Promise<TripDetail | null> {
  if (useMemoryStore()) {
    const trip = memStore.trips.get(tripId);
    if (!trip || trip.userId !== userId) return null;

    const tripMembers = Array.from(memStore.members.values())
      .filter((m) => m.tripId === tripId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const tripTx = Array.from(memStore.transactions.values())
      .filter((t) => t.tripId === tripId)
      .sort((a, b) => b.txDate.localeCompare(a.txDate) || b.id - a.id);

    return { trip, members: tripMembers, transactions: tripTx, invites: [], userRole: 'owner' };
  }

  try {
    const db = getDb();
    const [tripRow] = await db
      .select()
      .from(trips)
      .where(and(eq(trips.id, tripId), eq(trips.userId, userId)));
    if (!tripRow) return null;

    const [memberRows, txRows] = await Promise.all([
      db.select().from(members).where(eq(members.tripId, tripId)).orderBy(asc(members.createdAt)),
      db
        .select()
        .from(transactions)
        .where(eq(transactions.tripId, tripId))
        .orderBy(desc(transactions.txDate), desc(transactions.id)),
    ]);

    return {
      trip: toTrip(tripRow),
      members: memberRows.map(toMember),
      transactions: txRows.map(toTransaction),
      invites: [],
      userRole: 'owner',
    };
  } catch (error) {
    throw wrapDbError('getTripDetailForUser', error);
  }
}

export async function createTripWithMembers(
  userId: number,
  input: {
    name: string;
    destination: string;
    startDate: string;
    endDate: string;
    currency: CurrencyCode;
    notes?: string | null;
    coverImage?: string | null;
    members: {
      name: string;
      phone?: string | null;
      initialCash: number;
      initialUpi: number;
      avatarColor: string;
    }[];
  },
): Promise<TripDetail> {
  if (useMemoryStore()) {
    const nowIso = new Date().toISOString();
    const trip: Trip = {
      id: memStore.nextTripId++,
      userId,
      name: input.name,
      destination: input.destination,
      startDate: input.startDate,
      endDate: input.endDate,
      currency: input.currency,
      notes: input.notes ?? null,
      coverImage: input.coverImage ?? TRIP_COVER_PRESETS[0].url,
      status: 'active',
      createdAt: nowIso,
    };
    memStore.trips.set(trip.id, trip);

    const insertedMembers: Member[] = input.members.map((m) => {
      const member: Member = {
        id: memStore.nextMemberId++,
        tripId: trip.id,
        name: m.name,
        phone: m.phone ?? null,
        initialCash: Number(m.initialCash) || 0,
        initialUpi: Number(m.initialUpi) || 0,
        avatarColor: m.avatarColor,
        createdAt: nowIso,
      };
      memStore.members.set(member.id, member);
      return member;
    });

    return { trip, members: insertedMembers, transactions: [], invites: [], userRole: 'owner' };
  }

  try {
    const db = getDb();
    return await db.transaction(async (tx) => {
      const [insertedTrip] = await tx
        .insert(trips)
        .values({
          userId,
          name: input.name,
          destination: input.destination,
          startDate: input.startDate,
          endDate: input.endDate,
          currency: input.currency,
          notes: input.notes ?? null,
          coverImage: input.coverImage ?? TRIP_COVER_PRESETS[0].url,
          status: 'active',
        })
        .returning();

      let insertedMembers: (typeof members.$inferSelect)[] = [];
      if (input.members.length > 0) {
        insertedMembers = await tx
          .insert(members)
          .values(
            input.members.map((m) => ({
              tripId: insertedTrip.id,
              name: m.name,
              phone: m.phone ?? null,
              initialCash: m.initialCash.toFixed(2),
              initialUpi: m.initialUpi.toFixed(2),
              avatarColor: m.avatarColor,
            })),
          )
          .returning();
      }

      return {
        trip: toTrip(insertedTrip),
        members: insertedMembers.map(toMember),
        transactions: [],
        invites: [],
        userRole: 'owner' as const,
      };
    });
  } catch (error) {
    throw wrapDbError('createTripWithMembers', error);
  }
}

export async function updateTripForUser(
  userId: number,
  tripId: number,
  input: {
    name?: string;
    destination?: string;
    startDate?: string;
    endDate?: string;
    currency?: CurrencyCode;
    notes?: string | null;
    coverImage?: string | null;
    status?: TripStatus;
  },
): Promise<Trip | null> {
  if (useMemoryStore()) {
    const trip = memStore.trips.get(tripId);
    if (!trip || trip.userId !== userId) return null;

    const updated: Trip = {
      ...trip,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.destination !== undefined ? { destination: input.destination } : {}),
      ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
      ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
      ...(input.currency !== undefined ? { currency: input.currency } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.coverImage !== undefined ? { coverImage: input.coverImage } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    };
    memStore.trips.set(tripId, updated);
    return updated;
  }

  try {
    const db = getDb();
    const updatePayload: Partial<typeof trips.$inferInsert> = {};
    if (input.name !== undefined) updatePayload.name = input.name;
    if (input.destination !== undefined) updatePayload.destination = input.destination;
    if (input.startDate !== undefined) updatePayload.startDate = input.startDate;
    if (input.endDate !== undefined) updatePayload.endDate = input.endDate;
    if (input.currency !== undefined) updatePayload.currency = input.currency;
    if (input.notes !== undefined) updatePayload.notes = input.notes;
    if (input.coverImage !== undefined) updatePayload.coverImage = input.coverImage;
    if (input.status !== undefined) updatePayload.status = input.status;

    const [updated] = await db
      .update(trips)
      .set(updatePayload)
      .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
      .returning();

    return updated ? toTrip(updated) : null;
  } catch (error) {
    throw wrapDbError('updateTripForUser', error);
  }
}

export async function deleteTripForUser(userId: number, tripId: number): Promise<boolean> {
  if (useMemoryStore()) {
    const trip = memStore.trips.get(tripId);
    if (!trip || trip.userId !== userId) return false;

    memStore.trips.delete(tripId);
    for (const [id, m] of memStore.members.entries()) {
      if (m.tripId === tripId) memStore.members.delete(id);
    }
    for (const [id, t] of memStore.transactions.entries()) {
      if (t.tripId === tripId) memStore.transactions.delete(id);
    }
    return true;
  }

  try {
    const db = getDb();
    const deleted = await db
      .delete(trips)
      .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
      .returning({ id: trips.id });
    return deleted.length > 0;
  } catch (error) {
    throw wrapDbError('deleteTripForUser', error);
  }
}

async function verifyTripOwnership(userId: number, tripId: number): Promise<boolean> {
  if (useMemoryStore()) {
    const trip = memStore.trips.get(tripId);
    return Boolean(trip && trip.userId === userId);
  }

  const db = getDb();
  const [row] = await db
    .select({ id: trips.id })
    .from(trips)
    .where(and(eq(trips.id, tripId), eq(trips.userId, userId)));
  return Boolean(row);
}

export async function addMemberToTrip(
  userId: number,
  tripId: number,
  input: {
    name: string;
    phone?: string | null;
    initialCash: number;
    initialUpi: number;
    avatarColor: string;
  },
): Promise<Member | null> {
  if (useMemoryStore()) {
    const owns = await verifyTripOwnership(userId, tripId);
    if (!owns) return null;

    const member: Member = {
      id: memStore.nextMemberId++,
      tripId,
      name: input.name,
      phone: input.phone ?? null,
      initialCash: Number(input.initialCash) || 0,
      initialUpi: Number(input.initialUpi) || 0,
      avatarColor: input.avatarColor,
      createdAt: new Date().toISOString(),
    };
    memStore.members.set(member.id, member);
    return member;
  }

  try {
    const db = getDb();
    const owns = await verifyTripOwnership(userId, tripId);
    if (!owns) return null;

    const [row] = await db
      .insert(members)
      .values({
        tripId,
        name: input.name,
        phone: input.phone ?? null,
        initialCash: input.initialCash.toFixed(2),
        initialUpi: input.initialUpi.toFixed(2),
        avatarColor: input.avatarColor,
      })
      .returning();

    return toMember(row);
  } catch (error) {
    throw wrapDbError('addMemberToTrip', error);
  }
}

export async function updateMemberInTrip(
  userId: number,
  tripId: number,
  memberId: number,
  input: {
    name?: string;
    phone?: string | null;
    initialCash?: number;
    initialUpi?: number;
    avatarColor?: string;
  },
): Promise<Member | null> {
  if (useMemoryStore()) {
    const owns = await verifyTripOwnership(userId, tripId);
    if (!owns) return null;

    const existing = memStore.members.get(memberId);
    if (!existing || existing.tripId !== tripId) return null;

    const updated: Member = {
      ...existing,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.initialCash !== undefined ? { initialCash: Number(input.initialCash) || 0 } : {}),
      ...(input.initialUpi !== undefined ? { initialUpi: Number(input.initialUpi) || 0 } : {}),
      ...(input.avatarColor !== undefined ? { avatarColor: input.avatarColor } : {}),
    };
    memStore.members.set(memberId, updated);
    return updated;
  }

  try {
    const db = getDb();
    const owns = await verifyTripOwnership(userId, tripId);
    if (!owns) return null;

    const payload: Partial<typeof members.$inferInsert> = {};
    if (input.name !== undefined) payload.name = input.name;
    if (input.phone !== undefined) payload.phone = input.phone;
    if (input.initialCash !== undefined) payload.initialCash = input.initialCash.toFixed(2);
    if (input.initialUpi !== undefined) payload.initialUpi = input.initialUpi.toFixed(2);
    if (input.avatarColor !== undefined) payload.avatarColor = input.avatarColor;

    const [row] = await db
      .update(members)
      .set(payload)
      .where(and(eq(members.id, memberId), eq(members.tripId, tripId)))
      .returning();

    return row ? toMember(row) : null;
  } catch (error) {
    throw wrapDbError('updateMemberInTrip', error);
  }
}

export async function deleteMemberFromTrip(
  userId: number,
  tripId: number,
  memberId: number,
): Promise<boolean> {
  if (useMemoryStore()) {
    const owns = await verifyTripOwnership(userId, tripId);
    if (!owns) return false;

    const existing = memStore.members.get(memberId);
    if (!existing || existing.tripId !== tripId) return false;

    memStore.members.delete(memberId);
    for (const [id, tx] of memStore.transactions.entries()) {
      if (tx.tripId === tripId && tx.memberId === memberId) {
        memStore.transactions.set(id, { ...tx, memberId: null });
      }
    }
    return true;
  }

  try {
    const db = getDb();
    const owns = await verifyTripOwnership(userId, tripId);
    if (!owns) return false;

    const deleted = await db
      .delete(members)
      .where(and(eq(members.id, memberId), eq(members.tripId, tripId)))
      .returning({ id: members.id });

    return deleted.length > 0;
  } catch (error) {
    throw wrapDbError('deleteMemberFromTrip', error);
  }
}

export async function addTransactionToTrip(
  userId: number,
  tripId: number,
  input: {
    type: TransactionType;
    title: string;
    category: ExpenseCategory;
    amount: number;
    paymentMode: PaymentMode;
    memberId?: number | null;
    txDate: string;
    notes?: string | null;
  },
): Promise<Transaction | null> {
  if (useMemoryStore()) {
    const owns = await verifyTripOwnership(userId, tripId);
    if (!owns) return null;

    let safeMemberId: number | null = null;
    if (input.memberId != null) {
      const m = memStore.members.get(input.memberId);
      if (!m || m.tripId !== tripId) {
        throw new Error('Selected member does not belong to this trip.');
      }
      safeMemberId = m.id;
    }

    const tx: Transaction = {
      id: memStore.nextTxId++,
      tripId,
      type: input.type,
      title: input.title,
      category: input.type === 'contribution' ? 'topup' : input.category,
      amount: Number(input.amount) || 0,
      paymentMode: input.paymentMode,
      memberId: safeMemberId,
      txDate: input.txDate,
      notes: input.notes ?? null,
      createdAt: new Date().toISOString(),
    };
    memStore.transactions.set(tx.id, tx);
    return tx;
  }

  try {
    const db = getDb();
    const owns = await verifyTripOwnership(userId, tripId);
    if (!owns) return null;

    let safeMemberId: number | null = null;
    if (input.memberId != null) {
      const [m] = await db
        .select({ id: members.id })
        .from(members)
        .where(and(eq(members.id, input.memberId), eq(members.tripId, tripId)));
      if (!m) {
        throw new Error('Selected member does not belong to this trip.');
      }
      safeMemberId = m.id;
    }

    const [row] = await db
      .insert(transactions)
      .values({
        tripId,
        type: input.type,
        title: input.title,
        category: input.type === 'contribution' ? 'topup' : input.category,
        amount: input.amount.toFixed(2),
        paymentMode: input.paymentMode,
        memberId: safeMemberId,
        txDate: input.txDate,
        notes: input.notes ?? null,
      })
      .returning();

    return toTransaction(row);
  } catch (error) {
    if (error instanceof Error && error.message.includes('Selected member')) {
      throw error;
    }
    throw wrapDbError('addTransactionToTrip', error);
  }
}

export async function updateTransactionInTrip(
  userId: number,
  tripId: number,
  txId: number,
  input: {
    type?: TransactionType;
    title?: string;
    category?: ExpenseCategory;
    amount?: number;
    paymentMode?: PaymentMode;
    memberId?: number | null;
    txDate?: string;
    notes?: string | null;
  },
): Promise<Transaction | null> {
  if (useMemoryStore()) {
    const owns = await verifyTripOwnership(userId, tripId);
    if (!owns) return null;

    const existing = memStore.transactions.get(txId);
    if (!existing || existing.tripId !== tripId) return null;

    let safeMemberId = existing.memberId;
    if (input.memberId !== undefined) {
      if (input.memberId === null) {
        safeMemberId = null;
      } else {
        const m = memStore.members.get(input.memberId);
        if (!m || m.tripId !== tripId) {
          throw new Error('Selected member does not belong to this trip.');
        }
        safeMemberId = m.id;
      }
    }

    const nextType = input.type ?? existing.type;
    const updated: Transaction = {
      ...existing,
      type: nextType,
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.category !== undefined
        ? { category: nextType === 'contribution' ? 'topup' : input.category }
        : {}),
      ...(input.amount !== undefined ? { amount: Number(input.amount) || 0 } : {}),
      ...(input.paymentMode !== undefined ? { paymentMode: input.paymentMode } : {}),
      memberId: safeMemberId,
      ...(input.txDate !== undefined ? { txDate: input.txDate } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    };
    memStore.transactions.set(txId, updated);
    return updated;
  }

  try {
    const db = getDb();
    const owns = await verifyTripOwnership(userId, tripId);
    if (!owns) return null;

    const payload: Partial<typeof transactions.$inferInsert> = {};
    if (input.type !== undefined) payload.type = input.type;
    if (input.title !== undefined) payload.title = input.title;
    if (input.category !== undefined) {
      payload.category = input.type === 'contribution' ? 'topup' : input.category;
    }
    if (input.amount !== undefined) payload.amount = input.amount.toFixed(2);
    if (input.paymentMode !== undefined) payload.paymentMode = input.paymentMode;
    if (input.txDate !== undefined) payload.txDate = input.txDate;
    if (input.notes !== undefined) payload.notes = input.notes;

    if (input.memberId !== undefined) {
      if (input.memberId === null) {
        payload.memberId = null;
      } else {
        const [m] = await db
          .select({ id: members.id })
          .from(members)
          .where(and(eq(members.id, input.memberId), eq(members.tripId, tripId)));
        if (!m) throw new Error('Selected member does not belong to this trip.');
        payload.memberId = m.id;
      }
    }

    const [row] = await db
      .update(transactions)
      .set(payload)
      .where(and(eq(transactions.id, txId), eq(transactions.tripId, tripId)))
      .returning();

    return row ? toTransaction(row) : null;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Selected member')) {
      throw error;
    }
    throw wrapDbError('updateTransactionInTrip', error);
  }
}

export async function deleteTransactionFromTrip(
  userId: number,
  tripId: number,
  txId: number,
): Promise<boolean> {
  if (useMemoryStore()) {
    const owns = await verifyTripOwnership(userId, tripId);
    if (!owns) return false;

    const existing = memStore.transactions.get(txId);
    if (!existing || existing.tripId !== tripId) return false;

    memStore.transactions.delete(txId);
    return true;
  }

  try {
    const db = getDb();
    const owns = await verifyTripOwnership(userId, tripId);
    if (!owns) return false;

    const deleted = await db
      .delete(transactions)
      .where(and(eq(transactions.id, txId), eq(transactions.tripId, tripId)))
      .returning({ id: transactions.id });
    return deleted.length > 0;
  } catch (error) {
    throw wrapDbError('deleteTransactionFromTrip', error);
  }
}

export async function seedSampleGoaTrip(userId: number): Promise<TripDetail> {
  if (useMemoryStore()) {
    const nowIso = new Date().toISOString();
    const trip: Trip = {
      id: memStore.nextTripId++,
      userId,
      name: 'Goa Coast Weekend',
      destination: 'North & South Goa',
      startDate: '2026-12-16',
      endDate: '2026-12-19',
      currency: 'INR',
      notes: 'Upfront shared pool funded in both Cash and UPI at trip kickoff.',
      coverImage: TRIP_COVER_PRESETS[1].url,
      status: 'active',
      createdAt: nowIso,
    };
    memStore.trips.set(trip.id, trip);

    const memberSeed = [
      { name: 'Aarav Sharma', phone: '98200 11223', initialCash: 3500, initialUpi: 6500, avatarColor: '#0F766E' },
      { name: 'Priya Nair', phone: '98201 44556', initialCash: 3000, initialUpi: 7000, avatarColor: '#B45309' },
      { name: 'Rohan Mehta', phone: '98202 77889', initialCash: 4000, initialUpi: 6000, avatarColor: '#1D4ED8' },
      { name: 'Ananya Verma', phone: '98203 33445', initialCash: 2500, initialUpi: 7500, avatarColor: '#334155' },
    ];
    const insertedMembers: Member[] = memberSeed.map((m) => {
      const member: Member = {
        id: memStore.nextMemberId++,
        tripId: trip.id,
        name: m.name,
        phone: m.phone,
        initialCash: m.initialCash,
        initialUpi: m.initialUpi,
        avatarColor: m.avatarColor,
        createdAt: nowIso,
      };
      memStore.members.set(member.id, member);
      return member;
    });

    const txSeed: Array<{
      type: TransactionType;
      title: string;
      category: ExpenseCategory;
      amount: number;
      paymentMode: PaymentMode;
      memberId: number;
      txDate: string;
      notes: string;
    }> = [
      { type: 'expense', title: 'Boutique Beach Villa (3 Nights)', category: 'stay', amount: 12800, paymentMode: 'upi', memberId: insertedMembers[0].id, txDate: '2026-12-16', notes: 'Advance & balance settled online' },
      { type: 'expense', title: 'Airport Taxi to Anjuna', category: 'transport', amount: 1800, paymentMode: 'cash', memberId: insertedMembers[2].id, txDate: '2026-12-16', notes: 'Local cash fare' },
      { type: 'expense', title: 'Welcome Seafood Dinner', category: 'food', amount: 3450, paymentMode: 'upi', memberId: insertedMembers[1].id, txDate: '2026-12-16', notes: 'Fisherman Cove shack' },
      { type: 'expense', title: 'Two-Wheeler Rentals (2 Days)', category: 'transport', amount: 2400, paymentMode: 'cash', memberId: insertedMembers[2].id, txDate: '2026-12-17', notes: '4 scooters + helmets' },
      { type: 'expense', title: 'Morning Coffee & Breakfast', category: 'food', amount: 1240, paymentMode: 'upi', memberId: insertedMembers[3].id, txDate: '2026-12-17', notes: 'Artjuna Cafe' },
      { type: 'expense', title: 'Fuel & Parking Charges', category: 'transport', amount: 950, paymentMode: 'cash', memberId: insertedMembers[0].id, txDate: '2026-12-17', notes: 'Petrol pump near Vagator' },
      { type: 'expense', title: 'Kayaking at Palolem Backwaters', category: 'activities', amount: 2800, paymentMode: 'cash', memberId: insertedMembers[1].id, txDate: '2026-12-18', notes: 'Group slot for four' },
      { type: 'expense', title: 'Sunset Tapas & Mocktails', category: 'food', amount: 4120, paymentMode: 'upi', memberId: insertedMembers[0].id, txDate: '2026-12-18', notes: 'Assagao terrace' },
      { type: 'expense', title: 'Local Cashews & Souvenirs', category: 'shopping', amount: 1650, paymentMode: 'cash', memberId: insertedMembers[3].id, txDate: '2026-12-19', notes: 'Mapusa market' },
      { type: 'expense', title: 'Return Airport Transfer', category: 'transport', amount: 1900, paymentMode: 'upi', memberId: insertedMembers[1].id, txDate: '2026-12-19', notes: 'Pre-booked SUV' },
    ];
    const insertedTx: Transaction[] = txSeed.map((t) => {
      const tx: Transaction = {
        id: memStore.nextTxId++,
        tripId: trip.id,
        type: t.type,
        title: t.title,
        category: t.category,
        amount: t.amount,
        paymentMode: t.paymentMode,
        memberId: t.memberId,
        txDate: t.txDate,
        notes: t.notes,
        createdAt: nowIso,
      };
      memStore.transactions.set(tx.id, tx);
      return tx;
    });

    return { trip, members: insertedMembers, transactions: insertedTx, invites: [], userRole: 'owner' };
  }

  try {
    const db = getDb();
    return await db.transaction(async (tx) => {
      const [tripRow] = await tx
        .insert(trips)
        .values({
          userId,
          name: 'Goa Coast Weekend',
          destination: 'North & South Goa',
          startDate: '2026-12-16',
          endDate: '2026-12-19',
          currency: 'INR',
          notes: 'Upfront shared pool funded in both Cash and UPI at trip kickoff.',
          coverImage: TRIP_COVER_PRESETS[1].url,
          status: 'active',
        })
        .returning();

      const memberData = [
        { name: 'Aarav Sharma', phone: '98200 11223', initialCash: '3500.00', initialUpi: '6500.00', avatarColor: '#0F766E' },
        { name: 'Priya Nair', phone: '98201 44556', initialCash: '3000.00', initialUpi: '7000.00', avatarColor: '#B45309' },
        { name: 'Rohan Mehta', phone: '98202 77889', initialCash: '4000.00', initialUpi: '6000.00', avatarColor: '#1D4ED8' },
        { name: 'Ananya Verma', phone: '98203 33445', initialCash: '2500.00', initialUpi: '7500.00', avatarColor: '#334155' },
      ];

      const insertedMembers = await tx
        .insert(members)
        .values(memberData.map((m) => ({ ...m, tripId: tripRow.id })))
        .returning();

      const txData = [
        { type: 'expense', title: 'Boutique Beach Villa (3 Nights)', category: 'stay', amount: '12800.00', paymentMode: 'upi', memberId: insertedMembers[0].id, txDate: '2026-12-16', notes: 'Advance & balance settled online' },
        { type: 'expense', title: 'Airport Taxi to Anjuna', category: 'transport', amount: '1800.00', paymentMode: 'cash', memberId: insertedMembers[2].id, txDate: '2026-12-16', notes: 'Local cash fare' },
        { type: 'expense', title: 'Welcome Seafood Dinner', category: 'food', amount: '3450.00', paymentMode: 'upi', memberId: insertedMembers[1].id, txDate: '2026-12-16', notes: 'Fisherman Cove shack' },
        { type: 'expense', title: 'Two-Wheeler Rentals (2 Days)', category: 'transport', amount: '2400.00', paymentMode: 'cash', memberId: insertedMembers[2].id, txDate: '2026-12-17', notes: '4 scooters + helmets' },
        { type: 'expense', title: 'Morning Coffee & Breakfast', category: 'food', amount: '1240.00', paymentMode: 'upi', memberId: insertedMembers[3].id, txDate: '2026-12-17', notes: 'Artjuna Cafe' },
        { type: 'expense', title: 'Fuel & Parking Charges', category: 'transport', amount: '950.00', paymentMode: 'cash', memberId: insertedMembers[0].id, txDate: '2026-12-17', notes: 'Petrol pump near Vagator' },
        { type: 'expense', title: 'Kayaking at Palolem Backwaters', category: 'activities', amount: '2800.00', paymentMode: 'cash', memberId: insertedMembers[1].id, txDate: '2026-12-18', notes: 'Group slot for four' },
        { type: 'expense', title: 'Sunset Tapas & Mocktails', category: 'food', amount: '4120.00', paymentMode: 'upi', memberId: insertedMembers[0].id, txDate: '2026-12-18', notes: 'Assagao terrace' },
        { type: 'expense', title: 'Local Cashews & Souvenirs', category: 'shopping', amount: '1650.00', paymentMode: 'cash', memberId: insertedMembers[3].id, txDate: '2026-12-19', notes: 'Mapusa market' },
        { type: 'expense', title: 'Return Airport Transfer', category: 'transport', amount: '1900.00', paymentMode: 'upi', memberId: insertedMembers[1].id, txDate: '2026-12-19', notes: 'Pre-booked SUV' },
      ];

      const insertedTx = await tx
        .insert(transactions)
        .values(txData.map((t) => ({ ...t, tripId: tripRow.id })))
        .returning();

      return {
        trip: toTrip(tripRow),
        members: insertedMembers.map(toMember),
        transactions: insertedTx.map(toTransaction),
        invites: [],
        userRole: 'owner' as const,
      };
    });
  } catch (error) {
    throw wrapDbError('seedSampleGoaTrip', error);
  }
}
