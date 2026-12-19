import { Download, Printer } from 'lucide-react';
import type {
  Member,
  Transaction,
  Trip,
  TripBudgetMetrics,
} from '../shared/types.ts';
import {
  buildTripCsv,
  formatDateLabel,
  formatFullDate,
  formatMoney,
  getCategoryLabel,
} from '../shared/budget.ts';

interface ReportViewProps {
  trip: Trip;
  members: Member[];
  transactions: Transaction[];
  metrics: TripBudgetMetrics;
}

export function ReportView({ trip, members, transactions, metrics }: ReportViewProps) {
  const currency = trip.currency;
  const memberById = new Map(members.map((m) => [m.id, m]));

  function handleExportCsv() {
    const csv = buildTripCsv(trip, members, transactions);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = trip.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `${safeName || 'trip'}-budget-report.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handlePrint() {
    window.print();
  }

  return (
    <div className="space-y-6">
      {/* Actions bar (hidden when printing) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">End-of-Trip Summary Report</h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Complete Cash & UPI reconciliation, member balances, and full day-by-day expense log.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Printable Report Sheet */}
      <article className="print-full-width space-y-8 rounded-xl border border-slate-200 bg-white p-6 sm:p-10 print:border-0 print:p-0">
        {/* Header */}
        <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium text-teal-700">TripPool Budget Summary Report</p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {trip.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-slate-600">
              <span>{trip.destination}</span>
              <span aria-hidden="true">·</span>
              <span>
                {formatFullDate(trip.startDate)} – {formatFullDate(trip.endDate)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {metrics.memberCount} {metrics.memberCount === 1 ? 'member' : 'members'}
              </span>
            </div>
          </div>
          <div className="text-left sm:text-right text-xs text-slate-500">
            <p>Currency: {trip.currency}</p>
            <p className="mt-0.5">
              Generated {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </p>
          </div>
        </header>

        {/* Executive Metrics */}
        <section className="print-break-inside-avoid">
          <h2 className="text-base font-semibold text-slate-900">1. Pool Reconciliation</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[440px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="pb-2.5 pr-4">Line Item</th>
                  <th className="px-4 pb-2.5 text-right">Cash</th>
                  <th className="px-4 pb-2.5 text-right">UPI</th>
                  <th className="pb-2.5 pl-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                <tr>
                  <td className="py-2.5 pr-4 text-slate-600">Initial Upfront Contributions</td>
                  <td className="px-4 py-2.5 text-right font-mono">
                    {formatMoney(metrics.initialCashCollected, currency)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">
                    {formatMoney(metrics.initialUpiCollected, currency)}
                  </td>
                  <td className="py-2.5 pl-4 text-right font-mono">
                    {formatMoney(metrics.initialCashCollected + metrics.initialUpiCollected, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-slate-600">Mid-Trip Top-ups</td>
                  <td className="px-4 py-2.5 text-right font-mono">
                    {formatMoney(metrics.topUpCashCollected, currency)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">
                    {formatMoney(metrics.topUpUpiCollected, currency)}
                  </td>
                  <td className="py-2.5 pl-4 text-right font-mono">
                    {formatMoney(metrics.topUpCashCollected + metrics.topUpUpiCollected, currency)}
                  </td>
                </tr>
                <tr className="bg-slate-50/70 font-medium">
                  <td className="py-2.5 pr-4 text-slate-900">Total Pool Collected</td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-900">
                    {formatMoney(metrics.totalCashCollected, currency)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-900">
                    {formatMoney(metrics.totalUpiCollected, currency)}
                  </td>
                  <td className="py-2.5 pl-4 text-right font-mono text-slate-900">
                    {formatMoney(metrics.totalCollected, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-slate-600">Total Expenses Spent</td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-700">
                    -{formatMoney(metrics.totalCashSpent, currency)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-700">
                    -{formatMoney(metrics.totalUpiSpent, currency)}
                  </td>
                  <td className="py-2.5 pl-4 text-right font-mono text-slate-700">
                    -{formatMoney(metrics.totalSpent, currency)}
                  </td>
                </tr>
                <tr className="border-t-2 border-slate-900 font-semibold">
                  <td className="py-3 pr-4 text-slate-900">Closing Balance Remaining</td>
                  <td
                    className={`px-4 py-3 text-right font-mono ${
                      metrics.cashRemaining < -0.004 ? 'text-red-600' : 'text-amber-700'
                    }`}
                  >
                    {formatMoney(metrics.cashRemaining, currency)}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-mono ${
                      metrics.upiRemaining < -0.004 ? 'text-red-600' : 'text-teal-700'
                    }`}
                  >
                    {formatMoney(metrics.upiRemaining, currency)}
                  </td>
                  <td
                    className={`py-3 pl-4 text-right font-mono ${
                      metrics.totalRemaining < -0.004 ? 'text-red-600' : 'text-slate-900'
                    }`}
                  >
                    {formatMoney(metrics.totalRemaining, currency)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Per-Member Summary */}
        <section className="print-break-inside-avoid">
          <h2 className="text-base font-semibold text-slate-900">
            2. Per-Person Automatic Balance Sheet
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Equal share per member: {formatMoney(metrics.perPersonSpent, currency)} (Cash{' '}
            {formatMoney(metrics.perPersonCashSpent, currency)} · UPI{' '}
            {formatMoney(metrics.perPersonUpiSpent, currency)}). Positive remaining values represent
            unspent refund owed back to the traveler.
          </p>

          {metrics.memberBalances.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No members recorded.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="pb-2.5 pr-3">Member</th>
                    <th className="px-2 pb-2.5 text-right">Cash In</th>
                    <th className="px-2 pb-2.5 text-right">UPI In</th>
                    <th className="px-2 pb-2.5 text-right">Equal Share</th>
                    <th className="px-2 pb-2.5 text-right">Cash Left</th>
                    <th className="px-2 pb-2.5 text-right">UPI Left</th>
                    <th className="pb-2.5 pl-2 text-right">Net Remaining</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {metrics.memberBalances.map((mb) => (
                    <tr key={mb.member.id}>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">{mb.member.name}</td>
                      <td className="px-2 py-2.5 text-right font-mono text-xs text-slate-600">
                        {formatMoney(mb.totalCashContributed, currency)}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-xs text-slate-600">
                        {formatMoney(mb.totalUpiContributed, currency)}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-xs text-slate-600">
                        {formatMoney(mb.totalShareSpent, currency)}
                      </td>
                      <td
                        className={`px-2 py-2.5 text-right font-mono text-xs ${
                          mb.cashRemaining < -0.004 ? 'text-red-600' : 'text-amber-700'
                        }`}
                      >
                        {formatMoney(mb.cashRemaining, currency)}
                      </td>
                      <td
                        className={`px-2 py-2.5 text-right font-mono text-xs ${
                          mb.upiRemaining < -0.004 ? 'text-red-600' : 'text-teal-700'
                        }`}
                      >
                        {formatMoney(mb.upiRemaining, currency)}
                      </td>
                      <td
                        className={`py-2.5 pl-2 text-right font-mono font-semibold ${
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
        </section>

        {/* Day-wise Summary */}
        <section className="print-break-inside-avoid">
          <h2 className="text-base font-semibold text-slate-900">3. Day-by-Day Expense Summary</h2>
          {metrics.dailyBreakdown.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No daily activity logged.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="pb-2.5 pr-3">Day</th>
                    <th className="px-2 pb-2.5 text-right">Cash Spent</th>
                    <th className="px-2 pb-2.5 text-right">UPI Spent</th>
                    <th className="px-2 pb-2.5 text-right">Day Total</th>
                    <th className="pb-2.5 pl-2 text-right">Pool After Day</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {metrics.dailyBreakdown.map((d) => (
                    <tr key={d.date}>
                      <td className="py-2.5 pr-3 text-slate-900">
                        <span className="font-medium">{d.dayLabel}</span>{' '}
                        <span className="text-xs text-slate-500">({d.shortDate})</span>
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-xs text-amber-700">
                        {formatMoney(d.cashSpent, currency)}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-xs text-teal-700">
                        {formatMoney(d.upiSpent, currency)}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono font-medium text-slate-900">
                        {formatMoney(d.totalSpent, currency)}
                      </td>
                      <td
                        className={`py-2.5 pl-2 text-right font-mono text-xs ${
                          d.remainingAfterDay < -0.004 ? 'text-red-600' : 'text-slate-600'
                        }`}
                      >
                        {formatMoney(d.remainingAfterDay, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Transaction Appendix */}
        <section>
          <h2 className="text-base font-semibold text-slate-900">
            4. Transaction Appendix ({transactions.length})
          </h2>
          {transactions.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No transactions recorded.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 font-medium text-slate-500">
                    <th className="pb-2 pr-3">Date</th>
                    <th className="px-2 pb-2">Description</th>
                    <th className="px-2 pb-2">Category</th>
                    <th className="px-2 pb-2">Mode</th>
                    <th className="px-2 pb-2">Member</th>
                    <th className="pb-2 pl-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {transactions.map((tx) => {
                    const isTopUp = tx.type === 'contribution';
                    const m = tx.memberId ? memberById.get(tx.memberId) : null;
                    return (
                      <tr key={tx.id}>
                        <td className="whitespace-nowrap py-2 pr-3 font-mono text-slate-600">
                          {formatDateLabel(tx.txDate)}
                        </td>
                        <td className="px-2 py-2 text-slate-900">{tx.title}</td>
                        <td className="px-2 py-2 text-slate-600">
                          {isTopUp ? 'Top-up' : getCategoryLabel(tx.category)}
                        </td>
                        <td className="px-2 py-2 font-medium text-slate-700">
                          {tx.paymentMode.toUpperCase()}
                        </td>
                        <td className="px-2 py-2 text-slate-600">{m ? m.name : 'Shared Pool'}</td>
                        <td
                          className={`py-2 pl-2 text-right font-mono font-medium ${
                            isTopUp ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {isTopUp ? '+' : '-'}
                          {formatMoney(tx.amount, currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {trip.notes && (
          <footer className="border-t border-slate-200 pt-5 text-xs text-slate-500">
            <span className="font-medium text-slate-700">Trip Notes:</span> {trip.notes}
          </footer>
        )}
      </article>
    </div>
  );
}
