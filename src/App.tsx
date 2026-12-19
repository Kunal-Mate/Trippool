import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  BarChart3,
  FileText,
  LayoutDashboard,
  List,
  LogOut,
  Mail,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { auth, logOut, signInWithGoogle } from './lib/firebase.ts';
import {
  acceptTripInvite,
  addMember,
  addTransaction,
  createSampleTrip,
  createTrip,
  declineTripInvite,
  deleteMember,
  deleteTransaction,
  deleteTrip,
  fetchDashboardData,
  fetchInviteById,
  fetchTripDetail,
  leaveSharedTrip,
  revokeTripInvite,
  sendTripInvite,
  updateMember,
  updateTransaction,
  updateTrip,
  type CreateTripPayload,
  type MemberPayload,
  type TransactionPayload,
} from './lib/api.ts';
import { computeTripBudgetMetrics, formatDateLabel } from './shared/budget.ts';
import type {
  CurrencyCode,
  Member,
  Transaction,
  TransactionType,
  TripDetail,
  TripInvite,
  TripStatus,
  TripSummaryCard,
} from './shared/types.ts';
import { LandingView } from './components/LandingView.tsx';
import { TripsDashboard } from './components/TripsDashboard.tsx';
import { TripOverview } from './components/TripOverview.tsx';
import { TransactionsView } from './components/TransactionsView.tsx';
import { MembersView } from './components/MembersView.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { ReportView } from './components/ReportView.tsx';
import { TripModal } from './components/TripModal.tsx';
import { MemberModal } from './components/MemberModal.tsx';
import { InviteModal } from './components/InviteModal.tsx';
import { TransactionModal } from './components/TransactionModal.tsx';
import { ConfirmModal } from './components/ConfirmModal.tsx';

type WorkspaceTab = 'overview' | 'transactions' | 'members' | 'analytics' | 'report';

const NAV_TABS: { id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: List },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'report', label: 'Report', icon: FileText },
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getInitialInviteIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('invite')?.trim();
  return raw && /^[a-zA-Z0-9_-]{1,128}$/.test(raw) ? raw : null;
}

