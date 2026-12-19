import {
  CURRENCY_META,
  EXPENSE_CATEGORIES,
  type CategoryBreakdown,
  type CurrencyCode,
  type DayBreakdown,
  type ExpenseCategory,
  type Member,
  type MemberBalance,
  type Transaction,
  type Trip,
  type TripBudgetMetrics,
} from './types.ts';

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode = 'INR',
  options?: { compact?: boolean; signed?: boolean },
): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat(meta.locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
    notation: options?.compact && abs >= 100000 ? 'compact' : 'standard',
  }).format(abs);

  if (options?.signed) {
    if (amount > 0.004) return `+${formatted}`;
    if (amount < -0.004) return `-${formatted}`;
    return formatted;
  }
  return amount < -0.004 ? `-${formatted}` : formatted;
}

export function formatDateLabel(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatFullDate(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function daysBetweenInclusive(startDate: string, endDate: string): number {
  const s = new Date(`${startDate}T00:00:00`);
  const e = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 1;
  return Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
}

export function getCategoryLabel(category: ExpenseCategory): string {
  if (category === 'topup') return 'Pool Top-up';
  return EXPENSE_CATEGORIES.find((c) => c.id === category)?.label || 'Other';
}

export function getCategoryColor(category: ExpenseCategory): string {
  if (category === 'topup') return '#16A34A';
  return EXPENSE_CATEGORIES.find((c) => c.id === category)?.color || '#64748B';
}

export function computeTripBudgetMetrics(
  trip: Pick<Trip, 'startDate' | 'endDate'>,
  members: Member[],
  transactions: Transaction[],
): TripBudgetMetrics {
  const initialCashCollected = roundMoney(
    members.reduce((sum, m) => sum + (Number(m.initialCash) || 0), 0),
  );
  const initialUpiCollected = roundMoney(
    members.reduce((sum, m) => sum + (Number(m.initialUpi) || 0), 0),
  );

  let topUpCashCollected = 0;
  let topUpUpiCollected = 0;
  let totalCashSpent = 0;
  let totalUpiSpent = 0;
  let expenseCount = 0;
  let contributionCount = 0;

  const topUpByMember = new Map<number, { cash: number; upi: number }>();

  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'contribution') {
      contributionCount += 1;
      if (tx.paymentMode === 'cash') topUpCashCollected += amt;
      else topUpUpiCollected += amt;

      if (tx.memberId != null) {
        const entry = topUpByMember.get(tx.memberId) ?? { cash: 0, upi: 0 };
        if (tx.paymentMode === 'cash') entry.cash += amt;
        else entry.upi += amt;
        topUpByMember.set(tx.memberId, entry);
      }
    } else {
      expenseCount += 1;
      if (tx.paymentMode === 'cash') totalCashSpent += amt;
      else totalUpiSpent += amt;
    }
  }

  topUpCashCollected = roundMoney(topUpCashCollected);
  topUpUpiCollected = roundMoney(topUpUpiCollected);
  totalCashSpent = roundMoney(totalCashSpent);
  totalUpiSpent = roundMoney(totalUpiSpent);

  const totalCashCollected = roundMoney(initialCashCollected + topUpCashCollected);
  const totalUpiCollected = roundMoney(initialUpiCollected + topUpUpiCollected);
  const totalCollected = roundMoney(totalCashCollected + totalUpiCollected);
  const totalSpent = roundMoney(totalCashSpent + totalUpiSpent);

  const cashRemaining = roundMoney(totalCashCollected - totalCashSpent);
  const upiRemaining = roundMoney(totalUpiCollected - totalUpiSpent);
  const totalRemaining = roundMoney(totalCollected - totalSpent);

  const percentPoolUsed = totalCollected > 0 ? Math.min(100, roundMoney((totalSpent / totalCollected) * 100)) : 0;
  const percentCashUsed =
    totalCashCollected > 0 ? Math.min(100, roundMoney((totalCashSpent / totalCashCollected) * 100)) : 0;
  const percentUpiUsed =
    totalUpiCollected > 0 ? Math.min(100, roundMoney((totalUpiSpent / totalUpiCollected) * 100)) : 0;

  const memberCount = members.length;
  const perPersonSpent = memberCount > 0 ? roundMoney(totalSpent / memberCount) : 0;
  const perPersonCashSpent = memberCount > 0 ? roundMoney(totalCashSpent / memberCount) : 0;
  const perPersonUpiSpent = memberCount > 0 ? roundMoney(totalUpiSpent / memberCount) : 0;
  const perPersonRemaining = memberCount > 0 ? roundMoney(totalRemaining / memberCount) : 0;

  // Automatic per-person tracking against their upfront Cash + UPI contribution
  const memberBalances: MemberBalance[] = members.map((member) => {
    const initialCash = roundMoney(Number(member.initialCash) || 0);
    const initialUpi = roundMoney(Number(member.initialUpi) || 0);
    const topUp = topUpByMember.get(member.id) ?? { cash: 0, upi: 0 };
    const topUpCash = roundMoney(topUp.cash);
    const topUpUpi = roundMoney(topUp.upi);
    const totalCashContributed = roundMoney(initialCash + topUpCash);
    const totalUpiContributed = roundMoney(initialUpi + topUpUpi);
    const totalContributed = roundMoney(totalCashContributed + totalUpiContributed);

    const cashRemainingForMember = roundMoney(totalCashContributed - perPersonCashSpent);
    const upiRemainingForMember = roundMoney(totalUpiContributed - perPersonUpiSpent);
    const totalRemainingForMember = roundMoney(totalContributed - perPersonSpent);
    const percentUsed =
      totalContributed > 0 ? Math.min(100, roundMoney((perPersonSpent / totalContributed) * 100)) : 0;

    return {
      member,
      initialCash,
      initialUpi,
      topUpCash,
      topUpUpi,
      totalCashContributed,
      totalUpiContributed,
      totalContributed,
      cashShareSpent: perPersonCashSpent,
      upiShareSpent: perPersonUpiSpent,
      totalShareSpent: perPersonSpent,
      cashRemaining: cashRemainingForMember,
      upiRemaining: upiRemainingForMember,
      totalRemaining: totalRemainingForMember,
      percentUsed,
    };
  });

  // Day-wise chart breakdown (includes all dates with transactions + sorted chronologically)
  const dayMap = new Map<
    string,
    { cashSpent: number; upiSpent: number; cashTopUp: number; upiTopUp: number; expenseCount: number }
  >();

  for (const tx of transactions) {
    const entry = dayMap.get(tx.txDate) ?? {
      cashSpent: 0,
      upiSpent: 0,
      cashTopUp: 0,
      upiTopUp: 0,
      expenseCount: 0,
    };
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'contribution') {
      if (tx.paymentMode === 'cash') entry.cashTopUp += amt;
      else entry.upiTopUp += amt;
    } else {
      entry.expenseCount += 1;
      if (tx.paymentMode === 'cash') entry.cashSpent += amt;
      else entry.upiSpent += amt;
    }
    dayMap.set(tx.txDate, entry);
  }

  const sortedDates = Array.from(dayMap.keys()).sort();
  let runningTotalSpent = 0;
  let runningCashPool = initialCashCollected;
  let runningUpiPool = initialUpiCollected;
  let runningCashSpent = 0;
  let runningUpiSpent = 0;

  const dailyBreakdown: DayBreakdown[] = sortedDates.map((date, idx) => {
    const d = dayMap.get(date)!;
    runningCashPool += d.cashTopUp;
    runningUpiPool += d.upiTopUp;
    runningCashSpent += d.cashSpent;
    runningUpiSpent += d.upiSpent;
    const dayTotal = roundMoney(d.cashSpent + d.upiSpent);
    runningTotalSpent = roundMoney(runningTotalSpent + dayTotal);

    const cashRem = roundMoney(runningCashPool - runningCashSpent);
    const upiRem = roundMoney(runningUpiPool - runningUpiSpent);
    return {
      date,
      dayLabel: `Day ${idx + 1}`,
      shortDate: formatDateLabel(date),
      cashSpent: roundMoney(d.cashSpent),
      upiSpent: roundMoney(d.upiSpent),
      totalSpent: dayTotal,
      cumulativeSpent: runningTotalSpent,
      remainingAfterDay: roundMoney(cashRem + upiRem),
      cashRemainingAfterDay: cashRem,
      upiRemainingAfterDay: upiRem,
      expenseCount: d.expenseCount,
    };
  });

  const activeDays = dailyBreakdown.filter((d) => d.expenseCount > 0).length;
  const tripLengthDays = daysBetweenInclusive(trip.startDate, trip.endDate);
  const avgDailySpend = activeDays > 0 ? roundMoney(totalSpent / activeDays) : 0;

  // Category breakdown (expenses only)
  const catMap = new Map<ExpenseCategory, { cash: number; upi: number; count: number }>();
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const cat = tx.category;
    const entry = catMap.get(cat) ?? { cash: 0, upi: 0, count: 0 };
    const amt = Number(tx.amount) || 0;
    if (tx.paymentMode === 'cash') entry.cash += amt;
    else entry.upi += amt;
    entry.count += 1;
    catMap.set(cat, entry);
  }

  const categoryBreakdown: CategoryBreakdown[] = Array.from(catMap.entries())
    .map(([category, vals]) => {
      const total = roundMoney(vals.cash + vals.upi);
      return {
        category,
        label: getCategoryLabel(category),
        cashSpent: roundMoney(vals.cash),
        upiSpent: roundMoney(vals.upi),
        totalSpent: total,
        percent: totalSpent > 0 ? roundMoney((total / totalSpent) * 100) : 0,
        count: vals.count,
      };
    })
    .sort((a, b) => b.totalSpent - a.totalSpent);

  return {
    initialCashCollected,
    initialUpiCollected,
    topUpCashCollected,
    topUpUpiCollected,
    totalCashCollected,
    totalUpiCollected,
    totalCollected,
    totalCashSpent,
    totalUpiSpent,
    totalSpent,
    cashRemaining,
    upiRemaining,
    totalRemaining,
    percentPoolUsed,
    percentCashUsed,
    percentUpiUsed,
    memberCount,
    perPersonSpent,
    perPersonCashSpent,
    perPersonUpiSpent,
    perPersonRemaining,
    activeDays,
    tripLengthDays,
    avgDailySpend,
    expenseCount,
    contributionCount,
    memberBalances,
    dailyBreakdown,
    categoryBreakdown,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTripCsv(trip: Trip, members: Member[], transactions: Transaction[]): string {
  const metrics = computeTripBudgetMetrics(trip, members, transactions);
  const memberNameById = new Map(members.map((m) => [m.id, m.name]));

  const lines: string[] = [];
  lines.push(`Trip Summary,${escapeCsvCell(trip.name)}`);
  lines.push(`Destination,${escapeCsvCell(trip.destination)}`);
  lines.push(`Dates,${trip.startDate} to ${trip.endDate}`);
  lines.push(`Currency,${trip.currency}`);
  lines.push('');

  lines.push('Pool Overview,Cash,UPI,Total');
  lines.push(
    `Total Collected,${metrics.totalCashCollected},${metrics.totalUpiCollected},${metrics.totalCollected}`,
  );
  lines.push(`Total Spent,${metrics.totalCashSpent},${metrics.totalUpiSpent},${metrics.totalSpent}`);
  lines.push(
    `Remaining Balance,${metrics.cashRemaining},${metrics.upiRemaining},${metrics.totalRemaining}`,
  );
  lines.push('');

  lines.push(
    'Member Balances,Cash Contributed,UPI Contributed,Total Contributed,Equal Share Spent,Cash Remaining,UPI Remaining,Total Remaining',
  );
  for (const mb of metrics.memberBalances) {
    lines.push(
      [
        escapeCsvCell(mb.member.name),
        mb.totalCashContributed,
        mb.totalUpiContributed,
        mb.totalContributed,
        mb.totalShareSpent,
        mb.cashRemaining,
        mb.upiRemaining,
        mb.totalRemaining,
      ].join(','),
    );
  }
  lines.push('');

  lines.push('Transactions,Date,Type,Title,Category,Mode,Amount,Member,Notes');
  for (const tx of transactions) {
    lines.push(
      [
        tx.id,
        tx.txDate,
        tx.type,
        escapeCsvCell(tx.title),
        escapeCsvCell(getCategoryLabel(tx.category)),
        tx.paymentMode.toUpperCase(),
        tx.amount,
        escapeCsvCell(tx.memberId ? memberNameById.get(tx.memberId) ?? '' : 'Shared Pool'),
        escapeCsvCell(tx.notes ?? ''),
      ].join(','),
    );
  }

  return lines.join('\n');
}
