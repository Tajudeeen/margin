import { cashDelta, cash, day, kinds, profit } from './engine.js';
export function report(s, from, to) {
    const valid = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) &&
        (() => {
            try {
                return day(0, v) === v;
            }
            catch {
                return false;
            }
        })();
    if (!valid(from) || !valid(to) || from > to || from < s.business.openingDate || to > day())
        throw Error('Choose a valid report period within your business records.');
    const rows = s.entries
        .filter((e) => e.date >= from && e.date <= to)
        .sort((a, b) => a.date.localeCompare(b.date));
    const inflow = rows.reduce((a, e) => a + Math.max(0, cashDelta(e)), 0), outflow = rows.reduce((a, e) => a + Math.max(0, -cashDelta(e)), 0);
    const opening = from === s.business.openingDate ? s.business.openingCash : cash(s, day(-1, from));
    const p = profit(s, from, to);
    return {
        from,
        to,
        opening,
        closing: cash(s, to),
        inflow,
        outflow,
        net: inflow - outflow,
        ...p,
        rows,
        closedDays: (s.closes ?? []).filter((c) => c.date >= from && c.date <= to).length,
    };
}
// Escape text cells defensively for spreadsheet formula injection. Amounts are trusted numeric values.
const textCell = (value) => '"' + (/^[\s\uFEFF]*[=+@\-]|^[\t\r\n]/.test(value) ? "'" + value : value).replace(/"/g, '""') + '"';
const amountCell = (value) => (value / 100).toFixed(2);
export function reportCsv(s, from, to) {
    const r = report(s, from, to);
    return ('\uFEFF' +
        [
            'Date,Type,Description,Recorded amount (NGN),Cash movement (NGN),Cost of goods sold (NGN)',
            ...r.rows.map((e) => [
                textCell(e.date),
                textCell(kinds[e.kind]),
                textCell(e.note),
                amountCell(e.amount),
                amountCell(cashDelta(e)),
                e.cost === undefined ? '' : amountCell(e.cost),
            ].join(',')),
        ].join('\r\n') +
        '\r\n');
}
