import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';
import { computeTripBudgetMetrics } from '../shared/budget.ts';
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

let lastId = 0;
function generateNumericId(): number {
  const candidate = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  lastId = candidate <= lastId ? lastId + 1 : candidate;
  return lastId;
}

function requireUser() {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  return user;
}

function toIso(value: unknown): string {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function mapTrip(data: DocumentData): Trip {
  return {
    id: Number(data.id),
    userId: Number(data.userId ?? 1),
    name: String(data.name ?? ''),
    destination: String(data.destination ?? ''),
    startDate: String(data.startDate ?? ''),
    endDate: String(data.endDate ?? ''),
    currency: (data.currency as CurrencyCode) || 'INR',
    notes: data.notes ?? null,
    coverImage: data.coverImage ?? null,
    status: (data.status as TripStatus) || 'active',
    createdAt: toIso(data.createdAt),
  };
}

function mapMember(data: DocumentData): Member {
  return {
    id: Number(data.id),
    tripId: Number(data.tripId),
    name: String(data.name ?? ''),
    phone: data.phone ?? null,
    initialCash: Number(data.initialCash) || 0,
    initialUpi: Number(data.initialUpi) || 0,
    avatarColor: String(data.avatarColor || '#0F766E'),
    createdAt: toIso(data.createdAt),
  };
}

function mapTransaction(data: DocumentData): Transaction {
  return {
    id: Number(data.id),
    tripId: Number(data.tripId),
    type: (data.type as TransactionType) || 'expense',
    title: String(data.title ?? ''),
    category: (data.category as ExpenseCategory) || 'other',
    amount: Number(data.amount) || 0,
    paymentMode: (data.paymentMode as PaymentMode) || 'upi',
    memberId: data.memberId == null ? null : Number(data.memberId),
    txDate: String(data.txDate ?? ''),
    notes: data.notes ?? null,
    createdAt: toIso(data.createdAt),
  };
}

export async function fetchTrips(): Promise<TripSummaryCard[]> {
  await auth.authStateReady();
  const user = requireUser();
  const path = 'trips';

  try {
    const q = query(collection(db, path), where('ownerUid', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    const trips = snap.docs
      .map((d) => mapTrip(d.data()))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const summaries = await Promise.all(
      trips.map(async (trip) => {
        const [membersSnap, txSnap] = await Promise.all([
          getDocs(query(collection(db, `trips/${trip.id}/members`), limit(100))),
          getDocs(query(collection(db, `trips/${trip.id}/transactions`), limit(500))),
        ]);
        const mappedMembers = membersSnap.docs.map((d) => mapMember(d.data()));
        const mappedTx = txSnap.docs.map((d) => mapTransaction(d.data()));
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
        };
      }),
    );

    return summaries;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchTripDetail(tripId: number): Promise<TripDetail> {
  await auth.authStateReady();
  requireUser();
  const tripPath = `trips/${tripId}`;

  try {
    const tripSnap = await getDoc(doc(db, tripPath));
    if (!tripSnap.exists()) {
      throw new Error('Trip not found.');
    }
    const [membersSnap, txSnap] = await Promise.all([
      getDocs(query(collection(db, `${tripPath}/members`), limit(100))),
      getDocs(query(collection(db, `${tripPath}/transactions`), limit(500))),
    ]);

    const mappedMembers = membersSnap.docs
      .map((d) => mapMember(d.data()))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const mappedTx = txSnap.docs
      .map((d) => mapTransaction(d.data()))
      .sort((a, b) => b.txDate.localeCompare(a.txDate) || b.id - a.id);

    return {
      trip: mapTrip(tripSnap.data()),
      members: mappedMembers,
      transactions: mappedTx,
    };
  } catch (error) {
    if (error instanceof Error && error.message === 'Trip not found.') throw error;
    handleFirestoreError(error, OperationType.GET, tripPath);
  }
}

export interface CreateTripPayload {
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
}

export async function createTrip(payload: CreateTripPayload): Promise<TripDetail> {
  await auth.authStateReady();
  const user = requireUser();
  const tripId = generateNumericId();
  const tripPath = `trips/${tripId}`;
  const nowIso = new Date().toISOString();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, tripPath), {
      id: tripId,
      ownerUid: user.uid,
      userId: 1,
      name: payload.name.trim().slice(0, 100),
      destination: payload.destination.trim().slice(0, 100),
      startDate: payload.startDate,
      endDate: payload.endDate,
      currency: payload.currency,
      notes: payload.notes ? payload.notes.trim().slice(0, 500) : null,
      coverImage: payload.coverImage ?? TRIP_COVER_PRESETS[0].url,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const createdMembers: Member[] = payload.members.map((m) => {
      const memberId = generateNumericId();
      batch.set(doc(db, `${tripPath}/members/${memberId}`), {
        id: memberId,
        tripId,
        ownerUid: user.uid,
        name: m.name.trim().slice(0, 80),
        phone: m.phone ? m.phone.trim().slice(0, 30) : null,
        initialCash: Math.max(0, Number(m.initialCash) || 0),
        initialUpi: Math.max(0, Number(m.initialUpi) || 0),
        avatarColor: m.avatarColor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        id: memberId,
        tripId,
        name: m.name.trim().slice(0, 80),
        phone: m.phone ? m.phone.trim().slice(0, 30) : null,
        initialCash: Math.max(0, Number(m.initialCash) || 0),
        initialUpi: Math.max(0, Number(m.initialUpi) || 0),
        avatarColor: m.avatarColor,
        createdAt: nowIso,
      };
    });

    await batch.commit();

    return {
      trip: {
        id: tripId,
        userId: 1,
        name: payload.name.trim().slice(0, 100),
        destination: payload.destination.trim().slice(0, 100),
        startDate: payload.startDate,
        endDate: payload.endDate,
        currency: payload.currency,
        notes: payload.notes ? payload.notes.trim().slice(0, 500) : null,
        coverImage: payload.coverImage ?? TRIP_COVER_PRESETS[0].url,
        status: 'active',
        createdAt: nowIso,
      },
      members: createdMembers,
      transactions: [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, tripPath);
  }
}

export async function createSampleTrip(): Promise<TripDetail> {
  await auth.authStateReady();
  const user = requireUser();
  const tripId = generateNumericId();
  const tripPath = `trips/${tripId}`;
  const nowIso = new Date().toISOString();

  const memberSeed = [
    { name: 'Aarav Sharma', phone: '98200 11223', initialCash: 3500, initialUpi: 6500, avatarColor: '#0F766E' },
    { name: 'Priya Nair', phone: '98201 44556', initialCash: 3000, initialUpi: 7000, avatarColor: '#B45309' },
    { name: 'Rohan Mehta', phone: '98202 77889', initialCash: 4000, initialUpi: 6000, avatarColor: '#1D4ED8' },
    { name: 'Ananya Verma', phone: '98203 33445', initialCash: 2500, initialUpi: 7500, avatarColor: '#334155' },
  ];

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, tripPath), {
      id: tripId,
      ownerUid: user.uid,
      userId: 1,
      name: 'Goa Coast Weekend',
      destination: 'North & South Goa',
      startDate: '2026-12-16',
      endDate: '2026-12-19',
      currency: 'INR',
      notes: 'Upfront shared pool funded in both Cash and UPI at trip kickoff.',
      coverImage: TRIP_COVER_PRESETS[1].url,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const createdMembers: Member[] = memberSeed.map((m) => {
      const memberId = generateNumericId();
      batch.set(doc(db, `${tripPath}/members/${memberId}`), {
        id: memberId,
        tripId,
        ownerUid: user.uid,
        name: m.name,
        phone: m.phone,
        initialCash: m.initialCash,
        initialUpi: m.initialUpi,
        avatarColor: m.avatarColor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        id: memberId,
        tripId,
        ...m,
        createdAt: nowIso,
      };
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
      { type: 'expense', title: 'Boutique Beach Villa (3 Nights)', category: 'stay', amount: 12800, paymentMode: 'upi', memberId: createdMembers[0].id, txDate: '2026-12-16', notes: 'Advance & balance settled online' },
      { type: 'expense', title: 'Airport Taxi to Anjuna', category: 'transport', amount: 1800, paymentMode: 'cash', memberId: createdMembers[2].id, txDate: '2026-12-16', notes: 'Local cash fare' },
      { type: 'expense', title: 'Welcome Seafood Dinner', category: 'food', amount: 3450, paymentMode: 'upi', memberId: createdMembers[1].id, txDate: '2026-12-16', notes: 'Fisherman Cove shack' },
      { type: 'expense', title: 'Two-Wheeler Rentals (2 Days)', category: 'transport', amount: 2400, paymentMode: 'cash', memberId: createdMembers[2].id, txDate: '2026-12-17', notes: '4 scooters + helmets' },
      { type: 'expense', title: 'Morning Coffee & Breakfast', category: 'food', amount: 1240, paymentMode: 'upi', memberId: createdMembers[3].id, txDate: '2026-12-17', notes: 'Artjuna Cafe' },
    ];

    const createdTx: Transaction[] = txSeed.map((t) => {
      const txId = generateNumericId();
      batch.set(doc(db, `${tripPath}/transactions/${txId}`), {
        id: txId,
        tripId,
        ownerUid: user.uid,
        type: t.type,
        title: t.title,
        category: t.category,
        amount: t.amount,
        paymentMode: t.paymentMode,
        memberId: t.memberId,
        txDate: t.txDate,
        notes: t.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        id: txId,
        tripId,
        ...t,
        createdAt: nowIso,
      };
    });

    await batch.commit();

    return {
      trip: {
        id: tripId,
        userId: 1,
        name: 'Goa Coast Weekend',
        destination: 'North & South Goa',
        startDate: '2026-12-16',
        endDate: '2026-12-19',
        currency: 'INR',
        notes: 'Upfront shared pool funded in both Cash and UPI at trip kickoff.',
        coverImage: TRIP_COVER_PRESETS[1].url,
        status: 'active',
        createdAt: nowIso,
      },
      members: createdMembers,
      transactions: createdTx,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, tripPath);
  }
}

export async function updateTrip(
  tripId: number,
  payload: Partial<{
    name: string;
    destination: string;
    startDate: string;
    endDate: string;
    currency: CurrencyCode;
    notes: string | null;
    coverImage: string | null;
    status: TripStatus;
  }>,
): Promise<Trip> {
  await auth.authStateReady();
  requireUser();
  const tripPath = `trips/${tripId}`;

  try {
    const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (payload.name !== undefined) updateData.name = payload.name.trim().slice(0, 100);
    if (payload.destination !== undefined) updateData.destination = payload.destination.trim().slice(0, 100);
    if (payload.startDate !== undefined) updateData.startDate = payload.startDate;
    if (payload.endDate !== undefined) updateData.endDate = payload.endDate;
    if (payload.currency !== undefined) updateData.currency = payload.currency;
    if (payload.notes !== undefined) updateData.notes = payload.notes ? payload.notes.trim().slice(0, 500) : null;
    if (payload.coverImage !== undefined) updateData.coverImage = payload.coverImage;
    if (payload.status !== undefined) updateData.status = payload.status;

    await updateDoc(doc(db, tripPath), updateData);
    const updatedSnap = await getDoc(doc(db, tripPath));
    return mapTrip(updatedSnap.data()!);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, tripPath);
  }
}

export async function deleteTrip(tripId: number): Promise<void> {
  await auth.authStateReady();
  requireUser();
  const tripPath = `trips/${tripId}`;

  try {
    const [membersSnap, txSnap] = await Promise.all([
      getDocs(query(collection(db, `${tripPath}/members`), limit(100))),
      getDocs(query(collection(db, `${tripPath}/transactions`), limit(500))),
    ]);
    const batch = writeBatch(db);
    for (const d of membersSnap.docs) batch.delete(d.ref);
    for (const d of txSnap.docs) batch.delete(d.ref);
    batch.delete(doc(db, tripPath));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, tripPath);
  }
}

export interface MemberPayload {
  name: string;
  phone?: string | null;
  initialCash: number;
  initialUpi: number;
  avatarColor: string;
}

export async function addMember(tripId: number, payload: MemberPayload): Promise<Member> {
  await auth.authStateReady();
  const user = requireUser();
  const memberId = generateNumericId();
  const memberPath = `trips/${tripId}/members/${memberId}`;

  try {
    await setDoc(doc(db, memberPath), {
      id: memberId,
      tripId,
      ownerUid: user.uid,
      name: payload.name.trim().slice(0, 80),
      phone: payload.phone ? payload.phone.trim().slice(0, 30) : null,
      initialCash: Math.max(0, Number(payload.initialCash) || 0),
      initialUpi: Math.max(0, Number(payload.initialUpi) || 0),
      avatarColor: payload.avatarColor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: memberId,
      tripId,
      name: payload.name.trim().slice(0, 80),
      phone: payload.phone ? payload.phone.trim().slice(0, 30) : null,
      initialCash: Math.max(0, Number(payload.initialCash) || 0),
      initialUpi: Math.max(0, Number(payload.initialUpi) || 0),
      avatarColor: payload.avatarColor,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, memberPath);
  }
}

export async function updateMember(
  tripId: number,
  memberId: number,
  payload: Partial<MemberPayload>,
): Promise<Member> {
  await auth.authStateReady();
  requireUser();
  const memberPath = `trips/${tripId}/members/${memberId}`;

  try {
    const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (payload.name !== undefined) updateData.name = payload.name.trim().slice(0, 80);
    if (payload.phone !== undefined) updateData.phone = payload.phone ? payload.phone.trim().slice(0, 30) : null;
    if (payload.initialCash !== undefined) updateData.initialCash = Math.max(0, Number(payload.initialCash) || 0);
    if (payload.initialUpi !== undefined) updateData.initialUpi = Math.max(0, Number(payload.initialUpi) || 0);
    if (payload.avatarColor !== undefined) updateData.avatarColor = payload.avatarColor;

    await updateDoc(doc(db, memberPath), updateData);
    const snap = await getDoc(doc(db, memberPath));
    return mapMember(snap.data()!);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, memberPath);
  }
}

export async function deleteMember(tripId: number, memberId: number): Promise<void> {
  await auth.authStateReady();
  requireUser();
  const memberPath = `trips/${tripId}/members/${memberId}`;

  try {
    const txSnap = await getDocs(
      query(
        collection(db, `trips/${tripId}/transactions`),
        where('memberId', '==', memberId),
        limit(500),
      ),
    );
    const batch = writeBatch(db);
    for (const d of txSnap.docs) {
      batch.update(d.ref, { memberId: null, updatedAt: serverTimestamp() });
    }
    batch.delete(doc(db, memberPath));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, memberPath);
  }
}

export interface TransactionPayload {
  type: TransactionType;
  title: string;
  category: ExpenseCategory;
  amount: number;
  paymentMode: PaymentMode;
  memberId?: number | null;
  txDate: string;
  notes?: string | null;
}

export async function addTransaction(
  tripId: number,
  payload: TransactionPayload,
): Promise<Transaction> {
  await auth.authStateReady();
  const user = requireUser();
  const txId = generateNumericId();
  const txPath = `trips/${tripId}/transactions/${txId}`;
  const category = payload.type === 'contribution' ? 'topup' : payload.category.trim().slice(0, 40);

  try {
    await setDoc(doc(db, txPath), {
      id: txId,
      tripId,
      ownerUid: user.uid,
      type: payload.type,
      title: payload.title.trim().slice(0, 120),
      category,
      amount: Number(payload.amount),
      paymentMode: payload.paymentMode,
      memberId: payload.memberId ?? null,
      txDate: payload.txDate,
      notes: payload.notes ? payload.notes.trim().slice(0, 300) : null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: txId,
      tripId,
      type: payload.type,
      title: payload.title.trim().slice(0, 120),
      category,
      amount: Number(payload.amount),
      paymentMode: payload.paymentMode,
      memberId: payload.memberId ?? null,
      txDate: payload.txDate,
      notes: payload.notes ? payload.notes.trim().slice(0, 300) : null,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, txPath);
  }
}

export async function updateTransaction(
  tripId: number,
  txId: number,
  payload: Partial<TransactionPayload>,
): Promise<Transaction> {
  await auth.authStateReady();
  requireUser();
  const txPath = `trips/${tripId}/transactions/${txId}`;

  try {
    const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (payload.type !== undefined) updateData.type = payload.type;
    if (payload.title !== undefined) updateData.title = payload.title.trim().slice(0, 120);
    if (payload.category !== undefined) {
      updateData.category =
        payload.type === 'contribution' ? 'topup' : payload.category.trim().slice(0, 40);
    }
    if (payload.amount !== undefined) updateData.amount = Number(payload.amount);
    if (payload.paymentMode !== undefined) updateData.paymentMode = payload.paymentMode;
    if (payload.memberId !== undefined) updateData.memberId = payload.memberId;
    if (payload.txDate !== undefined) updateData.txDate = payload.txDate;
    if (payload.notes !== undefined) updateData.notes = payload.notes ? payload.notes.trim().slice(0, 300) : null;

    await updateDoc(doc(db, txPath), updateData);
    const snap = await getDoc(doc(db, txPath));
    return mapTransaction(snap.data()!);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, txPath);
  }
}

export async function deleteTransaction(tripId: number, txId: number): Promise<void> {
  await auth.authStateReady();
  requireUser();
  const txPath = `trips/${tripId}/transactions/${txId}`;

  try {
    await deleteDoc(doc(db, txPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, txPath);
  }
}