function clearInviteParamFromUrl() {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (url.searchParams.has('invite')) {
    url.searchParams.delete('invite');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [urlInviteId, setUrlInviteId] = useState<string | null>(() => getInitialInviteIdFromUrl());
  const handledInviteRef = useRef<string | null>(null);

  const [trips, setTrips] = useState<TripSummaryCard[]>([]);
  const [pendingInvites, setPendingInvites] = useState<TripInvite[]>([]);
  const [inviteWarning, setInviteWarning] = useState<string | null>(null);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [loadingTrips, setLoadingTrips] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);

  const [selectedTripId, setSelectedTripId] = useState<number | null>(null);
  const [tripDetail, setTripDetail] = useState<TripDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');

  const [bannerError, setBannerError] = useState<string | null>(null);

  // Modals state
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<boolean>(false);

  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteTargetMember, setInviteTargetMember] = useState<Member | null>(null);
  const [inviteExisting, setInviteExisting] = useState<TripInvite | null>(null);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalType, setTxModalType] = useState<TransactionType>('expense');
  const [txDefaultMemberId, setTxDefaultMemberId] = useState<number | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setTrips([]);
        setPendingInvites([]);
        setInviteWarning(null);
        setSelectedTripId(null);
        setTripDetail(null);
        setActiveTab('overview');
        handledInviteRef.current = null;
      }
    });
    return () => unsub();
  }, []);

  const loadTrips = useCallback(async () => {
    setLoadingTrips(true);
    setBannerError(null);
    try {
      const data = await fetchDashboardData();
      setTrips(data.trips);
      setPendingInvites(data.pendingInvites);
      setInviteWarning(data.inviteWarning ?? null);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not load trips.');
    } finally {
      setLoadingTrips(false);
    }
  }, []);

  const loadTripDetail = useCallback(async (tripId: number) => {
    setLoadingDetail(true);
    setBannerError(null);
    try {
      const detail = await fetchTripDetail(tripId);
      setTripDetail(detail);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not load trip details.');
      setSelectedTripId(null);
      setTripDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadTrips();
    }
  }, [user, loadTrips]);

  // Deep-link invite handler after user signs in
  useEffect(() => {
    if (!user || !urlInviteId || handledInviteRef.current === urlInviteId) return;
    handledInviteRef.current = urlInviteId;

    void (async () => {
      try {
        const invite = await fetchInviteById(urlInviteId);
        clearInviteParamFromUrl();
        setUrlInviteId(null);

        if (!invite) {
          setBannerError('This trip invitation link is invalid or was revoked.');
          return;
        }
        const signedInEmail = user.email?.trim().toLowerCase() ?? '';
        if (invite.ownerUid === user.uid) {
          setSelectedTripId(invite.tripId);
          setActiveTab('members');
          return;
        }
        if (signedInEmail !== invite.inviteeEmail.toLowerCase()) {
          setBannerError(
            `This invitation was sent to ${invite.inviteeEmail}. Please sign out and sign in with that Google account.`,
          );
          return;
        }
        if (invite.status !== 'accepted') {
          await acceptTripInvite(invite);
        }
        await loadTrips();
        setSelectedTripId(invite.tripId);
        setActiveTab('overview');
      } catch (err) {
        clearInviteParamFromUrl();
        setUrlInviteId(null);
        setBannerError(
          err instanceof Error
            ? err.message
            : 'Could not open this invitation. Check that your Google email matches the invite.',
        );
      }
    })();
  }, [user, urlInviteId, loadTrips]);

  useEffect(() => {
    if (user && selectedTripId !== null) {
      void loadTripDetail(selectedTripId);
    }
  }, [user, selectedTripId, loadTripDetail]);

  const metrics = useMemo(() => {
    if (!tripDetail) return null;
    return computeTripBudgetMetrics(tripDetail.trip, tripDetail.members, tripDetail.transactions);
  }, [tripDetail]);

  async function handleSignIn() {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Sign-in was cancelled or failed. Please try again.';
      let friendlyMessage = message;
      if (message.includes('popup-closed-by-user')) {
        friendlyMessage = 'Sign-in popup was closed. Please try again.';
      } else if (message.includes('auth/unauthorized-domain')) {
        friendlyMessage = `Domain "${window.location.hostname}" is not authorized for Google Sign-In. Add it in Firebase Console → Authentication → Settings → Authorized domains.`;
      }
      setAuthError(friendlyMessage);
    } finally {
      setSigningIn(false);
    }
  }

  async function handleSignOut() {
    try {
      await logOut();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not sign out.');
    }
  }

  async function handleCreateTrip(payload: CreateTripPayload) {
    const detail = await createTrip(payload);
    setTripDetail(detail);
    setSelectedTripId(detail.trip.id);
    setActiveTab('overview');
    void loadTrips();
  }

  async function handleLoadSampleTrip() {
    setLoadingSample(true);
    setBannerError(null);
    try {
      const detail = await createSampleTrip();
      setTripDetail(detail);
      setSelectedTripId(detail.trip.id);
      setActiveTab('overview');
      void loadTrips();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not create sample trip.');
    } finally {
      setLoadingSample(false);
    }
  }

  async function handleAcceptInvite(invite: TripInvite) {
    setInviteBusyId(invite.id);
    setBannerError(null);
    try {
      await acceptTripInvite(invite);
      await loadTrips();
      setSelectedTripId(invite.tripId);
      setActiveTab('overview');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not accept invitation.');
    } finally {
      setInviteBusyId(null);
    }
  }

  async function handleDeclineInvite(invite: TripInvite) {
    setInviteBusyId(invite.id);
    setBannerError(null);
    try {
      await declineTripInvite(invite);
      setPendingInvites((prev) => prev.filter((i) => i.id !== invite.id));
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not decline invitation.');
    } finally {
      setInviteBusyId(null);
    }
  }

  async function handleUpdateTrip(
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
  ) {
    const updated = await updateTrip(tripId, payload);
    setTripDetail((prev) => (prev ? { ...prev, trip: updated } : prev));
    void loadTrips();
  }

  function requestDeleteTrip() {
    if (!tripDetail) return;
    const tripToDelete = tripDetail.trip;
    setConfirmState({
      title: `Delete "${tripToDelete.name}"?`,
      description:
        'This permanently deletes the trip along with all its members, invitations, and Cash/UPI transactions. This action cannot be undone.',
      confirmLabel: 'Delete Trip',
      onConfirm: async () => {
        await deleteTrip(tripToDelete.id);
        setSelectedTripId(null);
        setTripDetail(null);
        await loadTrips();
      },
    });
  }

  function requestLeaveTrip() {
    if (!tripDetail) return;
    const tripToLeave = tripDetail.trip;
    setConfirmState({
      title: `Leave "${tripToLeave.name}"?`,
      description:
        'You will no longer see this shared trip on your dashboard unless the organizer invites you again.',
      confirmLabel: 'Leave Trip',
      onConfirm: async () => {
        await leaveSharedTrip(tripToLeave.id);
        setSelectedTripId(null);
        setTripDetail(null);
        await loadTrips();
      },
    });
  }

  async function handleSaveMember(payload: MemberPayload, sendInvite: boolean) {
    if (!tripDetail) return;
    let savedMember: Member;
    if (editingMember) {
      savedMember = await updateMember(tripDetail.trip.id, editingMember.id, payload);
      setTripDetail((prev) =>
        prev
          ? {
              ...prev,
              members: prev.members.map((m) => (m.id === savedMember.id ? savedMember : m)),
            }
          : prev,
      );
    } else {
      savedMember = await addMember(tripDetail.trip.id, payload);
      setTripDetail((prev) =>
        prev ? { ...prev, members: [...prev.members, savedMember] } : prev,
      );
    }

    if (sendInvite && savedMember.email) {
      try {
        const invite = await sendTripInvite(tripDetail.trip, {
          email: savedMember.email,
          name: savedMember.name,
          memberId: savedMember.id,
        });
        setTripDetail((prev) => {
          if (!prev) return prev;
          const exists = prev.invites.some((i) => i.id === invite.id);
          return {
            ...prev,
            invites: exists
              ? prev.invites.map((i) => (i.id === invite.id ? invite : i))
              : [invite, ...prev.invites],
          };
        });
        setInviteTargetMember(savedMember);
        setInviteExisting(invite);
        setInviteModalOpen(true);
      } catch (err) {
        setBannerError(
          err instanceof Error
            ? `Member saved, but invite could not be created: ${err.message}`
            : 'Member saved, but invite could not be created.',
        );
      }
    }

    void loadTrips();
  }

  async function handleSendInvite(payload: {
    email: string;
    name: string | null;
    memberId: number | null;
  }): Promise<TripInvite> {
    if (!tripDetail) throw new Error('No trip selected.');
    const invite = await sendTripInvite(tripDetail.trip, payload);
    setTripDetail((prev) => {
      if (!prev) return prev;
      const exists = prev.invites.some((i) => i.id === invite.id);
      return {
        ...prev,
        invites: exists
          ? prev.invites.map((i) => (i.id === invite.id ? invite : i))
          : [invite, ...prev.invites],
      };
    });
    return invite;
  }

  function requestRevokeInvite(invite: TripInvite) {
    setConfirmState({
      title:
        invite.status === 'accepted'
          ? `Remove access for ${invite.inviteeEmail}?`
          : `Revoke invitation for ${invite.inviteeEmail}?`,
      description:
        invite.status === 'accepted'
          ? 'They will immediately lose access to this shared trip dashboard. Their recorded expenses remain in the pool.'
          : 'The invite link will stop working and the pending invitation will disappear from their dashboard.',
      confirmLabel: invite.status === 'accepted' ? 'Remove Access' : 'Revoke Invite',
      onConfirm: async () => {
        await revokeTripInvite(invite);
        setTripDetail((prev) =>
          prev ? { ...prev, invites: prev.invites.filter((i) => i.id !== invite.id) } : prev,
        );
      },
    });
  }

  function requestDeleteMember(member: Member) {
    if (!tripDetail) return;
    const tripId = tripDetail.trip.id;
    setConfirmState({
      title: `Remove ${member.name}?`,
      description:
        'Their upfront contribution and any linked trip invite will be removed, and expenses will be recalculated across the remaining members.',
      confirmLabel: 'Remove Member',
      onConfirm: async () => {
        await deleteMember(tripId, member.id);
        await loadTripDetail(tripId);
        void loadTrips();
      },
    });
  }

  async function handleSaveTransaction(payload: TransactionPayload) {
    if (!tripDetail) return;
    const tripId = tripDetail.trip.id;
    if (editingTx) {
      await updateTransaction(tripId, editingTx.id, payload);
    } else {
      await addTransaction(tripId, payload, tripDetail.trip.ownerUid);
    }
    await loadTripDetail(tripId);
    void loadTrips();
  }

  function requestDeleteTransaction(tx: Transaction) {
    if (!tripDetail) return;
    const tripId = tripDetail.trip.id;
    setConfirmState({
      title: `Delete "${tx.title}"?`,
      description:
        'Pool balances, per-person shares, and day-wise charts will update immediately after removal.',
      confirmLabel: 'Delete Entry',
      onConfirm: async () => {
        await deleteTransaction(tripId, tx.id);
        await loadTripDetail(tripId);
        void loadTrips();
      },
    });
  }

  function openAddExpense() {
    setEditingTx(null);
    setTxModalType('expense');
    setTxDefaultMemberId(null);
    setTxModalOpen(true);
  }

  function openAddTopUp(memberId: number | null = null) {
    setEditingTx(null);
    setTxModalType('contribution');
    setTxDefaultMemberId(memberId);
    setTxModalOpen(true);
  }

  function openEditTx(tx: Transaction) {
    setEditingTx(tx);
    setTxModalType(tx.type);
    setTxDefaultMemberId(tx.memberId);
    setTxModalOpen(true);
  }

  function openInviteModal(member: Member | null = null, existing: TripInvite | null = null) {
    setInviteTargetMember(member);
    setInviteExisting(existing);
    setInviteModalOpen(true);
  }

  async function executeConfirm() {
    if (!confirmState) return;
    setConfirmBusy(true);
    setBannerError(null);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Action failed. Please try again.');
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
    }
  }

  // Loading auth state
  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8F7]">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-teal-700" />
      </div>
    );
  }

  if (!user) {
    return (
      <LandingView
        onSignIn={handleSignIn}
        signingIn={signingIn}
        authError={authError}
        hasPendingInvite={Boolean(urlInviteId)}
      />
    );
  }

  const inTrip = selectedTripId !== null;
  const isOwner = tripDetail ? tripDetail.userRole === 'owner' : true;
  const defaultTxDate = (() => {
    const today = getTodayIso();
    if (!tripDetail) return today;
    if (today >= tripDetail.trip.startDate && today <= tripDetail.trip.endDate) return today;
    return tripDetail.trip.startDate;
  })();

  return (
    <div className="min-h-screen bg-[#F7F8F7] pb-20 text-slate-900 md:pb-10">
      {/* 3-Zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single text wordmark */}
          <button
            type="button"
            onClick={() => {
              setSelectedTripId(null);
              setTripDetail(null);
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            TripPool
          </button>

          {/* Zone 2: Concise single-line nav links */}
          {inTrip ? (
            <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
              {NAV_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === tab.id
                      ? 'border-teal-700 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          ) : (
            <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
              <button
                type="button"
                onClick={() => void loadTrips()}
                className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                All Trips
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                Sign Out
              </button>
            </nav>
          )}

          {/* Zone 3: 1 primary action */}
          {inTrip ? (
            <button
              type="button"
              onClick={openAddExpense}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 sm:px-4 sm:text-sm whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Add Expense
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditingTrip(false);
                setTripModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 sm:px-4 sm:text-sm whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              New Trip
            </button>
          )}
        </div>
      </header>

      {/* Error banner */}
      {bannerError && (
        <div className="no-print mx-auto mt-4 max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-xs font-medium underline whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      {!inTrip ? (
        <main>
          <TripsDashboard
            trips={trips}
            pendingInvites={pendingInvites}
            inviteBusyId={inviteBusyId}
            inviteWarning={inviteWarning}
            loading={loadingTrips}
            onSelectTrip={(id) => {
              setSelectedTripId(id);
              setActiveTab('overview');
            }}
            onCreateTrip={() => {
              setEditingTrip(false);
              setTripModalOpen(true);
            }}
            onLoadSampleTrip={handleLoadSampleTrip}
            onAcceptInvite={(inv) => void handleAcceptInvite(inv)}
            onDeclineInvite={(inv) => void handleDeclineInvite(inv)}
            loadingSample={loadingSample}
          />

          {/* Quiet sign-out footer row for mobile access */}
          <div className="mx-auto mt-8 flex max-w-6xl items-center justify-between border-t border-slate-200 px-4 py-6 text-xs text-slate-500 sm:px-6 lg:px-8">
            <span className="truncate">{user.email}</span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 font-medium text-slate-600 transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </main>
      ) : loadingDetail || !tripDetail || !metrics ? (
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="h-6 w-32 animate-pulse rounded bg-slate-200" />
          <div className="mt-4 h-10 w-64 animate-pulse rounded bg-slate-200" />
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
            ))}
          </div>
        </main>
      ) : (
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          {/* Contextual trip toolbar (hidden on print) */}
          <div className="no-print mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <button
                type="button"
                onClick={() => {
                  setSelectedTripId(null);
                  setTripDetail(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                All Trips
              </button>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {tripDetail.trip.name}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                <span>{tripDetail.trip.destination}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {formatDateLabel(tripDetail.trip.startDate)} –{' '}
                  {formatDateLabel(tripDetail.trip.endDate)}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {tripDetail.members.length}{' '}
                  {tripDetail.members.length === 1 ? 'member' : 'members'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{tripDetail.trip.status === 'completed' ? 'Completed' : 'Active'}</span>
                {!isOwner && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-teal-700">
                      Shared by {tripDetail.trip.ownerName || tripDetail.trip.ownerEmail || 'organizer'}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openAddTopUp(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                + Top-up Pool
              </button>
              {isOwner ? (
                <>
                  <button
                    type="button"
                    onClick={() => openInviteModal(null, null)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Mail className="h-3.5 w-3.5 text-teal-700" />
                    Invite
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTrip(true);
                      setTripModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                    aria-label="Edit trip details"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={requestDeleteTrip}
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                    aria-label="Delete trip"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={requestLeaveTrip}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Leave Trip
                </button>
              )}
            </div>
          </div>

          {activeTab === 'overview' && (
            <TripOverview
              trip={tripDetail.trip}
              members={tripDetail.members}
              transactions={tripDetail.transactions}
              metrics={metrics}
              onAddExpense={openAddExpense}
              onAddTopUp={() => openAddTopUp(null)}
              onAddMember={() => {
                setEditingMember(null);
                setMemberModalOpen(true);
              }}
              isOwner={isOwner}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              trip={tripDetail.trip}
              members={tripDetail.members}
              transactions={tripDetail.transactions}
              userRole={tripDetail.userRole}
              currentUserUid={user.uid}
              onAddExpense={openAddExpense}
              onAddTopUp={() => openAddTopUp(null)}
              onEdit={openEditTx}
              onDelete={requestDeleteTransaction}
            />
          )}

          {activeTab === 'members' && (
            <MembersView
              trip={tripDetail.trip}
              metrics={metrics}
              invites={tripDetail.invites}
              userRole={tripDetail.userRole}
              currentUserEmail={user.email}
              onAddMember={() => {
                setEditingMember(null);
                setMemberModalOpen(true);
              }}
              onEditMember={(m) => {
                setEditingMember(m);
                setMemberModalOpen(true);
              }}
              onDeleteMember={requestDeleteMember}
              onTopUpMember={(m) => openAddTopUp(m.id)}
              onInviteMember={(m, inv) => openInviteModal(m ?? null, inv ?? null)}
              onRevokeInvite={requestRevokeInvite}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView trip={tripDetail.trip} metrics={metrics} />
          )}

          {activeTab === 'report' && (
            <ReportView
              trip={tripDetail.trip}
              members={tripDetail.members}
              transactions={tripDetail.transactions}
              metrics={metrics}
            />
          )}
        </main>
      )}

      {/* Mobile bottom tab bar inside a trip (compact 56px height) */}
      {inTrip && (
        <nav
          className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white md:hidden"
          aria-label="Trip sections"
        >
          <div className="grid h-14 grid-cols-5">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                    active ? 'text-teal-700' : 'text-slate-500'
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={active ? 2.2 : 1.75} />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Modals */}
      <TripModal
        open={tripModalOpen}
        initialTrip={editingTrip && tripDetail ? tripDetail.trip : null}
        onCreate={handleCreateTrip}
        onUpdate={handleUpdateTrip}
        onClose={() => setTripModalOpen(false)}
      />

      {tripDetail && (
        <>
          <MemberModal
            open={memberModalOpen}
            currency={tripDetail.trip.currency}
            initialMember={editingMember}
            defaultColorIndex={tripDetail.members.length}
            onSave={handleSaveMember}
            onClose={() => setMemberModalOpen(false)}
          />

          <InviteModal
            open={inviteModalOpen}
            trip={tripDetail.trip}
            members={tripDetail.members}
            initialMember={inviteTargetMember}
            existingInvite={inviteExisting}
            onSendInvite={handleSendInvite}
            onClose={() => setInviteModalOpen(false)}
          />

          <TransactionModal
            open={txModalOpen}
            currency={tripDetail.trip.currency}
            members={tripDetail.members}
            transactions={tripDetail.transactions}
            defaultDate={defaultTxDate}
            initialType={txModalType}
            defaultMemberId={txDefaultMemberId}
            initialTransaction={editingTx}
            onSave={handleSaveTransaction}
            onClose={() => setTxModalOpen(false)}
          />
        </>
      )}

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        confirmLabel={confirmState?.confirmLabel ?? 'Confirm'}
        destructive
        busy={confirmBusy}
        onConfirm={() => void executeConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
