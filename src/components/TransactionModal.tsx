import { useEffect, useMemo, useState } from 'react';
import { Banknote, Smartphone, X } from 'lucide-react';
import {
  CURRENCY_META,
  type CurrencyCode,
  type ExpenseCategory,
  type Member,
  type PaymentMode,
  type Transaction,
  type TransactionType,
} from '../shared/types.ts';
import { getAvailableCategories, normalizeCategoryInput } from '../shared/budget.ts';
import type { TransactionPayload } from '../lib/api.ts';

const NEW_CATEGORY_SENTINEL = '__new_category__';

interface TransactionModalProps {
  open: boolean;
  currency: CurrencyCode;
  members: Member[];
  transactions?: Transaction[];
  defaultDate: string;
  initialType?: TransactionType;
  defaultMemberId?: number | null;
  initialTransaction?: Transaction | null;
  onSave: (payload: TransactionPayload) => Promise<void>;
  onClose: () => void;
}

export function TransactionModal({
  open,
  currency,
  members,
  transactions = [],
  defaultDate,
  initialType = 'expense',
  defaultMemberId = null,
  initialTransaction,
  onSave,
  onClose,
}: TransactionModalProps) {
  const symbol = CURRENCY_META[currency].symbol;
  const [type, setType] = useState<TransactionType>(initialType);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('upi');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [customCategory, setCustomCategory] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);
  const [memberId, setMemberId] = useState<string>('');
  const [txDate, setTxDate] = useState(defaultDate);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const availableCategories = useMemo(
    () => getAvailableCategories(transactions),
    [transactions],
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setAddingCategory(false);
    setCustomCategory('');
    if (initialTransaction) {
      setType(initialTransaction.type);
      setPaymentMode(initialTransaction.paymentMode);
      setTitle(initialTransaction.title);
      setAmount(String(initialTransaction.amount));
      setCategory(
        initialTransaction.category === 'topup'
          ? 'food'
          : normalizeCategoryInput(initialTransaction.category),
      );
      setMemberId(initialTransaction.memberId ? String(initialTransaction.memberId) : '');
      setTxDate(initialTransaction.txDate);
      setNotes(initialTransaction.notes ?? '');
    } else {
      setType(initialType);
      setPaymentMode('upi');
      setTitle(initialType === 'contribution' ? 'Pool Top-up' : '');
      setAmount('');
      setCategory('food');
      setMemberId(defaultMemberId ? String(defaultMemberId) : '');
      setTxDate(defaultDate);
      setNotes('');
    }
  }, [open, initialTransaction, initialType, defaultDate, defaultMemberId]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!title.trim()) {
      setError('Please enter a short description.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter an amount greater than zero.');
      return;
    }
    if (type === 'contribution' && members.length > 0 && !memberId) {
      setError('Please select which member added this top-up.');
      return;
    }

    let resolvedCategory: ExpenseCategory = category;
    if (type === 'expense' && addingCategory) {
      const trimmedCustom = customCategory.trim();
      if (!trimmedCustom) {
        setError('Please enter a name for the new category.');
        return;
      }
      if (trimmedCustom.length > 40) {
        setError('Category name must be 40 characters or fewer.');
        return;
      }
      resolvedCategory = normalizeCategoryInput(trimmedCustom);
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        type,
        title: title.trim(),
        category: type === 'contribution' ? 'topup' : resolvedCategory,
        amount: numericAmount,
        paymentMode,
        memberId: memberId ? Number(memberId) : null,
        txDate,
        notes: notes.trim() || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save transaction.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="tx-modal-title" className="text-lg font-semibold text-slate-900">
              {initialTransaction
                ? 'Edit Entry'
                : type === 'contribution'
                ? 'Add Pool Top-up'
                : 'Log Expense'}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {type === 'contribution'
                ? 'Add extra Cash or UPI money into the shared trip pool.'
                : 'Deducted automatically from the pool and tracked equally per person.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Type switch */}
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setType('expense');
                if (title === 'Pool Top-up') setTitle('');
              }}
              className={`rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                type === 'expense'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => {
                setType('contribution');
                if (!title) setTitle('Pool Top-up');
              }}
              className={`rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                type === 'contribution'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pool Top-up
            </button>
          </div>

          {/* Payment mode toggle */}
          <div>
            <span className="block text-sm font-medium text-slate-700">Payment mode</span>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPaymentMode('upi')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium transition-colors ${
                  paymentMode === 'upi'
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Smartphone className="h-4 w-4" />
                UPI
              </button>
              <button
                type="button"
                onClick={() => setPaymentMode('cash')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium transition-colors ${
                  paymentMode === 'cash'
                    ? 'border-amber-600 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Banknote className="h-4 w-4" />
                Cash
              </button>
            </div>
          </div>

          {/* Amount + Date */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tx-amount" className="block text-sm font-medium text-slate-700">
                Amount ({symbol})
              </label>
              <input
                id="tx-amount"
                type="number"
                required
                min="0.01"
                step="0.01"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base font-medium tabular-nums text-slate-900 outline-none transition-colors focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              />
            </div>
            <div>
              <label htmlFor="tx-date" className="block text-sm font-medium text-slate-700">
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              />
            </div>
          </div>

          <div>
            <label htmlFor="tx-title" className="block text-sm font-medium text-slate-700">
              Description
            </label>
            <input
              id="tx-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={type === 'contribution' ? 'e.g. Mid-trip cash top-up' : 'e.g. Dinner at Fisherman Cove'}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {type === 'expense' && (
              <div>
                <label htmlFor="tx-category" className="block text-sm font-medium text-slate-700">
                  Category
                </label>
                <select
                  id="tx-category"
                  value={addingCategory ? NEW_CATEGORY_SENTINEL : category}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === NEW_CATEGORY_SENTINEL) {
                      setAddingCategory(true);
                    } else {
                      setAddingCategory(false);
                      setCustomCategory('');
                      setCategory(val);
                    }
                  }}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
                >
                  {availableCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                  <option value={NEW_CATEGORY_SENTINEL}>+ Add new category...</option>
                </select>
                {addingCategory && (
                  <input
                    id="tx-custom-category"
                    type="text"
                    required
                    maxLength={40}
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="e.g. Fuel, Medical, Tolls"
                    aria-label="New category name"
                    className="mt-2 w-full rounded-lg border border-teal-600 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
                  />
                )}
              </div>
            )}

            <div className={type === 'contribution' ? 'sm:col-span-2' : ''}>
              <label htmlFor="tx-member" className="block text-sm font-medium text-slate-700">
                {type === 'contribution' ? 'Contributed by' : 'Handled by (note only)'}
              </label>
              <select
                id="tx-member"
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              >
                <option value="">
                  {type === 'contribution' ? 'Select member...' : 'Shared Pool'}
                </option>
                {members.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="tx-notes" className="block text-sm font-medium text-slate-700">
              Notes <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="tx-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Receipt details, location, or remarks..."
              className="mt-1.5 w-full resize-none rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {saving
                ? 'Saving...'
                : initialTransaction
                ? 'Save Changes'
                : type === 'contribution'
                ? 'Add Top-up'
                : 'Add Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
