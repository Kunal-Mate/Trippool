import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Trip, TripBudgetMetrics } from '../shared/types.ts';
import { formatMoney, getCategoryColor } from '../shared/budget.ts';

interface AnalyticsViewProps {
  trip: Trip;
  metrics: TripBudgetMetrics;
}

export function AnalyticsView({ trip, metrics }: AnalyticsViewProps) {
  const [barMode, setBarMode] = useState<'stacked' | 'grouped'>('stacked');
  const currency = trip.currency;
  const hasExpenses = metrics.expenseCount > 0;

  if (!hasExpenses) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          Analytics will appear once you add expenses
        </h2>
        <p className="mt-1.5 text-sm text-slate-500">
          Log Cash and UPI expenses across your trip days to unlock daily spending charts, pool
          burn-down trends, and category breakdowns.
        </p>
      </div>
    );
  }

  const highestDay = metrics.dailyBreakdown.reduce(
    (max, d) => (d.totalSpent > max.totalSpent ? d : max),
    metrics.dailyBreakdown[0],
  );
  const topCategory = metrics.categoryBreakdown[0];

  return (
    <div className="space-y-6">
      {/* Quick Insights row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Average Daily Spend</p>
          <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {formatMoney(metrics.avgDailySpend, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {metrics.activeDays} active {metrics.activeDays === 1 ? 'day' : 'days'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Highest Spending Day</p>
          <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {formatMoney(highestDay?.totalSpent || 0, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {highestDay ? `${highestDay.dayLabel} · ${highestDay.shortDate}` : '—'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Top Category</p>
          <p className="mt-1.5 text-xl font-semibold text-slate-900">
            {topCategory ? topCategory.label : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {topCategory
              ? `${formatMoney(topCategory.totalSpent, currency)} · ${topCategory.percent}% of total`
              : '—'}
          </p>
        </div>
      </div>

      {/* Day-wise Cash vs UPI Spending Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Day-Wise Expenses (Cash vs UPI)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Compare how much physical Cash and digital UPI your group spent each day
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setBarMode('stacked')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                barMode === 'stacked'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Stacked
            </button>
            <button
              type="button"
              onClick={() => setBarMode('grouped')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                barMode === 'grouped'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Side-by-Side
            </button>
          </div>
        </div>

        <div className="mt-5 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={metrics.dailyBreakdown}
              margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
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
                width={60}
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
              <Bar
                dataKey="cashSpent"
                name="cashSpent"
                stackId={barMode === 'stacked' ? 'spend' : undefined}
                fill="#D97706"
                radius={barMode === 'grouped' ? [4, 4, 0, 0] : [0, 0, 0, 0]}
              />
              <Bar
                dataKey="upiSpent"
                name="upiSpent"
                stackId={barMode === 'stacked' ? 'spend' : undefined}
                fill="#0F766E"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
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

      {/* Pool Burn-Down & Remaining Balance Trend */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">
          Remaining Pool Balance by Day
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Track how your total, Cash, and UPI balances evolve across each day of the trip
        </p>

        <div className="mt-5 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={metrics.dailyBreakdown}
              margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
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
                width={60}
                tickFormatter={(v) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v))}
              />
              <Tooltip
                formatter={(value: unknown, name: unknown) => [
                  formatMoney(Number(value) || 0, currency),
                  name === 'remainingAfterDay'
                    ? 'Total Remaining'
                    : name === 'cashRemainingAfterDay'
                    ? 'Cash Remaining'
                    : 'UPI Remaining',
                ]}
                contentStyle={{
                  borderRadius: '8px',
                  border: '1px solid #E2E8F0',
                  fontSize: '12px',
                }}
              />
              <Area
                type="monotone"
                dataKey="remainingAfterDay"
                stroke="#0F172A"
                strokeWidth={2}
                fill="#0F172A"
                fillOpacity={0.07}
              />
              <Area
                type="monotone"
                dataKey="upiRemainingAfterDay"
                stroke="#0F766E"
                strokeWidth={1.75}
                fill="none"
              />
              <Area
                type="monotone"
                dataKey="cashRemainingAfterDay"
                stroke="#D97706"
                strokeWidth={1.75}
                fill="none"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-slate-900" />
            Total remaining
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-teal-700" />
            UPI remaining
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-amber-600" />
            Cash remaining
          </span>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <h2 className="text-base font-semibold text-slate-900">Spending by Category</h2>
          <p className="mt-0.5 text-xs text-slate-500">Total expense share per category</p>

          <div className="mt-5 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={metrics.categoryBreakdown}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={100}
                  tick={{ fontSize: 12, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => [formatMoney(Number(value) || 0, currency), 'Spent']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="totalSpent" radius={[0, 4, 4, 0]}>
                  {metrics.categoryBreakdown.map((entry) => (
                    <Cell key={entry.category} fill={getCategoryColor(entry.category)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <h2 className="text-base font-semibold text-slate-900">Category Split Table</h2>
          <p className="mt-0.5 text-xs text-slate-500">Cash and UPI breakdown per category</p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[380px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="pb-2.5 pr-2">Category</th>
                  <th className="px-2 pb-2.5 text-right">Cash</th>
                  <th className="px-2 pb-2.5 text-right">UPI</th>
                  <th className="px-2 pb-2.5 text-right">Total</th>
                  <th className="pb-2.5 pl-2 text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metrics.categoryBreakdown.map((c) => (
                  <tr key={c.category}>
                    <td className="py-3 pr-2 font-medium text-slate-900">
                      {c.label}
                      <span className="ml-1.5 text-xs font-normal text-slate-400">
                        ({c.count})
                      </span>
                    </td>
                    <td className="px-2 py-3 text-right font-mono text-xs tabular-nums text-amber-700">
                      {formatMoney(c.cashSpent, currency)}
                    </td>
                    <td className="px-2 py-3 text-right font-mono text-xs tabular-nums text-teal-700">
                      {formatMoney(c.upiSpent, currency)}
                    </td>
                    <td className="px-2 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatMoney(c.totalSpent, currency)}
                    </td>
                    <td className="py-3 pl-2 text-right font-mono text-xs tabular-nums text-slate-500">
                      {c.percent}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
