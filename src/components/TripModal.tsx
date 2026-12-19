import { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  CURRENCY_META,
  MEMBER_AVATAR_COLORS,
  TRIP_COVER_PRESETS,
  type CurrencyCode,
  type Trip,
  type TripStatus,
} from '../shared/types.ts';
import type { CreateTripPayload } from '../lib/api.ts';
import { CoverImage } from './CoverImage.tsx';

interface DraftMember {
  id: string;
  name: string;
  email: string;
  initialCash: string;
  initialUpi: string;
}

interface TripModalProps {
  open: boolean;
  initialTrip?: Trip | null;
  onCreate?: (payload: CreateTripPayload) => Promise<void>;
  onUpdate?: (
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
  ) => Promise<void>;
  onClose: () => void;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function TripModal({ open, initialTrip, onCreate, onUpdate, onClose }: TripModalProps) {
  const isEditing = Boolean(initialTrip);
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState(getTodayIso());
  const [endDate, setEndDate] = useState(getTodayIso());
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [status, setStatus] = useState<TripStatus>('active');
  const [notes, setNotes] = useState('');
  const [coverImage, setCoverImage] = useState<string>(TRIP_COVER_PRESETS[0].url);
  const [draftMembers, setDraftMembers] = useState<DraftMember[]>([
    { id: '1', name: '', email: '', initialCash: '', initialUpi: '' },
    { id: '2', name: '', email: '', initialCash: '', initialUpi: '' },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialTrip) {
      setName(initialTrip.name);
      setDestination(initialTrip.destination);
      setStartDate(initialTrip.startDate);
      setEndDate(initialTrip.endDate);
      setCurrency(initialTrip.currency);
      setStatus(initialTrip.status);
      setNotes(initialTrip.notes ?? '');
      setCoverImage(initialTrip.coverImage ?? TRIP_COVER_PRESETS[0].url);
    } else {
      const today = getTodayIso();
      setName('');
      setDestination('');
      setStartDate(today);
      setEndDate(today);
      setCurrency('INR');
      setStatus('active');
      setNotes('');
      setCoverImage(TRIP_COVER_PRESETS[0].url);
      setDraftMembers([
        { id: crypto.randomUUID(), name: '', email: '', initialCash: '', initialUpi: '' },
        { id: crypto.randomUUID(), name: '', email: '', initialCash: '', initialUpi: '' },
      ]);
    }
  }, [open, initialTrip]);

  if (!open) return null;

  const symbol = CURRENCY_META[currency].symbol;

  function addDraftMember() {
    setDraftMembers((prev) => [
      ...prev,
      { id: crypto.randomUUID(), name: '', email: '', initialCash: '', initialUpi: '' },
    ]);
  }

  function updateDraftMember(id: string, field: keyof Omit<DraftMember, 'id'>, value: string) {
    setDraftMembers((prev) => prev.map((m) => (m.id === id ? { ...m, [field]: value } : m)));
  }

