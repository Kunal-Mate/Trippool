import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  type ExpenseCategory,
  type Member,
  type PaymentMode,
  type Transaction,
  type TransactionType,
  type Trip,
  type TripRole,
} from '../shared/types.ts';
import {
  formatDateLabel,
  formatMoney,
  getAvailableCategories,
  getCategoryLabel,
} from '../shared/budget.ts';

interface TransactionsViewProps {
  trip: Trip;
  members: Member[];
  transactions: Transaction[];
  userRole: TripRole;
  currentUserUid?: string | null;
  onAddExpense: () => void;
  onAddTopUp: () => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void;
}

export function TransactionsView({
  trip,
  members,
  transactions,
  userRole,
  currentUserUid,
  onAddExpense,
  onAddTopUp,
  onEdit,
  onDelete,
}: TransactionsViewProps) {
  const isOwner = userRole === 'owner';
  const canModifyTx = (tx: Transaction) =>
    isOwner || Boolean(currentUserUid && tx.createdByUid === currentUserUid);
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | PaymentMode>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [catFilter, setCatFilter] = useState<'all' | ExpenseCategory>('all');

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const availableCategories = useMemo(
    () => getAvailableCategories(transactions),
    [transactions],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (modeFilter !== 'all' && tx.paymentMode !== modeFilter) return false;
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (catFilter !== 'all' && tx.category.toLowerCase() !== catFilter.toLowerCase()) return false;
      if (q) {
        const mName = tx.memberId ? memberById.get(tx.memberId)?.name ?? '' : '';
        const haystack = `${tx.title} ${tx.notes ?? ''} ${mName} ${getCategoryLabel(tx.category)}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, search, modeFilter, typeFilter, catFilter, memberById]);

  const filteredTotals = useMemo(() => {
    let cashSpent = 0;
    let upiSpent = 0;
    for (const tx of filtered) {
      if (tx.type === 'expense') {
        if (tx.paymentMode === 'cash') cashSpent += tx.amount;
        else upiSpent += tx.amount;
      }
    }
    return { cashSpent, upiSpent, totalSpent: cashSpent + upiSpent };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search expenses, notes, or member..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none transition-colors focus:border-teal-700 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Mode segmented filter */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['all', 'cash', 'upi'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModeFilter(m)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    modeFilter === m
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m === 'all' ? 'All Modes' : m === 'cash' ? 'Cash' : 'UPI'}
                </button>
              ))}
            </div>

            {/* Type segmented filter */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['all', 'expense', 'contribution'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    typeFilter === t
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t === 'all' ? 'All' : t === 'expense' ? 'Expenses' : 'Top-ups'}
                </button>
              ))}
            </div>

            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as 'all' | ExpenseCategory)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-teal-700"
              aria-label="Filter by category"
            >
              <option value="all">All Categories</option>
              {availableCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
              <option value="topup">Pool Top-up</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
            <span>{filtered.length} entries shown</span>
            <span aria-hidden="true">·</span>
            <span>
              Cash spent:{' '}
              <strong className="font-mono font-medium text-amber-700">
                {formatMoney(filteredTotals.cashSpent, trip.currency)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              UPI spent:{' '}
              <strong className="font-mono font-medium text-teal-700">
                {formatMoney(filteredTotals.upiSpent, trip.currency)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Total:{' '}
              <strong className="font-mono font-semibold text-slate-900">
                {formatMoney(filteredTotals.totalSpent, trip.currency)}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onAddTopUp}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              + Pool Top-up
            </button>
            <button
              type="button"
              onClick={onAddExpense}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Expense
            </button>
          </div>
        </div>
      </div>

      {/* Ledger Table / Mobile Cards */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-slate-900">
              {transactions.length === 0 ? 'No transactions recorded yet' : 'No matching entries'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {transactions.length === 0
                ? 'Log your first Cash or UPI expense to start updating balances automatically.'
                : 'Try clearing your search or payment mode filter.'}
            </p>
            {transactions.length === 0 && (
              <button
                type="button"
                onClick={onAddExpense}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" />
                Log First Expense
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 pl-5 pr-3">Date</th>
                    <th className="px-3 py-3">Description</th>
                    <th className="px-3 py-3">Category</th>
                    <th className="px-3 py-3">Mode</th>
                    <th className="px-3 py-3">Member</th>
                    <th className="px-3 py-3 text-right">Amount</th>
                    <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((tx) => {
                    const isTopUp = tx.type === 'contribution';
                    const member = tx.memberId ? memberById.get(tx.memberId) : null;
                    return (
                      <tr key={tx.id} className="transition-colors hover:bg-slate-50/70">
                        <td className="whitespace-nowrap py-3 pl-5 pr-3 font-mono text-xs text-slate-600 tabular-nums">
                          {formatDateLabel(tx.txDate)}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-medium text-slate-900">{tx.title}</p>
                          {tx.notes && (
                            <p className="mt-0.5 text-xs text-slate-500 truncate max-w-xs">
                              {tx.notes}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600">
                          {isTopUp ? 'Pool Top-up' : getCategoryLabel(tx.category)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs font-medium">
                          <span
                            className={
                              tx.paymentMode === 'cash' ? 'text-amber-700' : 'text-teal-700'
                            }
                          >
                            {tx.paymentMode === 'cash' ? 'Cash' : 'UPI'}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600">
                          {member ? member.name : 'Shared Pool'}
                        </td>
                        <td
                          className={`whitespace-nowrap px-3 py-3 text-right font-mono font-semibold tabular-nums ${
                            isTopUp ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {isTopUp ? '+' : '-'}
                          {formatMoney(tx.amount, trip.currency)}
                        </td>
                        <td className="whitespace-nowrap py-3 pl-3 pr-5 text-right">
                          {canModifyTx(tx) ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEdit(tx)}
                                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                                aria-label={`Edit ${tx.title}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDelete(tx)}
                                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                                aria-label={`Delete ${tx.title}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">View only</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile list */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {filtered.map((tx) => {
                const isTopUp = tx.type === 'contribution';
                const member = tx.memberId ? memberById.get(tx.memberId) : null;
                return (
                  <li key={tx.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900">{tx.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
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
                              <span>{member.name}</span>
                            </>
                          )}
                        </div>
                        {tx.notes && <p className="mt-1 text-xs text-slate-500">{tx.notes}</p>}
                      </div>
                      <span
                        className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                          isTopUp ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {isTopUp ? '+' : '-'}
                        {formatMoney(tx.amount, trip.currency)}
                      </span>
                    </div>
                    {canModifyTx(tx) && (
                      <div className="mt-3 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(tx)}
                          className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
