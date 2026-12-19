import { ArrowRight, Check, Compass, Mail, Plus, Sparkles, X } from 'lucide-react';
import type { TripInvite, TripSummaryCard } from '../shared/types.ts';
import { formatDateLabel, formatMoney } from '../shared/budget.ts';
import { CoverImage } from './CoverImage.tsx';

interface TripsDashboardProps {
  trips: TripSummaryCard[];
  pendingInvites: TripInvite[];
  inviteBusyId: string | null;
  inviteWarning?: string | null;
  loading: boolean;
  onSelectTrip: (tripId: number) => void;
  onCreateTrip: () => void;
  onLoadSampleTrip: () => void;
  onAcceptInvite: (invite: TripInvite) => void;
  onDeclineInvite: (invite: TripInvite) => void;
  loadingSample: boolean;
}

function TripCard({
  trip,
  onSelectTrip,
}: {
  trip: TripSummaryCard;
  onSelectTrip: (tripId: number) => void;
}) {
  const pctUsed =
    trip.totalCollected > 0
      ? Math.min(100, Math.round((trip.totalSpent / trip.totalCollected) * 100))
      : 0;
  const isOver = trip.totalRemaining < -0.004;
  const isShared = trip.role === 'member';

  return (
    <button
      type="button"
      onClick={() => onSelectTrip(trip.id)}
      className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
    >
      <div className="relative aspect-video w-full overflow-hidden bg-slate-100">
        <CoverImage
          src={trip.coverImage}
          alt={trip.destination}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-4 text-white">
          <h2 className="truncate text-lg font-semibold leading-tight">{trip.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-white/85">
            <span className="truncate">{trip.destination}</span>
            <span aria-hidden="true">·</span>
            <span>
              {formatDateLabel(trip.startDate)} – {formatDateLabel(trip.endDate)}
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
          <span>
            {trip.memberCount} {trip.memberCount === 1 ? 'member' : 'members'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {trip.transactionCount} {trip.transactionCount === 1 ? 'entry' : 'entries'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{trip.status === 'completed' ? 'Completed' : 'Active'}</span>
          {isShared && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-teal-700">
                Shared by {trip.ownerName || trip.ownerEmail || 'organizer'}
              </span>
            </>
          )}
        </div>

        <div className="mt-4 flex items-baseline justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            {isOver ? 'Pool Shortfall' : 'Remaining Pool'}
          </span>
          <span
            className={`font-mono text-xl font-semibold tabular-nums ${
              isOver ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {formatMoney(trip.totalRemaining, trip.currency)}
          </span>
        </div>

        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all ${
              isOver ? 'bg-red-500' : 'bg-teal-700'
            }`}
            style={{ width: `${pctUsed}%` }}
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
          <div>
            <span className="text-slate-500">Cash left</span>
            <p
              className={`mt-0.5 font-mono text-sm font-medium tabular-nums ${
                trip.cashRemaining < -0.004 ? 'text-red-600' : 'text-amber-700'
              }`}
            >
              {formatMoney(trip.cashRemaining, trip.currency)}
            </p>
          </div>
          <div>
            <span className="text-slate-500">UPI left</span>
            <p
              className={`mt-0.5 font-mono text-sm font-medium tabular-nums ${
                trip.upiRemaining < -0.004 ? 'text-red-600' : 'text-teal-700'
              }`}
            >
              {formatMoney(trip.upiRemaining, trip.currency)}
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs font-medium text-teal-700">
          <span>Open trip ledger</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </div>
      </div>
    </button>
  );
}

export function TripsDashboard({
  trips,
  pendingInvites,
  inviteBusyId,
  inviteWarning,
  loading,
  onSelectTrip,
  onCreateTrip,
  onLoadSampleTrip,
  onAcceptInvite,
  onDeclineInvite,
  loadingSample,
}: TripsDashboardProps) {
  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="aspect-video w-full animate-pulse bg-slate-200" />
              <div className="space-y-3 p-5">
                <div className="h-5 w-2/3 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
                <div className="h-12 w-full animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const ownedTrips = trips.filter((t) => t.role !== 'member');
  const sharedTrips = trips.filter((t) => t.role === 'member');

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Your Trips
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Select a trip to log expenses, check Cash and UPI pool balances, or view reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {trips.length === 0 && (
            <button
              type="button"
              onClick={onLoadSampleTrip}
              disabled={loadingSample}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4 text-teal-700" />
              {loadingSample ? 'Creating sample...' : 'Load Sample Goa Trip'}
            </button>
          )}
          <button
            type="button"
            onClick={onCreateTrip}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            New Trip
          </button>
        </div>
      </div>

      {inviteWarning && (
        <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {inviteWarning}
        </div>
      )}

      {/* Pending Trip Invitations */}
      {pendingInvites.length > 0 && (
        <section className="mt-6 rounded-xl border border-teal-200 bg-teal-50/50 p-5">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-teal-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Trip Invitations ({pendingInvites.length})
            </h2>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {pendingInvites.map((invite) => {
              const busy = inviteBusyId === invite.id;
              return (
                <div
                  key={invite.id}
                  className="flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-slate-900">
                      {invite.tripName}
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {invite.destination} · {formatDateLabel(invite.startDate)} –{' '}
                      {formatDateLabel(invite.endDate)}
                    </p>
                    <p className="mt-1 truncate text-xs text-slate-600">
                      Invited by {invite.ownerName || invite.ownerEmail || 'Trip organizer'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onAcceptInvite(invite)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap disabled:opacity-60"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {busy ? 'Joining...' : 'Accept & Open'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onDeclineInvite(invite)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 whitespace-nowrap disabled:opacity-60"
                      aria-label={`Decline invitation to ${invite.tripName}`}
                    >
                      <X className="h-3.5 w-3.5" />
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {trips.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-700">
            <Compass className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">
            {pendingInvites.length > 0 ? 'Accept an invitation above or start your own trip' : 'No trips yet'}
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">
            Create your first trip pool with member contributions in Cash and UPI, or load a sample
            Goa weekend trip to explore charts and reports right away.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onCreateTrip}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Create Your First Trip
            </button>
            <button
              type="button"
              onClick={onLoadSampleTrip}
              disabled={loadingSample}
              className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {loadingSample ? 'Loading sample...' : 'Explore Sample Goa Trip'}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-8 space-y-10">
          {ownedTrips.length > 0 && (
            <section>
              {sharedTrips.length > 0 && (
                <h2 className="mb-4 text-sm font-semibold text-slate-700">Trips You Manage</h2>
              )}
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {ownedTrips.map((trip) => (
                  <TripCard key={trip.id} trip={trip} onSelectTrip={onSelectTrip} />
                ))}
              </div>
            </section>
          )}

          {sharedTrips.length > 0 && (
            <section>
              <h2 className="mb-4 text-sm font-semibold text-slate-700">Shared With You</h2>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {sharedTrips.map((trip) => (
                  <TripCard key={trip.id} trip={trip} onSelectTrip={onSelectTrip} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
