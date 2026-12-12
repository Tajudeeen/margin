import { day, debts, commitments, cashDelta, kinds, minor, validateState, correctRecord, decision, operatingCash, earmarked, } from './engine.js';
import { esc, field, money, val, displayDate } from './financial-view.js';
export const quickLabels = {
    sale: 'Cash sale',
    expense: 'Expense',
    stock: 'Stock purchase',
    collection: 'Customer repayment',
};
export function quickSheet(s, kind, after) {
    const customers = debts(s).filter((e) => e.kind === 'creditSale' && e.remaining > 0);
    const link = kind === 'collection'
        ? `<label>Which credit sale?<select name="linkId" required><option value="">Choose a sale</option>${customers.map((e) => `<option value="${esc(e.id)}">${esc(e.note || 'Credit sale')} · ${displayDate(e.date)} · ${money(e.remaining)} left</option>`).join('')}</select></label>`
        : '';
    return `<form id="quick" data-kind="${kind}"><span class="eyebrow">TODAY · ${displayDate(day())}</span><h2 id="sheet-title">${quickLabels[kind]}</h2>${link}${field('Amount (₦)', 'amount', '', 'number', 'required')}<div class="amount-shortcuts">${[1000, 5000, 10000, 25000].map((n) => `<button type="button" data-fill="${n}" class="secondary">₦${n.toLocaleString('en-NG')}</button>`).join('')}</div><details><summary>${kind === 'sale' ? 'Cost and note' : 'Add a note'} (optional)</summary>${kind === 'sale' ? field('What the items you sold cost you (₦)', 'cost') + '<small>Leave blank if unknown. Profit will be unavailable.</small>' : ''}${field('Note', 'note', '', 'text', 'maxlength="175"')}</details>${after}<button type="submit" class="primary">Save ${quickLabels[kind].toLowerCase()}</button></form>`;
}
export function quickEntry(s, kind, f, id) {
    const amount = minor(String(f.get('amount'))), date = day(), note = String(f.get('note') || '').trim();
    if (!amount)
        throw Error('Enter an amount greater than zero.');
    if (kind === 'collection') {
        const target = debts(s).find((e) => e.kind === 'creditSale' && e.id === f.get('linkId'));
        if (!target || amount > target.remaining)
            throw Error('Choose an unpaid sale and enter no more than the amount left.');
        return {
            kind,
            id,
            date,
            amount,
            linkId: target.id,
            note: note || ('Repayment for ' + target.note).slice(0, 200),
        };
    }
    if (!['sale', 'stock', 'expense'].includes(kind))
        throw Error('Choose a transaction type.');
    return {
        kind,
        id,
        date,
        amount,
        note,
        ...(kind === 'sale' && f.get('cost') ? { cost: minor(String(f.get('cost'))) } : {}),
    };
}
export function completedEntries(purchase, withdraw, id) {
    const entries = [];
    if (purchase)
        entries.push({ id: id(), kind: 'stock', amount: purchase, date: day(), note: 'Stock purchase' });
    if (withdraw)
        entries.push({ id: id(), kind: 'withdrawal', amount: withdraw, date: day(), note: 'Owner withdrawal' });
    return entries;
}
export function undoEntries(s, ids) {
    return ids.reduce((state, id) => correctRecord(state, id, null, 'Undo last entry'), s);
}
export const paymentRow = () => `<div class="plan-bill">${field('Payment name', 'billName', '', 'text', 'required maxlength="150"')}${field('Amount (₦)', 'billAmount', '', 'number', 'required')}${field('Due date', 'billDate', day(), 'date', 'required min="' + day() + '"')}<button type="button" data-remove-bill class="textbutton">Remove payment</button></div>`;
export function guide(s) {
    const b = s.business;
    const input = (label, key, n) => field(label + ' (₦)', key, val(n), 'number', 'required');
    const steps = [
        [
            'What do you usually collect each day?',
            'Count cash and bank sales. Leave out credit sales until paid.',
            input('Daily sales received', 'dailyReceipts', b.dailyReceipts),
        ],
        [
            'What do you spend each day?',
            'Enter a daily average. Exclude the one-off bills you’ll list next.',
            input('Stock purchases', 'dailyStock', b.dailyStock) +
                input('Other daily expenses', 'dailyExpenses', b.dailyExpenses),
        ],
        [
            'Which payments are coming up?',
            'Include rent, loan payments and other one-off bills. Check existing items to avoid double counting.',
            `<ul>${commitments(s)
                .map((o) => `<li>${esc(o.note)} · ${money(o.amount)} · ${displayDate(o.date)}</li>`)
                .join('') || '<li>No payments listed yet</li>'}</ul><div id="bills"></div><button type="button" class="secondary" data-add-bill>Add a payment</button><label class="check"><input required type="checkbox" name="reviewed"> I’ve listed all upcoming payments, including any due today.</label>`,
        ],
        [
            'How much should stay untouched?',
            'This is your emergency money. Enter zero only if you want no reserve.',
            input('Emergency money', 'reserve', b.reserveReviewed === false ? null : b.reserve),
        ],
    ];
    return `<form id="guide"><span class="eyebrow">YOUR FIRST FORECAST</span><progress max="5" value="2"></progress>${steps.map(([title, hint, fields], i) => `<fieldset ${i ? 'disabled hidden' : ''}><legend>Step ${i + 2} of 5</legend><h2>${title}</h2><p>${hint}</p>${fields}</fieldset>`).join('')}<div class="actions"><button type="button" class="secondary" data-back hidden>Back</button><button class="primary" type="submit">Continue</button></div></form>`;
}
export function finishGuide(s, f, id) {
    if (!f.has('reviewed'))
        throw Error('Review your payment list.');
    const amount = (key) => minor(String(f.get(key)));
    const obligations = f.getAll('billName').map((v, i) => ({
        id: id(),
        note: String(v).trim(),
        date: String(f.getAll('billDate')[i]),
        amount: minor(String(f.getAll('billAmount')[i])),
    }));
    return validateState({
        ...s,
        obligations: [...s.obligations, ...obligations],
        business: {
            ...s.business,
            dailyReceipts: amount('dailyReceipts'),
            dailyStock: amount('dailyStock'),
            dailyExpenses: amount('dailyExpenses'),
            reserve: amount('reserve'),
            reserveReviewed: true,
            obligationsComplete: true,
        },
    });
}
export function todayPanel(s) {
    const rows = s.entries.filter((e) => e.date === day()), net = rows.reduce((sum, e) => sum + cashDelta(e), 0);
    const due = commitments(s).filter((o) => o.date && o.date <= day());
    const customer = debts(s).some((e) => e.kind === 'creditSale' && e.remaining > 0);
    const closed = s.closes?.some((c) => c.date === day());
    return `<section class="day-strip"><div><b>Today · ${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}</b><small>Cash change ${money(net)}${due.length ? ' · ' + money(due.reduce((n, o) => n + o.amount, 0)) + ' due or overdue' : ''}</small></div>${customer ? '<button class="secondary" data-fast="collection">Record repayment</button>' : ''}<button class="textbutton" data-tab="settings" data-focus="reconcile">Check my balance →</button><details class="today-review"><summary>Review today</summary><div>${rows.map((e) => `<p><span>${esc(e.note || kinds[e.kind])} · ${esc(kinds[e.kind])}</span> <b>${money(cashDelta(e))}</b></p>`).join('') || '<p>No entries yet.</p>'}<small>Amounts show cash movements. Credit sales count toward profit before payment. Buying stock reduces cash, while only the cost of items sold reduces profit.</small><button class="textbutton" data-close>${closed ? 'View daily summary' : 'Check daily totals'} →</button></div></details></section>`;
}
export function capacityHelp(s) {
    const d = decision(s);
    if (!d)
        return '';
    const available = operatingCash(s);
    return `<details class="capacity-help"><summary>Why this amount?</summary><p>Starting with ${money(available)} for operations, we allow for payments before sales. ${money(earmarked(s))} set aside for goals is already excluded.</p><p>Lowest expected cash: ${money(d.base.minimum)}. With sales down 20% and stock costs up 15%: ${money(d.stress.minimum)}. We use the lower amount and subtract ${money(s.business.reserve)} for emergencies.</p><button class="glass" data-tab="decisions">Test a different scenario</button></details>`;
}
