import { Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import type { Member, Trip, TripBudgetMetrics } from '../shared/types.ts';
import { formatMoney } from '../shared/budget.ts';

interface MembersViewProps {
  trip: Trip;
  metrics: TripBudgetMetrics;
  onAddMember: () => void;
  onEditMember: (member: Member) => void;
  onDeleteMember: (member: Member) => void;
  onTopUpMember: (member: Member) => void;
}

export function MembersView({
  trip,
  metrics,
  onAddMember,
  onEditMember,
  onDeleteMember,
  onTopUpMember,
}: MembersViewProps) {
  const currency = trip.currency;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Members & Upfront Contributions
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Pool expenses ({formatMoney(metrics.totalSpent, currency)}) are automatically divided
            equally across {metrics.memberCount}{' '}
            {metrics.memberCount === 1 ? 'member' : 'members'} —{' '}
            <span className="font-mono font-medium text-slate-900 tabular-nums">
              {formatMoney(metrics.perPersonSpent, currency)}
            </span>{' '}
            per person (Cash {formatMoney(metrics.perPersonCashSpent, currency)} · UPI{' '}
            {formatMoney(metrics.perPersonUpiSpent, currency)}). No split bill needed.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddMember}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
        >
          <UserPlus className="h-4 w-4" />
          Add Member
        </button>
      </div>

      {metrics.memberBalances.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <p className="text-base font-semibold text-slate-900">No members in this trip</p>
          <p className="mt-1.5 max-w-md text-sm text-slate-600">
            Add each traveler along with the Cash and UPI money they contributed at the beginning of
            the trip.
          </p>
          <button
            type="button"
            onClick={onAddMember}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" />
            Add First Member
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {metrics.memberBalances.map((mb) => {
            const isShort = mb.totalRemaining < -0.004;
            const cashShort = mb.cashRemaining < -0.004;
            const upiShort = mb.upiRemaining < -0.004;

            return (
              <div
                key={mb.member.id}
                className="flex flex-col rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
                      style={{ backgroundColor: mb.member.avatarColor }}
                    >
                      {mb.member.name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-slate-900">
                        {mb.member.name}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {mb.member.phone || 'Trip member'} · Contributed{' '}
                        <span className="font-mono font-medium tabular-nums text-slate-700">
                          {formatMoney(mb.totalContributed, currency)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditMember(mb.member)}
                      className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                      aria-label={`Edit ${mb.member.name}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMember(mb.member)}
                      className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      aria-label={`Remove ${mb.member.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="text-slate-500">
                      Share spent: {formatMoney(mb.totalShareSpent, currency)}
                    </span>
                    <span
                      className={`font-mono text-sm font-semibold tabular-nums ${
                        isShort ? 'text-red-600' : 'text-slate-900'
                      }`}
                    >
                      {isShort ? 'Shortfall ' : 'Left '}
                      {formatMoney(Math.abs(mb.totalRemaining), currency)}
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${isShort ? 'bg-red-500' : 'bg-teal-700'}`}
                      style={{ width: `${mb.percentUsed}%` }}
                    />
                  </div>
                </div>

                {/* Mode breakdown grid separated by clean hairline */}
                <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-xs">
                  <div>
                    <p className="font-medium text-amber-700">Cash</p>
                    <p className="mt-1 text-slate-500 tabular-nums">
                      Put in: {formatMoney(mb.totalCashContributed, currency)}
                      {mb.topUpCash > 0 ? ` (incl. +${formatMoney(mb.topUpCash, currency)})` : ''}
                    </p>
                    <p className="mt-0.5 text-slate-500 tabular-nums">
                      Share: {formatMoney(mb.cashShareSpent, currency)}
                    </p>
                    <p
                      className={`mt-1 font-mono text-sm font-semibold tabular-nums ${
                        cashShort ? 'text-red-600' : 'text-amber-700'
                      }`}
                    >
                      {formatMoney(mb.cashRemaining, currency)} {cashShort ? 'short' : 'left'}
                    </p>
                  </div>

                  <div>
                    <p className="font-medium text-teal-700">UPI</p>
                    <p className="mt-1 text-slate-500 tabular-nums">
                      Put in: {formatMoney(mb.totalUpiContributed, currency)}
                      {mb.topUpUpi > 0 ? ` (incl. +${formatMoney(mb.topUpUpi, currency)})` : ''}
                    </p>
                    <p className="mt-0.5 text-slate-500 tabular-nums">
                      Share: {formatMoney(mb.upiShareSpent, currency)}
                    </p>
                    <p
                      className={`mt-1 font-mono text-sm font-semibold tabular-nums ${
                        upiShort ? 'text-red-600' : 'text-teal-700'
                      }`}
                    >
                      {formatMoney(mb.upiRemaining, currency)} {upiShort ? 'short' : 'left'}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => onTopUpMember(mb.member)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    + Add Top-up for {mb.member.name.split(' ')[0]}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
