import { authFetch } from './firebase.ts';
import type {
  CurrencyCode,
  ExpenseCategory,
  Member,
  PaymentMode,
  Transaction,
  TransactionType,
  Trip,
  TripDetail,
  TripStatus,
  TripSummaryCard,
} from '../shared/types.ts';

async function parseResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : 'Something went wrong. Please try again.';
    throw new Error(message);
  }
  return data as T;
}

export async function fetchTrips(): Promise<TripSummaryCard[]> {
  const res = await authFetch('/api/trips');
  const data = await parseResponse<{ trips: TripSummaryCard[] }>(res);
  return data.trips;
}

export async function fetchTripDetail(tripId: number): Promise<TripDetail> {
  const res = await authFetch(`/api/trips/${tripId}`);
  return parseResponse<TripDetail>(res);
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
  const res = await authFetch('/api/trips', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseResponse<TripDetail>(res);
}

export async function createSampleTrip(): Promise<TripDetail> {
  const res = await authFetch('/api/trips/sample', { method: 'POST' });
  return parseResponse<TripDetail>(res);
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
  const res = await authFetch(`/api/trips/${tripId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  const data = await parseResponse<{ trip: Trip }>(res);
  return data.trip;
}

export async function deleteTrip(tripId: number): Promise<void> {
  const res = await authFetch(`/api/trips/${tripId}`, { method: 'DELETE' });
  await parseResponse<{ deleted: boolean }>(res);
}

export interface MemberPayload {
  name: string;
  phone?: string | null;
  initialCash: number;
  initialUpi: number;
  avatarColor: string;
}

export async function addMember(tripId: number, payload: MemberPayload): Promise<Member> {
  const res = await authFetch(`/api/trips/${tripId}/members`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await parseResponse<{ member: Member }>(res);
  return data.member;
}

export async function updateMember(
  tripId: number,
  memberId: number,
  payload: Partial<MemberPayload>,
): Promise<Member> {
  const res = await authFetch(`/api/trips/${tripId}/members/${memberId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  const data = await parseResponse<{ member: Member }>(res);
  return data.member;
}

export async function deleteMember(tripId: number, memberId: number): Promise<void> {
  const res = await authFetch(`/api/trips/${tripId}/members/${memberId}`, {
    method: 'DELETE',
  });
  await parseResponse<{ deleted: boolean }>(res);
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
  const res = await authFetch(`/api/trips/${tripId}/transactions`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await parseResponse<{ transaction: Transaction }>(res);
  return data.transaction;
}

export async function updateTransaction(
  tripId: number,
  txId: number,
  payload: Partial<TransactionPayload>,
): Promise<Transaction> {
  const res = await authFetch(`/api/trips/${tripId}/transactions/${txId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  const data = await parseResponse<{ transaction: Transaction }>(res);
  return data.transaction;
}

export async function deleteTransaction(tripId: number, txId: number): Promise<void> {
  const res = await authFetch(`/api/trips/${tripId}/transactions/${txId}`, {
    method: 'DELETE',
  });
  await parseResponse<{ deleted: boolean }>(res);
}