  function removeDraftMember(id: string) {
    setDraftMembers((prev) => prev.filter((m) => m.id !== id));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !destination.trim()) {
      setError('Trip name and destination are required.');
      return;
    }
    if (endDate < startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (isEditing && initialTrip && onUpdate) {
        await onUpdate(initialTrip.id, {
          name: name.trim(),
          destination: destination.trim(),
          startDate,
          endDate,
          currency,
          status,
          notes: notes.trim() || null,
          coverImage,
        });
      } else if (onCreate) {
        const cleanMembers = draftMembers
          .filter((m) => m.name.trim().length > 0)
          .map((m, idx) => ({
            name: m.name.trim(),
            email: m.email.trim().toLowerCase() || null,
            initialCash: Math.max(0, Number(m.initialCash) || 0),
            initialUpi: Math.max(0, Number(m.initialUpi) || 0),
            avatarColor: MEMBER_AVATAR_COLORS[idx % MEMBER_AVATAR_COLORS.length],
          }));
        await onCreate({
          name: name.trim(),
          destination: destination.trim(),
          startDate,
          endDate,
          currency,
          notes: notes.trim() || null,
          coverImage,
          members: cleanMembers,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save trip.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trip-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="trip-modal-title" className="text-lg font-semibold text-slate-900">
              {isEditing ? 'Edit Trip Details' : 'Create New Trip'}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Set up your trip dates, currency, and upfront member contributions.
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="trip-name" className="block text-sm font-medium text-slate-700">
                Trip name
              </label>
              <input
                id="trip-name"
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Manali Road Trip"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              />
            </div>
            <div>
              <label htmlFor="trip-destination" className="block text-sm font-medium text-slate-700">
                Destination
              </label>
              <input
                id="trip-destination"
                type="text"
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="e.g. Manali & Kasol"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="trip-start" className="block text-sm font-medium text-slate-700">
                Start date
              </label>
              <input
                id="trip-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              />
            </div>
            <div>
              <label htmlFor="trip-end" className="block text-sm font-medium text-slate-700">
                End date
              </label>
              <input
                id="trip-end"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              />
            </div>
            <div>
              <label htmlFor="trip-currency" className="block text-sm font-medium text-slate-700">
                Currency
              </label>
              <select
                id="trip-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              >
                {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((code) => (
                  <option key={code} value={code}>
                    {CURRENCY_META[code].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isEditing && (
            <div>
              <label htmlFor="trip-status" className="block text-sm font-medium text-slate-700">
                Trip status
              </label>
              <select
                id="trip-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TripStatus)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15 sm:w-48"
              >
                <option value="active">Active</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          )}

          <div>
            <span className="block text-sm font-medium text-slate-700">Cover photograph</span>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {TRIP_COVER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setCoverImage(preset.url)}
                  className={`group overflow-hidden rounded-lg border transition-all ${
                    coverImage === preset.url
                      ? 'border-teal-700 ring-2 ring-teal-700/25'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="aspect-video w-full overflow-hidden">
                    <CoverImage
                      src={preset.url}
                      alt={preset.label}
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  </div>
                  <div className="px-2 py-1.5 text-left text-xs font-medium text-slate-700">
                    {preset.label}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {!isEditing && (
            <div className="border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Starting members & upfront pool
                  </h4>
                  <p className="text-xs text-slate-500">
                    Optional now — you can add or update members anytime inside the trip.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addDraftMember}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Row
                </button>
              </div>

              <div className="mt-3 space-y-2.5">
                {draftMembers.map((m, idx) => (
                  <div
                    key={m.id}
                    className="grid grid-cols-1 gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-12 sm:items-center"
                  >
                    <input
                      type="text"
                      value={m.name}
                      onChange={(e) => updateDraftMember(m.id, 'name', e.target.value)}
                      placeholder={`Member ${idx + 1} name`}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-700 sm:col-span-5"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={m.initialCash}
                      onChange={(e) => updateDraftMember(m.id, 'initialCash', e.target.value)}
                      placeholder={`Cash (${symbol})`}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-amber-600 sm:col-span-3"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={m.initialUpi}
                      onChange={(e) => updateDraftMember(m.id, 'initialUpi', e.target.value)}
                      placeholder={`UPI (${symbol})`}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-teal-700 sm:col-span-3"
                    />
                    <div className="flex justify-end sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => removeDraftMember(m.id)}
                        disabled={draftMembers.length <= 1}
                        className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-white hover:text-red-600 disabled:opacity-30"
                        aria-label="Remove row"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <input
                      type="email"
                      value={m.email}
                      onChange={(e) => updateDraftMember(m.id, 'email', e.target.value)}
                      placeholder="Optional email to invite this member to sign in"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-teal-700 sm:col-span-11"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="trip-notes" className="block text-sm font-medium text-slate-700">
              Trip notes <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="trip-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Pool rules, meeting point, or budget goals..."
              className="mt-1.5 w-full resize-none rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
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
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Trip'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
