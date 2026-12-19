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
  type TripInvite,
  type TripInviteStatus,
  type TripRole,
  type TripStatus,
  type TripSummaryCard,
} from '../shared/types.ts';

let lastId = 0;
function generateNumericId(): number {
  const candidate = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  lastId = candidate <= lastId ? lastId + 1 : candidate;
  return lastId;
}

export function normalizeEmail(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

export function isValidEmail(value: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim());
}

function stableHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function makeInviteId(tripId: number, email: string): string {
  return `${tripId}_${stableHash(email.trim().toLowerCase())}`;
}

export function buildInviteUrl(inviteId: string): string {
  if (typeof window === 'undefined') return `/?invite=${encodeURIComponent(inviteId)}`;
  return `${window.location.origin}/?invite=${encodeURIComponent(inviteId)}`;
}

export function buildMailtoInviteUrl(invite: TripInvite): string {
  const inviteUrl = buildInviteUrl(invite.id);
  const sender = invite.ownerName || invite.ownerEmail || 'A trip organizer';
  const greeting = invite.inviteeName ? `Hi ${invite.inviteeName},` : 'Hi,';
  const subject = `You're invited to join "${invite.tripName}" on TripPool`;
  const body = [
    greeting,
    '',
    `${sender} invited you to join the shared Cash & UPI trip budget for "${invite.tripName}" (${invite.destination}, ${invite.startDate} to ${invite.endDate}).`,
    '',
    'Open the link below and sign in with this Google email address to accept the invite and view the trip dashboard:',
    inviteUrl,
    '',
    '— Sent via TripPool',
  ].join('\n');
  return `mailto:${encodeURIComponent(invite.inviteeEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function requireUser() {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  return user;
}

function toIso(value: unknown): string {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function mapTrip(data: DocumentData): Trip {
  return {
    id: Number(data.id),
    userId: Number(data.userId ?? 1),
    ownerUid: data.ownerUid ? String(data.ownerUid) : undefined,
    ownerName: data.ownerName ?? null,
    ownerEmail: data.ownerEmail ?? null,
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
    email: data.email ?? null,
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
    createdByUid: data.createdByUid ?? null,
    createdByName: data.createdByName ?? null,
    createdAt: toIso(data.createdAt),
  };
}

function mapInvite(data: DocumentData): TripInvite {
  return {
    id: String(data.id),
    tripId: Number(data.tripId),
    tripDocId: String(data.tripDocId ?? data.tripId),
    memberId: data.memberId == null ? null : Number(data.memberId),
    ownerUid: String(data.ownerUid ?? ''),
    ownerName: data.ownerName ?? null,
    ownerEmail: data.ownerEmail ?? null,
    tripName: String(data.tripName ?? ''),
    destination: String(data.destination ?? ''),
    startDate: String(data.startDate ?? ''),
    endDate: String(data.endDate ?? ''),
    inviteeEmail: String(data.inviteeEmail ?? '').toLowerCase(),
    inviteeName: data.inviteeName ?? null,
    status: (data.status as TripInviteStatus) || 'pending',
    acceptedUid: data.acceptedUid ?? null,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

async function buildTripSummary(trip: Trip, role: TripRole): Promise<TripSummaryCard> {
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
    role,
  };
}

export interface DashboardData {
  trips: TripSummaryCard[];
  pendingInvites: TripInvite[];
  acceptedInvites: TripInvite[];
  inviteWarning?: string | null;
}

export async function fetchDashboardData(): Promise<DashboardData> {
  await auth.authStateReady();
  const user = requireUser();
  const userEmail = normalizeEmail(user.email);
  const tripsPath = 'trips';

  let ownedTrips: Trip[] = [];
  try {
    const q = query(collection(db, tripsPath), where('ownerUid', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    ownedTrips = snap.docs
      .map((d) => mapTrip(d.data()))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, tripsPath);
  }

  let pendingInvites: TripInvite[] = [];
  let acceptedInvites: TripInvite[] = [];
  let sharedTrips: Trip[] = [];
  let inviteWarning: string | null = null;

  if (userEmail) {
    try {
      const inviteQ = query(
        collection(db, 'tripInvites'),
        where('inviteeEmail', '==', userEmail),
        limit(50),
      );
      const inviteSnap = await getDocs(inviteQ);
      const allInvites = inviteSnap.docs
        .map((d) => mapInvite(d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const ownedIds = new Set(ownedTrips.map((t) => t.id));
      pendingInvites = allInvites.filter(
        (inv) => inv.status === 'pending' && !ownedIds.has(inv.tripId),
      );
      acceptedInvites = allInvites.filter(
        (inv) => inv.status === 'accepted' && !ownedIds.has(inv.tripId),
      );

      // Load each accepted shared trip (skip if revoked or deleted)
      const fetched = await Promise.all(
        acceptedInvites.map(async (inv) => {
          try {
            const snap = await getDoc(doc(db, `trips/${inv.tripDocId}`));
            return snap.exists() ? mapTrip(snap.data()) : null;
          } catch {
            return null;
          }
        }),
      );
      sharedTrips = fetched.filter((t): t is Trip => t !== null);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('permission')) {
        inviteWarning =
          'Shared trip invitations require deploying the updated Firestore security rules (firestore.rules).';
      } else {
        console.error('Failed to load invitations:', error);
      }
    }
  }

  const [ownedSummaries, sharedSummaries] = await Promise.all([
    Promise.all(ownedTrips.map((trip) => buildTripSummary(trip, 'owner'))),
    Promise.all(sharedTrips.map((trip) => buildTripSummary(trip, 'member'))),
  ]);

  return {
    trips: [...ownedSummaries, ...sharedSummaries],
    pendingInvites,
    acceptedInvites,
    inviteWarning,
  };
}

export async function fetchTrips(): Promise<TripSummaryCard[]> {
  const data = await fetchDashboardData();
  return data.trips;
}

export async function fetchTripInvites(tripId: number): Promise<TripInvite[]> {
  await auth.authStateReady();
  const user = requireUser();
  const path = 'tripInvites';

  try {
    const q = query(collection(db, path), where('ownerUid', '==', user.uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapInvite(d.data()))
      .filter((inv) => inv.tripId === tripId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchInviteById(inviteId: string): Promise<TripInvite | null> {
  await auth.authStateReady();
  const user = requireUser();
  const userEmail = normalizeEmail(user.email);
  const path = 'tripInvites';

  try {
    if (userEmail) {
      const inviteeSnap = await getDocs(
        query(collection(db, path), where('inviteeEmail', '==', userEmail), limit(50)),
      );
      const match = inviteeSnap.docs.find((d) => d.id === inviteId);
      if (match) return mapInvite(match.data());
    }

    const ownerSnap = await getDocs(
      query(collection(db, path), where('ownerUid', '==', user.uid), limit(100)),
    );
    const ownerMatch = ownerSnap.docs.find((d) => d.id === inviteId);
    return ownerMatch ? mapInvite(ownerMatch.data()) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchTripDetail(tripId: number): Promise<TripDetail> {
  await auth.authStateReady();
  const user = requireUser();
  const tripPath = `trips/${tripId}`;

  try {
    const tripSnap = await getDoc(doc(db, tripPath));
    if (!tripSnap.exists()) {
      throw new Error('Trip not found.');
    }
    const trip = mapTrip(tripSnap.data());
    const userRole: TripRole = trip.ownerUid === user.uid ? 'owner' : 'member';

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

    let invites: TripInvite[] = [];
    if (userRole === 'owner') {
      try {
        invites = await fetchTripInvites(tripId);
      } catch {
        invites = [];
      }
    }

    return {
      trip,
      members: mappedMembers,
      transactions: mappedTx,
      invites,
      userRole,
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
    email?: string | null;
    initialCash: number;
    initialUpi: number;
    avatarColor: string;
  }[];
}

export async function createTrip(payload: CreateTripPayload): Promise<TripDetail> {
  await auth.authStateReady();
  const user = requireUser();
  const tripId = generateNumericId();
  const tripDocId = String(tripId);
  const tripPath = `trips/${tripId}`;
  const nowIso = new Date().toISOString();
  const ownerName = user.displayName ? user.displayName.trim().slice(0, 100) : null;
  const ownerEmail = normalizeEmail(user.email);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, tripPath), {
      id: tripId,
      ownerUid: user.uid,
      ownerName,
      ownerEmail,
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
      const email = normalizeEmail(m.email);
      batch.set(doc(db, `${tripPath}/members/${memberId}`), {
        id: memberId,
        tripId,
        ownerUid: user.uid,
        name: m.name.trim().slice(0, 80),
        phone: m.phone ? m.phone.trim().slice(0, 30) : null,
        email,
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
        email,
        initialCash: Math.max(0, Number(m.initialCash) || 0),
        initialUpi: Math.max(0, Number(m.initialUpi) || 0),
        avatarColor: m.avatarColor,
        createdAt: nowIso,
      };
    });

    await batch.commit();

    const createdTrip: Trip = {
      id: tripId,
      userId: 1,
      ownerUid: user.uid,
      ownerName,
      ownerEmail,
      name: payload.name.trim().slice(0, 100),
      destination: payload.destination.trim().slice(0, 100),
      startDate: payload.startDate,
      endDate: payload.endDate,
      currency: payload.currency,
      notes: payload.notes ? payload.notes.trim().slice(0, 500) : null,
      coverImage: payload.coverImage ?? TRIP_COVER_PRESETS[0].url,
      status: 'active',
      createdAt: nowIso,
    };

    // Create invites for any starting members that included an email (separate commit so isTripOwner rule passes)
    const createdInvites: TripInvite[] = [];
    for (const m of createdMembers) {
      if (m.email && isValidEmail(m.email) && m.email !== ownerEmail) {
        try {
          const inviteId = makeInviteId(tripId, m.email);
          await setDoc(doc(db, `tripInvites/${inviteId}`), {
            id: inviteId,
            tripId,
            tripDocId,
            memberId: m.id,
            ownerUid: user.uid,
            ownerName,
            ownerEmail,
            tripName: createdTrip.name,
            destination: createdTrip.destination,
            startDate: createdTrip.startDate,
            endDate: createdTrip.endDate,
            inviteeEmail: m.email,
            inviteeName: m.name,
            status: 'pending',
            acceptedUid: null,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          createdInvites.push({
            id: inviteId,
            tripId,
            tripDocId,
            memberId: m.id,
            ownerUid: user.uid,
            ownerName,
            ownerEmail,
            tripName: createdTrip.name,
            destination: createdTrip.destination,
            startDate: createdTrip.startDate,
            endDate: createdTrip.endDate,
            inviteeEmail: m.email,
            inviteeName: m.name,
            status: 'pending',
            acceptedUid: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        } catch (inviteErr) {
          console.error('Could not create initial member invite:', inviteErr);
        }
      }
    }

    return {
      trip: createdTrip,
      members: createdMembers,
      transactions: [],
      invites: createdInvites,
      userRole: 'owner',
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
  const ownerName = user.displayName ? user.displayName.trim().slice(0, 100) : null;
  const ownerEmail = normalizeEmail(user.email);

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
      ownerName,
      ownerEmail,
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
        email: null,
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
        email: null,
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
        createdByUid: user.uid,
        createdByName: ownerName,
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
        createdByUid: user.uid,
        createdByName: ownerName,
        createdAt: nowIso,
      };
    });

    await batch.commit();

    return {
      trip: {
        id: tripId,
        userId: 1,
        ownerUid: user.uid,
        ownerName,
        ownerEmail,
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
      invites: [],
      userRole: 'owner',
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
  const user = requireUser();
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
    const updated = mapTrip(updatedSnap.data()!);

    // Keep invite snapshots in sync when trip metadata changes
    if (
      payload.name !== undefined ||
      payload.destination !== undefined ||
      payload.startDate !== undefined ||
      payload.endDate !== undefined
    ) {
      try {
        const invQ = query(collection(db, 'tripInvites'), where('ownerUid', '==', user.uid), limit(100));
        const invSnap = await getDocs(invQ);
        const matching = invSnap.docs.filter((d) => Number(d.data().tripId) === tripId);
        if (matching.length > 0) {
          const batch = writeBatch(db);
          for (const d of matching) {
            batch.update(d.ref, {
              tripName: updated.name,
              destination: updated.destination,
              startDate: updated.startDate,
              endDate: updated.endDate,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      } catch {
        // Non-fatal snapshot refresh
      }
    }

    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, tripPath);
  }
}

export async function deleteTrip(tripId: number): Promise<void> {
  await auth.authStateReady();
  const user = requireUser();
  const tripPath = `trips/${tripId}`;

  try {
    const [membersSnap, txSnap, accessSnap, invitesSnap] = await Promise.all([
      getDocs(query(collection(db, `${tripPath}/members`), limit(100))),
      getDocs(query(collection(db, `${tripPath}/transactions`), limit(500))),
      getDocs(query(collection(db, `${tripPath}/access`), limit(100))).catch(() => null),
      getDocs(query(collection(db, 'tripInvites'), where('ownerUid', '==', user.uid), limit(100))).catch(() => null),
    ]);
    const batch = writeBatch(db);
    for (const d of membersSnap.docs) batch.delete(d.ref);
    for (const d of txSnap.docs) batch.delete(d.ref);
    if (accessSnap) {
      for (const d of accessSnap.docs) batch.delete(d.ref);
    }
    if (invitesSnap) {
      for (const d of invitesSnap.docs) {
        if (Number(d.data().tripId) === tripId) {
          batch.delete(d.ref);
        }
      }
    }
    batch.delete(doc(db, tripPath));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, tripPath);
  }
}

export interface MemberPayload {
  name: string;
  phone?: string | null;
  email?: string | null;
  initialCash: number;
  initialUpi: number;
  avatarColor: string;
}

export async function addMember(tripId: number, payload: MemberPayload): Promise<Member> {
  await auth.authStateReady();
  const user = requireUser();
  const memberId = generateNumericId();
  const memberPath = `trips/${tripId}/members/${memberId}`;
  const email = normalizeEmail(payload.email);

  try {
    await setDoc(doc(db, memberPath), {
      id: memberId,
      tripId,
      ownerUid: user.uid,
      name: payload.name.trim().slice(0, 80),
      phone: payload.phone ? payload.phone.trim().slice(0, 30) : null,
      email,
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
      email,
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
    if (payload.phone !== undefined) {
      updateData.phone = payload.phone ? payload.phone.trim().slice(0, 30) : null;
    }
    if (payload.email !== undefined) {
      updateData.email = normalizeEmail(payload.email);
    }
    if (payload.initialCash !== undefined) {
      updateData.initialCash = Math.max(0, Number(payload.initialCash) || 0);
    }
    if (payload.initialUpi !== undefined) {
      updateData.initialUpi = Math.max(0, Number(payload.initialUpi) || 0);
    }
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
  const user = requireUser();
  const memberPath = `trips/${tripId}/members/${memberId}`;

  try {
    const [txSnap, invSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, `trips/${tripId}/transactions`),
          where('memberId', '==', memberId),
          limit(500),
        ),
      ),
      getDocs(query(collection(db, 'tripInvites'), where('ownerUid', '==', user.uid), limit(100))).catch(() => null),
    ]);
    const batch = writeBatch(db);
    for (const d of txSnap.docs) {
      batch.update(d.ref, { memberId: null, updatedAt: serverTimestamp() });
    }
    if (invSnap) {
      for (const d of invSnap.docs) {
        const invData = d.data();
        if (Number(invData.tripId) === tripId && Number(invData.memberId) === memberId) {
          if (invData.acceptedUid) {
            batch.delete(doc(db, `trips/${tripId}/access/${String(invData.acceptedUid)}`));
          }
          batch.delete(d.ref);
        }
      }
    }
    batch.delete(doc(db, memberPath));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, memberPath);
  }
}

export async function sendTripInvite(
  trip: Trip,
  input: {
    email: string;
    name?: string | null;
    memberId?: number | null;
  },
): Promise<TripInvite> {
  await auth.authStateReady();
  const user = requireUser();
  const inviteeEmail = normalizeEmail(input.email);
  if (!inviteeEmail || !isValidEmail(inviteeEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  const ownerEmail = normalizeEmail(user.email);
  if (ownerEmail && inviteeEmail === ownerEmail) {
    throw new Error('You are already the owner of this trip.');
  }

  const tripDocId = String(trip.id);
  const inviteId = makeInviteId(trip.id, inviteeEmail);
  const invitePath = `tripInvites/${inviteId}`;
  const ownerName = user.displayName ? user.displayName.trim().slice(0, 100) : trip.ownerName ?? null;
  const inviteeName = input.name ? input.name.trim().slice(0, 80) : null;
  const tripName = trip.name.trim().slice(0, 100);
  const destination = trip.destination.trim().slice(0, 100);
  const nowIso = new Date().toISOString();

  let existing: TripInvite | null = null;
  try {
    const ownerInvitesSnap = await getDocs(
      query(collection(db, 'tripInvites'), where('ownerUid', '==', user.uid), limit(100)),
    );
    const existingDoc = ownerInvitesSnap.docs.find((d) => d.id === inviteId);
    if (existingDoc) {
      existing = mapInvite(existingDoc.data());
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tripInvites');
  }

  if (existing) {
    try {
      const nextMemberId = input.memberId ?? existing.memberId;
      const nextInviteeName = inviteeName ?? existing.inviteeName;
      const reopenDeclined = existing.status === 'declined';

      if (reopenDeclined) {
        await updateDoc(doc(db, invitePath), {
          memberId: nextMemberId,
          inviteeName: nextInviteeName,
          tripName,
          destination,
          startDate: trip.startDate,
          endDate: trip.endDate,
          status: 'pending',
          acceptedUid: null,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, invitePath), {
          memberId: nextMemberId,
          inviteeName: nextInviteeName,
          tripName,
          destination,
          startDate: trip.startDate,
          endDate: trip.endDate,
          updatedAt: serverTimestamp(),
        });
      }

      return {
        ...existing,
        memberId: nextMemberId,
        inviteeName: nextInviteeName,
        tripName,
        destination,
        startDate: trip.startDate,
        endDate: trip.endDate,
        status: reopenDeclined ? 'pending' : existing.status,
        acceptedUid: reopenDeclined ? null : existing.acceptedUid,
        updatedAt: nowIso,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, invitePath);
    }
  }

  try {
    const memberId = input.memberId ?? null;
    const resolvedOwnerEmail = ownerEmail ?? trip.ownerEmail ?? null;

    await setDoc(doc(db, invitePath), {
      id: inviteId,
      tripId: trip.id,
      tripDocId,
      memberId,
      ownerUid: user.uid,
      ownerName,
      ownerEmail: resolvedOwnerEmail,
      tripName,
      destination,
      startDate: trip.startDate,
      endDate: trip.endDate,
      inviteeEmail,
      inviteeName,
      status: 'pending',
      acceptedUid: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: inviteId,
      tripId: trip.id,
      tripDocId,
      memberId,
      ownerUid: user.uid,
      ownerName,
      ownerEmail: resolvedOwnerEmail,
      tripName,
      destination,
      startDate: trip.startDate,
      endDate: trip.endDate,
      inviteeEmail,
      inviteeName,
      status: 'pending',
      acceptedUid: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, invitePath);
  }
}

export async function revokeTripInvite(invite: TripInvite): Promise<void> {
  await auth.authStateReady();
  requireUser();
  const invitePath = `tripInvites/${invite.id}`;

  try {
    const batch = writeBatch(db);
    if (invite.acceptedUid) {
      batch.delete(doc(db, `trips/${invite.tripDocId}/access/${invite.acceptedUid}`));
    }
    batch.delete(doc(db, invitePath));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, invitePath);
  }
}

export async function acceptTripInvite(invite: TripInvite): Promise<void> {
  await auth.authStateReady();
  const user = requireUser();
  const userEmail = normalizeEmail(user.email);
  if (!userEmail || userEmail !== invite.inviteeEmail.toLowerCase()) {
    throw new Error(
      `This invitation was sent to ${invite.inviteeEmail}. Please sign in with that Google account.`,
    );
  }

  const invitePath = `tripInvites/${invite.id}`;
  const accessPath = `trips/${invite.tripDocId}/access/${user.uid}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, invitePath), {
      status: 'accepted',
      acceptedUid: user.uid,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, accessPath), {
      uid: user.uid,
      email: userEmail,
      tripId: invite.tripId,
      tripDocId: invite.tripDocId,
      inviteId: invite.id,
      memberId: invite.memberId ?? null,
      role: 'member',
      grantedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, accessPath);
  }
}

