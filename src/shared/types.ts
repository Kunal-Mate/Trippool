export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';
export type PaymentMode = 'cash' | 'upi';
export type TransactionType = 'expense' | 'contribution';
export type BuiltInExpenseCategory =
  | 'stay'
  | 'food'
  | 'transport'
  | 'activities'
  | 'shopping'
  | 'other'
  | 'topup';
export type ExpenseCategory = string;
export type TripStatus = 'active' | 'completed';

export type TripRole = 'owner' | 'member';
export type TripInviteStatus = 'pending' | 'accepted' | 'declined';

export interface Trip {
  id: number;
  userId: number;
  ownerUid?: string;
  ownerName?: string | null;
  ownerEmail?: string | null;
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: CurrencyCode;
  notes: string | null;
  coverImage: string | null;
  status: TripStatus;
  createdAt: string;
}

export interface TripSummaryCard extends Trip {
  memberCount: number;
  transactionCount: number;
  totalCollected: number;
  totalSpent: number;
  cashRemaining: number;
  upiRemaining: number;
  totalRemaining: number;
  role: TripRole;
}

export interface Member {
  id: number;
  tripId: number;
  name: string;
  phone: string | null;
  email?: string | null;
  initialCash: number;
  initialUpi: number;
  avatarColor: string;
  createdAt: string;
}

export interface Transaction {
  id: number;
  tripId: number;
  type: TransactionType;
  title: string;
  category: ExpenseCategory;
  amount: number;
  paymentMode: PaymentMode;
  memberId: number | null;
  txDate: string;
  notes: string | null;
  createdByUid?: string | null;
  createdByName?: string | null;
  createdAt: string;
}

export interface TripInvite {
  id: string;
  tripId: number;
  tripDocId: string;
  memberId: number | null;
  ownerUid: string;
  ownerName: string | null;
  ownerEmail: string | null;
  tripName: string;
  destination: string;
  startDate: string;
  endDate: string;
  inviteeEmail: string;
  inviteeName: string | null;
  status: TripInviteStatus;
  acceptedUid: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TripDetail {
  trip: Trip;
  members: Member[];
  transactions: Transaction[];
  invites: TripInvite[];
  userRole: TripRole;
}

export interface MemberBalance {
  member: Member;
  initialCash: number;
  initialUpi: number;
  topUpCash: number;
  topUpUpi: number;
  totalCashContributed: number;
  totalUpiContributed: number;
  totalContributed: number;
  cashShareSpent: number;
  upiShareSpent: number;
  totalShareSpent: number;
  cashRemaining: number;
  upiRemaining: number;
  totalRemaining: number;
  percentUsed: number;
}

export interface DayBreakdown {
  date: string;
  dayLabel: string;
  shortDate: string;
  cashSpent: number;
  upiSpent: number;
  totalSpent: number;
  cumulativeSpent: number;
  remainingAfterDay: number;
  cashRemainingAfterDay: number;
  upiRemainingAfterDay: number;
  expenseCount: number;
}

export interface CategoryBreakdown {
  category: ExpenseCategory;
  label: string;
  cashSpent: number;
  upiSpent: number;
  totalSpent: number;
  percent: number;
  count: number;
}

export interface TripBudgetMetrics {
  initialCashCollected: number;
  initialUpiCollected: number;
  topUpCashCollected: number;
  topUpUpiCollected: number;
  totalCashCollected: number;
  totalUpiCollected: number;
  totalCollected: number;

  totalCashSpent: number;
  totalUpiSpent: number;
  totalSpent: number;

  cashRemaining: number;
  upiRemaining: number;
  totalRemaining: number;

  percentPoolUsed: number;
  percentCashUsed: number;
  percentUpiUsed: number;

  memberCount: number;
  perPersonSpent: number;
  perPersonCashSpent: number;
  perPersonUpiSpent: number;
  perPersonRemaining: number;

  activeDays: number;
  tripLengthDays: number;
  avgDailySpend: number;
  expenseCount: number;
  contributionCount: number;

  memberBalances: MemberBalance[];
  dailyBreakdown: DayBreakdown[];
  categoryBreakdown: CategoryBreakdown[];
}

export const TRIP_COVER_PRESETS = [
  {
    id: 'coastal',
    label: 'Coastal Highway',
    url: '/src/assets/images/hero_trip_ledger_1797680083424.jpg',
  },
  {
    id: 'beach',
    label: 'Beach Coast',
    url: '/src/assets/images/trip_cover_goa_1797680088114.jpg',
  },
  {
    id: 'mountains',
    label: 'Mountain Valley',
    url: '/src/assets/images/trip_cover_mountains_1797680088044.jpg',
  },
  {
    id: 'heritage',
    label: 'Heritage Courtyard',
    url: '/src/assets/images/trip_cover_heritage_1797680089618.jpg',
  },
] as const;

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; locale: string; label: string }> = {
  INR: { symbol: '₹', locale: 'en-IN', label: 'INR (₹)' },
  USD: { symbol: '$', locale: 'en-US', label: 'USD ($)' },
  EUR: { symbol: '€', locale: 'de-DE', label: 'EUR (€)' },
  GBP: { symbol: '£', locale: 'en-GB', label: 'GBP (£)' },
};

export const EXPENSE_CATEGORIES: { id: ExpenseCategory; label: string; color: string }[] = [
  { id: 'stay', label: 'Stay', color: '#0F766E' },
  { id: 'food', label: 'Food & Dining', color: '#D97706' },
  { id: 'transport', label: 'Transport', color: '#334155' },
  { id: 'activities', label: 'Activities', color: '#0284C7' },
  { id: 'shopping', label: 'Shopping', color: '#7C3AED' },
  { id: 'other', label: 'Other', color: '#64748B' },
];

export const MEMBER_AVATAR_COLORS = [
  '#0F766E',
  '#B45309',
  '#1D4ED8',
  '#334155',
  '#047857',
  '#6D28D9',
  '#BE123C',
  '#0369A1',
];
