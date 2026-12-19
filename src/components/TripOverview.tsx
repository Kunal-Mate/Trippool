import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Plus,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  Member,
  Transaction,
  Trip,
  TripBudgetMetrics,
} from '../shared/types.ts';
import {
  formatDateLabel,
  formatMoney,
  getCategoryLabel,
} from '../shared/budget.ts';

interface TripOverviewProps {
  trip: Trip;
  members: Member[];
  transactions: Transaction[];
  metrics: TripBudgetMetrics;
  onAddExpense: () => void;
  onAddTopUp: () => void;
  onAddMember: () => void;
  isOwner?: boolean;
  onNavigateTab: (tab: 'overview' | 'transactions' | 'members' | 'analytics' | 'report') => void;
}

export function TripOverview({
  trip,
  members,
  transactions,
  metrics,
  onAddExpense,
  onAddTopUp,
  onAddMember,
  isOwner = true,
  onNavigateTab,
}: TripOverviewProps) {
  const memberById = new Map(members.map((m) => [m.id, m]));
  const recentTx = transactions.slice(0, 6);
  const currency = trip.currency;

  const cashShort = metrics.cashRemaining < -0.004;
  const upiShort = metrics.upiRemaining < -0.004;
  const totalShort = metrics.totalRemaining < -0.004;

  const cashShareOfPool =
    metrics.totalCollected > 0 ? Math.round((metrics.totalCashCollected / metrics.totalCollected) * 100) : 0;
  const upiShareOfPool = metrics.totalCollected > 0 ? 100 - cashShareOfPool : 0;

  return (
    <div className="space-y-6">
      {/* Real-Time KPI Summary Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Remaining */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
            <span>Total Pool Remaining</span>
            {totalShort && (
              <span className="inline-flex items-center gap-1 text-red-600">
                <AlertTriangle className="h-3.5 w-3.5" />
                Shortfall
              </span>
            )}
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              totalShort ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {formatMoney(metrics.totalRemaining, currency)}
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${totalShort ? 'bg-red-500' : 'bg-slate-900'}`}
              style={{ width: `${metrics.percentPoolUsed}%` }}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>Spent {formatMoney(metrics.totalSpent, currency)}</span>
            <span>of {formatMoney(metrics.totalCollected, currency)}</span>
          </div>
        </div>

        {/* Cash Remaining */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-amber-700">
            <span className="inline-flex items-center gap-1.5">
              <Banknote className="h-3.5 w-3.5" />
              Cash Remaining
            </span>
            {cashShort && (
              <span className="inline-flex items-center gap-1 text-red-600">
                <AlertTriangle className="h-3.5 w-3.5" />
                Shortfall
              </span>
            )}
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              cashShort ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {formatMoney(metrics.cashRemaining, currency)}
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-amber-100">
            <div
              className={`h-full rounded-full ${cashShort ? 'bg-red-500' : 'bg-amber-600'}`}
              style={{ width: `${metrics.percentCashUsed}%` }}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>Spent {formatMoney(metrics.totalCashSpent, currency)}</span>
            <span>of {formatMoney(metrics.totalCashCollected, currency)}</span>
          </div>
        </div>

        {/* UPI Remaining */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-teal-700">
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5" />
              UPI Remaining
            </span>
            {upiShort && (
              <span className="inline-flex items-center gap-1 text-red-600">
                <AlertTriangle className="h-3.5 w-3.5" />
                Shortfall
              </span>
            )}
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              upiShort ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {formatMoney(metrics.upiRemaining, currency)}
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-teal-100">
            <div
              className={`h-full rounded-full ${upiShort ? 'bg-red-500' : 'bg-teal-700'}`}
              style={{ width: `${metrics.percentUpiUsed}%` }}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>Spent {formatMoney(metrics.totalUpiSpent, currency)}</span>
            <span>of {formatMoney(metrics.totalUpiCollected, currency)}</span>
          </div>
        </div>

        {/* Per-Person Automatic Share */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            Per Person Share ({metrics.memberCount})
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatMoney(metrics.perPersonSpent, currency)}
          </p>
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>Cash {formatMoney(metrics.perPersonCashSpent, currency)}</span>
            <span aria-hidden="true">·</span>
            <span>UPI {formatMoney(metrics.perPersonUpiSpent, currency)}</span>
          </div>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            Avg left:{' '}
            <span
              className={`font-mono font-medium ${
                metrics.perPersonRemaining < -0.004 ? 'text-red-600' : 'text-teal-700'
              }`}
            >
              {formatMoney(metrics.perPersonRemaining, currency)}
            </span>
          </p>
        </div>
      </div>

      {/* Onboarding hint if members or expenses empty */}
      {members.length === 0 && isOwner && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Start by adding travelers and their upfront pool money
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Once members are added with their Cash and UPI contributions, every expense updates
              per-person remaining balances automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddMember}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-4 w-4" />
            Add First Member
          </button>
        </div>
      )}

      {/* Middle 2-col split: Day-wise chart + Pool Mix */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Day-Wise Spending (Cash vs UPI)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {metrics.activeDays} active spending {metrics.activeDays === 1 ? 'day' : 'days'}
                {metrics.avgDailySpend > 0
                  ? ` · Avg ${formatMoney(metrics.avgDailySpend, currency)}/day`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('analytics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 transition-colors hover:text-teal-800 whitespace-nowrap shrink-0"
            >
              Full analytics
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {metrics.dailyBreakdown.filter((d) => d.totalSpent > 0).length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <p className="text-sm font-medium text-slate-700">No expenses logged yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Log your first Cash or UPI expense to see daily spending bars here.
              </p>
              <button
                type="button"
                onClick={onAddExpense}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Log First Expense
              </button>
            </div>
          ) : (
            <div className="mt-5 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={metrics.dailyBreakdown}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="shortDate"
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    width={56}
                    tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v))}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatMoney(Number(value) || 0, currency),
                      name === 'cashSpent' ? 'Cash' : 'UPI',
                    ]}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                    }}
                  />
                  <Bar dataKey="cashSpent" name="cashSpent" stackId="a" fill="#D97706" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="upiSpent" name="upiSpent" stackId="a" fill="#0F766E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="mt-3 flex items-center gap-5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-600" />
              Cash spent
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-teal-700" />
              UPI spent
            </span>
          </div>
        </div>

        {/* Pool Mix & Quick Actions */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Pool Breakdown</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Funding mix across Cash and UPI modes
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>Pool Collected ({formatMoney(metrics.totalCollected, currency)})</span>
                  <span className="font-mono tabular-nums">
                    {cashShareOfPool}% / {upiShareOfPool}%
                  </span>
                </div>
                <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-amber-600"
                    style={{ width: `${cashShareOfPool}%` }}
                  />
                  <div
                    className="h-full bg-teal-700"
                    style={{ width: `${upiShareOfPool}%` }}
                  />
                </div>
              </div>

              <dl className="divide-y divide-slate-100 text-sm">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600">Initial Cash</dt>
                  <dd className="font-mono font-medium tabular-nums text-slate-900">
                    {formatMoney(metrics.initialCashCollected, currency)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600">Initial UPI</dt>
                  <dd className="font-mono font-medium tabular-nums text-slate-900">
                    {formatMoney(metrics.initialUpiCollected, currency)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600">Mid-trip Top-ups</dt>
                  <dd className="font-mono font-medium tabular-nums text-emerald-700">
                    +{formatMoney(metrics.topUpCashCollected + metrics.topUpUpiCollected, currency)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600">Total Expenses</dt>
                  <dd className="font-mono font-medium tabular-nums text-slate-900">
                    {formatMoney(metrics.totalSpent, currency)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onAddExpense}
              className="rounded-lg bg-teal-700 px-3 py-2.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap"
            >
              + Log Expense
            </button>
            <button
              type="button"
              onClick={onAddTopUp}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              + Pool Top-up
            </button>
          </div>
        </div>
      </div>

      {/* Bottom 2-col split: Per-person automatic snapshot + Recent entries */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Per-Person Remaining Balance
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Auto-calculated from upfront Cash & UPI minus equal share of pool spend
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('members')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
            >
              Manage
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {metrics.memberBalances.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500">
              No members added yet. Add members to automatically track individual Cash and UPI
              balances.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[460px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="pb-2.5 pr-3">Member</th>
                    <th className="pb-2.5 px-3 text-right">Contributed</th>
                    <th className="pb-2.5 px-3 text-right">Cash Left</th>
                    <th className="pb-2.5 px-3 text-right">UPI Left</th>
                    <th className="pb-2.5 pl-3 text-right">Total Left</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {metrics.memberBalances.map((mb) => (
                    <tr key={mb.member.id} className="hover:bg-slate-50/60">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                            style={{ backgroundColor: mb.member.avatarColor }}
                          >
                            {mb.member.name.charAt(0).toUpperCase()}
                          </span>
                          <span className="font-medium text-slate-900 truncate max-w-[140px]">
                            {mb.member.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                        {formatMoney(mb.totalContributed, currency)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums ${
                          mb.cashRemaining < -0.004 ? 'text-red-600' : 'text-amber-700'
                        }`}
                      >
                        {formatMoney(mb.cashRemaining, currency)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums ${
                          mb.upiRemaining < -0.004 ? 'text-red-600' : 'text-teal-700'
                        }`}
                      >
                        {formatMoney(mb.upiRemaining, currency)}
                      </td>
                      <td
                        className={`py-3 pl-3 text-right font-mono font-semibold tabular-nums ${
                          mb.totalRemaining < -0.004 ? 'text-red-600' : 'text-slate-900'
                        }`}
                      >
                        {formatMoney(mb.totalRemaining, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Entries</h2>
              <p className="mt-0.5 text-xs text-slate-500">Latest expenses and pool top-ups</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('transactions')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentTx.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500">
              No transactions yet. Add your first Cash or UPI expense to start tracking.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {recentTx.map((tx) => {
                const isTopUp = tx.type === 'contribution';
                const member = tx.memberId ? memberById.get(tx.memberId) : null;
                return (
                  <li key={tx.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{tx.title}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                        <span>{formatDateLabel(tx.txDate)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{isTopUp ? 'Top-up' : getCategoryLabel(tx.category)}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            tx.paymentMode === 'cash'
                              ? 'font-medium text-amber-700'
                              : 'font-medium text-teal-700'
                          }
                        >
                          {tx.paymentMode === 'cash' ? 'Cash' : 'UPI'}
                        </span>
                        {member && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{member.name.split(' ')[0]}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <span
                      className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                        isTopUp ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {isTopUp ? '+' : '-'}
                      {formatMoney(tx.amount, currency)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