export async function declineTripInvite(invite: TripInvite): Promise<void> {
  await auth.authStateReady();
  requireUser();
  const invitePath = `tripInvites/${invite.id}`;

  try {
    await updateDoc(doc(db, invitePath), {
      status: 'declined',
      acceptedUid: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, invitePath);
  }
}

export async function leaveSharedTrip(tripId: number): Promise<void> {
  await auth.authStateReady();
  const user = requireUser();
  const userEmail = normalizeEmail(user.email);
  const accessPath = `trips/${tripId}/access/${user.uid}`;

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, accessPath));
    if (userEmail) {
      const inviteId = makeInviteId(tripId, userEmail);
      const invSnap = await getDocs(
        query(collection(db, 'tripInvites'), where('inviteeEmail', '==', userEmail), limit(50)),
      ).catch(() => null);
      const matchingInvite = invSnap?.docs.find((d) => d.id === inviteId);
      if (matchingInvite) {
        batch.delete(matchingInvite.ref);
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, accessPath);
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
  tripOwnerUid?: string,
): Promise<Transaction> {
  await auth.authStateReady();
  const user = requireUser();
  const txId = generateNumericId();
  const txPath = `trips/${tripId}/transactions/${txId}`;
  const category = payload.type === 'contribution' ? 'topup' : payload.category.trim().slice(0, 40);
  const createdByName = user.displayName ? user.displayName.trim().slice(0, 100) : user.email ?? null;

  try {
    await setDoc(doc(db, txPath), {
      id: txId,
      tripId,
      ownerUid: tripOwnerUid || user.uid,
      createdByUid: user.uid,
      createdByName,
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
      createdByUid: user.uid,
      createdByName,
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
    if (payload.notes !== undefined) {
      updateData.notes = payload.notes ? payload.notes.trim().slice(0, 300) : null;
    }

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
