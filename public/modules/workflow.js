import { appendEntries, cash, earmarked, day, decision, forecast, } from './engine.js';
export const paymentKinds = ['expense', 'stock', 'principal', 'interest'];
export function recordPayment(s, obligationId, kind, id, afterBalanceCheck = false) {
    const ob = s.obligations.find((o) => o.id === obligationId);
    if (!ob || !paymentKinds.includes(kind))
        throw Error('Choose an outstanding payment and its correct category.');
    return appendEntries({ ...s, obligations: s.obligations.filter((o) => o.id !== obligationId) }, [{ id, date: day(), kind: kind, amount: ob.amount, note: ob.note }], s.closes, afterBalanceCheck);
}
// Only explicitly reviewed complete days qualify; absence of records never implies zero activity.
export function suggestActivity(s, confirmedDates, today = day()) {
    const dates = Array.from({ length: 7 }, (_, i) => day(i - 7, today));
    if (dates.some((d) => d < s.business.openingDate) ||
        dates.some((d) => !(s.closes ?? []).some((c) => c.date === d) && !confirmedDates.includes(d)))
        return null;
    const rows = s.entries.filter((e) => dates.includes(e.date));
    return {
        dailyReceipts: Math.floor(rows.filter((e) => e.kind === 'sale').reduce((n, e) => n + e.amount, 0) / 7),
        dailyStock: Math.ceil(rows.filter((e) => e.kind === 'stock').reduce((n, e) => n + e.amount, 0) / 7),
        dailyExpenses: Math.ceil(rows.filter((e) => e.kind === 'expense').reduce((n, e) => n + e.amount, 0) / 7),
    };
}
export function spendingReview(s, purchase, withdraw, horizon, drop, rise) {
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
export function paymentTarget(s, id) {
    if (id && s.obligations.some((o) => o.id === id))
        return 'payment-' + id;
    if (id && s.entries.some((e) => e.id === id && e.kind === 'creditStock'))
        return 'debt-' + id;
    return 'scheduled-payments';
}
