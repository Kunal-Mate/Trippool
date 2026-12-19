import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  CURRENCY_META,
  MEMBER_AVATAR_COLORS,
  type CurrencyCode,
  type Member,
} from '../shared/types.ts';
import { isValidEmail, type MemberPayload } from '../lib/api.ts';

interface MemberModalProps {
  open: boolean;
  currency: CurrencyCode;
  initialMember?: Member | null;
  defaultColorIndex?: number;
  onSave: (payload: MemberPayload, sendInvite: boolean) => Promise<void>;
  onClose: () => void;
}

export function MemberModal({
  open,
  currency,
  initialMember,
  defaultColorIndex = 0,
  onSave,
  onClose,
}: MemberModalProps) {
  const symbol = CURRENCY_META[currency].symbol;
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [sendInvite, setSendInvite] = useState(true);
  const [initialCash, setInitialCash] = useState('0');
  const [initialUpi, setInitialUpi] = useState('0');
  const [avatarColor, setAvatarColor] = useState(
    MEMBER_AVATAR_COLORS[defaultColorIndex % MEMBER_AVATAR_COLORS.length],
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialMember) {
      setName(initialMember.name);
      setPhone(initialMember.phone ?? '');
      setEmail(initialMember.email ?? '');
      setSendInvite(false);
      setInitialCash(String(initialMember.initialCash));
      setInitialUpi(String(initialMember.initialUpi));
      setAvatarColor(initialMember.avatarColor);
    } else {
      setName('');
      setPhone('');
      setEmail('');
      setSendInvite(true);
      setInitialCash('');
      setInitialUpi('');
      setAvatarColor(MEMBER_AVATAR_COLORS[defaultColorIndex % MEMBER_AVATAR_COLORS.length]);
    }
  }, [open, initialMember, defaultColorIndex]);

  if (!open) return null;

  const cashVal = Number(initialCash) || 0;
  const upiVal = Number(initialUpi) || 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a member name.');
      return;
    }
    const trimmedEmail = email.trim().toLowerCase();
    if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (cashVal < 0 || upiVal < 0) {
      setError('Contribution amounts cannot be negative.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          name: name.trim(),
          phone: phone.trim() || null,
          email: trimmedEmail || null,
          initialCash: cashVal,
          initialUpi: upiVal,
          avatarColor,
        },
        Boolean(trimmedEmail && sendInvite),
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save member.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="member-modal-title" className="text-lg font-semibold text-slate-900">
              {initialMember ? 'Edit Member' : 'Add Trip Member'}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Record upfront pool contribution split across Cash and UPI.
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

          <div>
            <label htmlFor="member-name" className="block text-sm font-medium text-slate-700">
              Member name
            </label>
            <input
              id="member-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Aarav Sharma"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="member-phone" className="block text-sm font-medium text-slate-700">
                Phone <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="member-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 98200 11223"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              />
            </div>

            <div>
              <label htmlFor="member-email" className="block text-sm font-medium text-slate-700">
                Email <span className="font-normal text-slate-400">(for trip invite)</span>
              </label>
              <input
                id="member-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="friend@gmail.com"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              />
            </div>
          </div>

          {email.trim().length > 0 && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-teal-100 bg-teal-50/60 px-3.5 py-2.5 text-xs font-medium text-teal-900">
              <input
                type="checkbox"
                checked={sendInvite}
                onChange={(e) => setSendInvite(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <span>Create an email invitation so they can sign in and access this trip</span>
            </label>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="member-cash" className="block text-sm font-medium text-slate-700">
                Upfront Cash ({symbol})
              </label>
              <input
                id="member-cash"
                type="number"
                min="0"
                step="0.01"
                value={initialCash}
                onChange={(e) => setInitialCash(e.target.value)}
                placeholder="0"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 outline-none transition-colors focus:border-amber-600 focus:ring-2 focus:ring-amber-600/15"
              />
            </div>
            <div>
              <label htmlFor="member-upi" className="block text-sm font-medium text-slate-700">
                Upfront UPI ({symbol})
              </label>
              <input
                id="member-upi"
                type="number"
                min="0"
                step="0.01"
                value={initialUpi}
                onChange={(e) => setInitialUpi(e.target.value)}
                placeholder="0"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 outline-none transition-colors focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm">
            <span className="text-slate-600">Total upfront contribution</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900">
              {symbol}
              {(cashVal + upiVal).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </span>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700">Marker color</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {MEMBER_AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAvatarColor(c)}
                  className={`h-8 w-8 rounded-full transition-transform ${
                    avatarColor === c ? 'scale-110 ring-2 ring-slate-900 ring-offset-2' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={`Select color ${c}`}
                />
              ))}
            </div>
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
              {saving ? 'Saving...' : initialMember ? 'Save Changes' : 'Add Member'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
