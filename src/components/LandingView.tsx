import { ArrowRight, Banknote, BarChart3, FileText, Users } from 'lucide-react';
import { CoverImage } from './CoverImage.tsx';

interface LandingViewProps {
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
  hasPendingInvite?: boolean;
}

const FEATURES = [
  {
    icon: Banknote,
    title: '01. Upfront Cash & UPI Pool',
    description:
      'Record what each traveler contributes at the start of the trip in physical cash and UPI, with mid-trip top-ups anytime.',
  },
  {
    icon: Users,
    title: '02. Automatic Per-Person Tracking',
    description:
      'No manual bill splitting. Every expense deducts from the shared pool and updates each member’s remaining Cash and UPI share automatically.',
  },
  {
    icon: BarChart3,
    title: '03. Day-Wise Spending Charts',
    description:
      'Compare daily Cash vs UPI outflow, watch your remaining pool balance evolve day by day, and spot top spending categories.',
  },
  {
    icon: FileText,
    title: '04. End-of-Trip Summary Report',
    description:
      'Generate a clean reconciliation report showing every traveler’s unspent balance with one-click CSV export and print-ready PDF layout.',
  },
];

export function LandingView({
  onSignIn,
  signingIn,
  authError,
  hasPendingInvite = false,
}: LandingViewProps) {
  return (
    <div className="min-h-screen bg-[#F7F8F7] text-slate-900">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            TripPool
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#workflow" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#tracking" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              Cash & UPI
            </a>
            <a href="#reports" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              Reports
            </a>
          </nav>

          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {signingIn ? 'Signing in...' : 'Sign In'}
          </button>
        </div>
      </header>

      <main id="top">
        {/* Split Hero with full-height editorial photograph */}
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-8 sm:px-6 sm:pt-12 lg:px-8 lg:pt-14">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-medium tracking-wide text-teal-800">
                Group travel budget ledger
              </p>
              <h1
                className="mt-3 max-w-xl text-4xl font-bold leading-[1.12] tracking-tight text-slate-900 sm:text-5xl"
                style={{ textWrap: 'balance' }}
              >
                Pool trip funds once. Track Cash and UPI in real time.
              </h1>
              <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-600">
                Collect money upfront at the start of your trip across Cash and UPI. Log expenses
                as you travel without splitting individual bills—balances update automatically for
                the entire group and per person.
              </p>

              {hasPendingInvite && (
                <div className="mt-5 max-w-lg rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
                  You have a trip invitation waiting. Sign in with the invited Google email address
                  to accept and open the shared trip dashboard.
                </div>
              )}

              {authError && (
                <div className="mt-5 max-w-lg rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {authError}
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {signingIn ? 'Opening Google sign-in...' : 'Continue with Google'}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#workflow"
                  className="px-2 py-3 text-sm font-medium text-slate-700 transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
                >
                  See how it works
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-72 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900 sm:h-96 lg:h-full lg:min-h-[420px]">
                <CoverImage
                  src="/src/assets/images/hero_trip_ledger_1797680083424.jpg"
                  alt="Coastal highway overlooking calm teal water"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-white/85">
                    <span>Upfront Pool</span>
                    <span aria-hidden="true">·</span>
                    <span>Cash & UPI</span>
                    <span aria-hidden="true">·</span>
                    <span>Per-Person Balance</span>
                  </div>
                  <p className="mt-1.5 text-lg font-semibold leading-snug">
                    Always know exactly how much Cash and UPI remains before your next stop.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column workflow strip below the hero split */}
          <div
            id="workflow"
            className="mt-12 grid grid-cols-1 gap-6 border-t border-slate-200 pt-10 sm:grid-cols-2 lg:grid-cols-4"
          >
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="flex flex-col">
                  <Icon className="h-5 w-5 text-teal-700" strokeWidth={1.75} />
                  <h2 className="mt-3 text-base font-semibold text-slate-900">{feat.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{feat.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Focused explanation section: Dual Mode Cash & UPI + Per-Person clarity */}
        <section
          id="tracking"
          className="border-t border-slate-200 bg-white py-14 sm:py-16"
        >
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="lg:col-span-5">
              <h2
                className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
                style={{ textWrap: 'balance' }}
              >
                Zero split bills during the trip.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
                Traditional expense apps slow you down with individual receipt splits and messy IOU
                chains. TripPool mirrors how groups actually travel: everyone puts money into the
                common pool upfront, and every expense simply records whether it was paid by Cash
                or UPI.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:col-span-7">
              <div className="bg-white p-6">
                <p className="text-xs font-medium text-amber-700">Cash Pool</p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  Real-time balance
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Tracks physical cash collected from each traveler minus every cash expense for
                  taxis, street food, parking, and rentals.
                </p>
              </div>
              <div className="bg-white p-6">
                <p className="text-xs font-medium text-teal-700">UPI Pool</p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  Instant deduction
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Tracks digital contributions minus stays, bookings, restaurants, and online
                  transfers, flagging shortfalls immediately.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Reporting callout */}
        <section id="reports" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-6 rounded-xl border border-slate-200 bg-white p-8 sm:flex-row sm:items-center">
            <div className="max-w-xl">
              <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
                Wrap up every trip with clarity
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Create unlimited trips saved securely to your account, review day-wise charts, and
                export your full CSV ledger or printable end-of-trip summary report.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {signingIn ? 'Signing in...' : 'Start a Trip'}
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <span>TripPool</span>
          <span>Shared travel pool budgeting for Cash and UPI</span>
        </div>
      </footer>
    </div>
  );
}
