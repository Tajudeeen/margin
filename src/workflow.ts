import {
  appendEntries,
  cash,
  earmarked,
  cashDelta,
  commitments,
  day,
  decision,
  forecast,
  type State,
  type Kind,
} from './engine.js';

export const paymentKinds = ['expense', 'stock', 'principal', 'interest'] as const;
export function recordPayment(
  s: State,
  obligationId: string,
  kind: string,
  id: string,
  afterBalanceCheck = false,
): State {
  const ob = s.obligations.find((o) => o.id === obligationId);
  if (!ob || !paymentKinds.includes(kind as (typeof paymentKinds)[number]))
    throw Error('Choose an outstanding payment and its correct category.');
  return appendEntries(
    { ...s, obligations: s.obligations.filter((o) => o.id !== obligationId) },
    [{ id, date: day(), kind: kind as Kind, amount: ob.amount, note: ob.note }],
    s.closes,
    afterBalanceCheck,
  );
}
// Only explicitly reviewed complete days qualify; absence of records never implies zero activity.
export function suggestActivity(s: State, confirmedDates: string[], today = day()) {
  const dates = Array.from({ length: 7 }, (_, i) => day(i - 7, today));
  if (
    dates.some((d) => d < s.business.openingDate) ||
    dates.some((d) => !(s.closes ?? []).some((c) => c.date === d) && !confirmedDates.includes(d))
  )
    return null;
  const rows = s.entries.filter((e) => dates.includes(e.date));
  return {
    dailyReceipts: Math.floor(rows.filter((e) => e.kind === 'sale').reduce((n, e) => n + e.amount, 0) / 7),
    dailyStock: Math.ceil(rows.filter((e) => e.kind === 'stock').reduce((n, e) => n + e.amount, 0) / 7),
    dailyExpenses: Math.ceil(rows.filter((e) => e.kind === 'expense').reduce((n, e) => n + e.amount, 0) / 7),
  };
}
export function spendingReview(
  s: State,
  purchase: number,
  withdraw: number,
  horizon: number,
  drop: number,
  rise: number,
) {
  const standard = decision(s, purchase, withdraw);
  const exploratory = {
    expected: forecast(s, { horizon, purchase, withdraw }),
    stress: forecast(s, { horizon, purchase, withdraw, drop, rise }),
  };
  const immediateCash = cash(s) - purchase - withdraw;
  const reserved = earmarked(s);
  return {
    standard,
    exploratory,
    immediateCash,
    earmarked: reserved,
    availableCash: immediateCash - reserved,
  };
}
export function paymentTarget(s: State, id?: string) {
  if (id && s.obligations.some((o) => o.id === id)) return 'payment-' + id;
  if (id && s.entries.some((e) => e.id === id && e.kind === 'creditStock')) return 'debt-' + id;
  return 'scheduled-payments';
}
