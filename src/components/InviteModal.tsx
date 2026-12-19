import { useEffect, useState } from 'react';
import { Check, Copy, Mail, Send, X } from 'lucide-react';
import type { Member, Trip, TripInvite } from '../shared/types.ts';
import { buildInviteUrl, buildMailtoInviteUrl, isValidEmail } from '../lib/api.ts';

interface InviteModalProps {
  open: boolean;
  trip: Trip;
  members: Member[];
  initialMember?: Member | null;
  existingInvite?: TripInvite | null;
  onSendInvite: (payload: {
    email: string;
    name: string | null;
    memberId: number | null;
  }) => Promise<TripInvite>;
  onClose: () => void;
}

export function InviteModal({
  open,
  trip,
  members,
  initialMember,
  existingInvite,
  onSendInvite,
  onClose,
}: InviteModalProps) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [memberId, setMemberId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = useState<TripInvite | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCopied(false);
    if (existingInvite) {
      setCreatedInvite(existingInvite);
      setEmail(existingInvite.inviteeEmail);
      setName(existingInvite.inviteeName ?? '');
      setMemberId(existingInvite.memberId ? String(existingInvite.memberId) : '');
    } else if (initialMember) {
      setCreatedInvite(null);
      setEmail(initialMember.email ?? '');
      setName(initialMember.name);
      setMemberId(String(initialMember.id));
    } else {
      setCreatedInvite(null);
      setEmail('');
      setName('');
      setMemberId('');
    }
  }, [open, initialMember, existingInvite]);

  if (!open) return null;

  function handleMemberSelect(value: string) {
    setMemberId(value);
    const chosen = members.find((m) => String(m.id) === value);
    if (chosen) {
      if (!name.trim()) setName(chosen.name);
      if (!email.trim() && chosen.email) setEmail(chosen.email);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const invite = await onSendInvite({
        email: trimmedEmail,
        name: name.trim() || null,
        memberId: memberId ? Number(memberId) : null,
      });
      setCreatedInvite(invite);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create invitation.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyLink(invite: TripInvite) {
    const url = buildInviteUrl(invite.id);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy automatically. Please copy the link manually.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="invite-modal-title" className="text-lg font-semibold text-slate-900">
              {createdInvite ? 'Share Trip Invitation' : 'Invite Member by Email'}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {createdInvite
                ? `Invite created for ${createdInvite.inviteeEmail}. They will also see this trip automatically when signing in with Google.`
                : `Grant a traveler sign-in access to "${trip.name}" and its live Cash & UPI ledger.`}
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

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        {createdInvite ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-teal-800">
                <Mail className="h-4 w-4" />
                <span>Ready to send to {createdInvite.inviteeEmail}</span>
              </div>
              <p className="mt-2 break-all rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-700">
                {buildInviteUrl(createdInvite.id)}
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <a
                href={buildMailtoInviteUrl(createdInvite)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap"
              >
                <Send className="h-4 w-4" />
                Open Email Draft
              </a>
              <button
                type="button"
                onClick={() => void handleCopyLink(createdInvite)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                {copied ? <Check className="h-4 w-4 text-teal-700" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Link Copied' : 'Copy Invite Link'}
              </button>
            </div>

            <p className="text-xs leading-relaxed text-slate-500">
              When {createdInvite.inviteeName || createdInvite.inviteeEmail} signs in with Google
              using <span className="font-medium text-slate-700">{createdInvite.inviteeEmail}</span>,
              they can accept the invite from the link or directly on their TripPool dashboard.
            </p>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {members.length > 0 && (
              <div>
                <label htmlFor="invite-member" className="block text-sm font-medium text-slate-700">
                  Link to member <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <select
                  id="invite-member"
                  value={memberId}
                  onChange={(e) => handleMemberSelect(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
                >
                  <option value="">General trip member (not linked)</option>
                  {members.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.name}
                      {m.email ? ` (${m.email})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="invite-email" className="block text-sm font-medium text-slate-700">
                Google email address
              </label>
              <input
                id="invite-email"
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="friend@gmail.com"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              />
            </div>

            <div>
              <label htmlFor="invite-name" className="block text-sm font-medium text-slate-700">
                Display name <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="invite-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Priya Nair"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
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
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Mail className="h-4 w-4" />
                {saving ? 'Creating...' : 'Create Invitation'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
