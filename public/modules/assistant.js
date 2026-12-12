import { appendEntries, cash, earmarked, operatingCash, cashDelta, day, decision, forecast, minor, profit, readiness, } from './engine.js';
export const assistantKinds = [
    'sale',
    'creditSale',
    'expense',
    'stock',
    'withdrawal',
    'capital',
    'loan',
    'principal',
    'interest',
];
const allowed = new Set(assistantKinds);
const amountPattern = '(?:₦\\s*|ngn\\s*)?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d{1,2})?\\s*(?:k|m|thousand|million)?';
export function parseAmount(raw) {
    const m = raw
        .trim()
        .toLowerCase()
        .match(/^(?:₦\s*|ngn\s*)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*(k|m|thousand|million)?$/);
    if (!m)
        throw Error('Use a naira amount such as 15000 or 15k.');
    const base = minor(m[1].replace(/,/g, ''));
    const multiplier = m[2] === 'k' || m[2] === 'thousand' ? 1000 : m[2] ? 1000000 : 1;
    const n = base * multiplier;
    if (!Number.isSafeInteger(n) || n <= 0 || n > 99999999999)
        throw Error('Amount outside the supported range.');
    return n;
}
// Intentionally limited grammar: no inference about whether credit is included in sales.
const rules = [
    ['creditSale', '(?:credit sales?|sold on credit|sell on credit|sold goods on credit|sell goods on credit)'],
    ['sale', '(?:cash sales?|cash receipts|sold for cash|sell for cash|received cash sales|sold|sell|sales)'],
    [
        'stock',
        '(?:stock purchases?|bought stock|buy stock|bought goods|buy goods|buy market|bought drinks|buy drinks|restocked|restock)',
    ],
    [
        'expense',
        '(?:operating expenses?|expenses?|spent on expenses|paid rent|paid electricity|paid transport|pay rent|pay light)',
    ],
    ['withdrawal', '(?:owner withdrawal|withdrawal|took home|took money home|carry|carried)'],
    ['capital', '(?:owner contribution|added capital|added my own money)'],
    ['loan', '(?:loan received|received a loan|borrowed)'],
    ['principal', '(?:loan principal repayment|repaid loan principal)'],
    ['interest', '(?:interest expense|paid loan interest)'],
];
export function localDraft(input) {
    if (input.length > 1500 || !input.trim())
        return { rows: [], issues: ['Enter between 1 and 1,500 characters.'] };
    const text = input
        .trim()
        .toLowerCase()
        .replace(/\b(?:i|we)\s+(?=(?:sold|sell|bought|buy|paid|pay|took|carry|carried|borrowed|added|received|restock))/g, '');
    const clauses = text
        .split(/;|\n|,(?!\d)|\s+and\s+/)
        .map((x) => x.trim().replace(/\.$/, ''))
        .filter(Boolean);
    if (clauses.length > 20)
        return { rows: [], issues: ['Use at most 20 separate transactions per draft.'] };
    const rows = [], issues = [];
    for (const raw of clauses) {
        const c = raw.replace(/\s+today$/, '').replace(/\s+go house$/, '');
        let matched = false;
        for (const [kind, pattern] of rules) {
            const m = c.match(new RegExp(`^${pattern}\\s+(${amountPattern})$`, 'i'));
            if (!m)
                continue;
            matched = true;
            try {
                rows.push({ kind, amount: parseAmount(m[1]), note: raw.slice(0, 200) });
            }
            catch (e) {
                issues.push(e.message);
            }
            break;
        }
        if (!matched)
            issues.push(`Not understood: “${raw.slice(0, 180)}”. Use separate explicit amounts, or enter manually. Existing debt repayments must be linked in Records.`);
    }
    if (rows.some((r) => r.kind === 'sale' &&
        !/^(?:cash sales?|cash receipts|sold for cash|sell for cash|received cash sales)\b/.test(r.note)))
        issues.push('Were these sales received in cash or on credit? Rewrite using explicit cash sales and credit sales amounts.');
    return validateDraft({ rows, issues });
}
export function validateDraft(value) {
    if (!value || typeof value !== 'object')
        throw Error('Invalid assistant response.');
    const d = value;
    if (!Array.isArray(d.rows) ||
        d.rows.length > 20 ||
        !Array.isArray(d.issues) ||
        d.issues.length > 25 ||
        d.issues.some((x) => typeof x !== 'string' || !x.trim() || x.length > 500))
        throw Error('Invalid assistant response.');
    return {
        rows: d.rows.map((r) => {
            if (!r ||
                !allowed.has(r.kind) ||
                !Number.isSafeInteger(r.amount) ||
                r.amount <= 0 ||
                r.amount > 99999999999 ||
                typeof r.note !== 'string' ||
                r.note.length > 200 ||
                (r.cost !== undefined &&
                    (!['sale', 'creditSale'].includes(r.kind) ||
                        !Number.isSafeInteger(r.cost) ||
                        r.cost < 0 ||
                        r.cost > 99999999999)))
                throw Error('Invalid transaction draft.');
            return {
                kind: r.kind,
                amount: r.amount,
                note: r.note,
                ...(r.cost === undefined ? {} : { cost: r.cost }),
            };
        }),
        issues: [...d.issues],
    };
}
export function applyDraft(s, d, date, batchId, afterBalanceCheck = false) {
    const checked = validateDraft(d);
    if (checked.issues.length || !checked.rows.length)
        throw Error('Resolve all ambiguities before saving.');
    const entries = checked.rows.map((r, i) => ({ ...r, date, id: `assistant-${batchId}-${i}` }));
    return appendEntries(s, entries, s.closes, afterBalanceCheck);
}
export const draftCashChange = (d) => validateDraft(d).rows.reduce((sum, r) => sum + cashDelta({ ...r, id: 'preview', date: day() }), 0);
const money = (n) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(n / 100);
export function explain(s, topic, amount = 0) {
    const issues = readiness(s), p = profit(s), f = forecast(s), d = decision(s);
    if (topic === 'profit')
        return [
            !p.hasRecords
                ? 'No records for the last seven days.'
                : p.profit === null
                    ? 'Operating profit is unavailable: some sales have no cost of goods sold.'
                    : `Recorded operating profit over the last seven days: ${money(p.profit)} (before interest and tax).`,
            `Recorded sales: ${money(p.revenue)}; operating expenses: ${money(p.expenses)}. Credit sales can raise profit without bringing in cash. Unrecorded activity is not included.`,
        ];
    if (topic === 'cash')
        return [
            `Recorded cash: ${money(cash(s))}; earmarked: ${money(earmarked(s))}; unallocated operating cash: ${money(operatingCash(s))}. This is not the same as profit or spending capacity.`,
            ...(!f
                ? issues.map((x) => x.message)
                : [
                    f.firstShortage === null
                        ? 'No operating cash shortage projected within the next 30 days under expected assumptions.'
                        : `Expected case: operating cash shortage projected on day ${f.firstShortage} (day 0 is today).`,
                ]),
        ];
    if (!d)
        return ['A spending estimate is not available.', ...issues.map((x) => x.message)];
    if (topic === 'surplus')
        return [
            `Estimated surplus under expected and stress cases: ${money(d.surplus)} over 30 days. ${d.warning}`,
            `Minimum protected reserve: ${money(s.business.reserve)}. Virtual goal earmarks of ${money(earmarked(s))} are excluded from operating cash. Stress case: 20% lower receipts and 15% higher stock costs. This is a planning estimate, not a guaranteed safe withdrawal.`,
        ];
    if (topic === 'restock' || topic === 'withdrawal') {
        const result = decision(s, topic === 'restock' ? amount : 0, topic === 'withdrawal' ? amount : 0);
        return [
            `${money(amount)} ${topic === 'restock' ? 'extra restock' : 'withdrawal'}: ${result.affordable ? 'within the modeled reserve in both cases over 30 days' : 'would breach the reserve in at least one case'}. ${result.warning}`,
            `Lowest stressed unallocated cash: ${money(result.stress.minimum)}. Required reserve: ${money(s.business.reserve)}.`,
            `Stress case: ${result.stress.firstBreach === null ? 'no reserve breach projected' : `reserve breach on day ${result.stress.firstBreach}`}. No transaction has been recorded.`,
        ];
    }
    if (topic === 'stress')
        return [
            `Expected minimum cash: ${money(d.base.minimum)}. Stress-case minimum cash: ${money(d.stress.minimum)}.`,
            d.stress.firstShortage === null
                ? 'No operating cash shortage projected under the default 30-day stress case.'
                : `Operating cash shortage projected on day ${d.stress.firstShortage}.`,
            'Stress case assumes 20% lower cash receipts and 15% higher stock costs.',
        ];
    throw Error('Choose a supported question.');
}
// Deliberately narrow question grammar. Unknown questions are not guessed.
export function routeQuestion(raw) {
    const text = raw
        .trim()
        .toLowerCase()
        .replace(/[?!.]+$/, '')
        .replace(/\s+/g, ' ');
    if (!text || text.length > 300)
        return null;
    const topics = [
        [
            'cash',
            /^(how long can my business survive|how long can i keep running|how much cash (do i have|is available)|what is my cash runway|cash runway|how long my business fit last)$/,
        ],
        [
            'profit',
            /^(am i making (a )?profit|what is my profit|how much profit did i make|i dey make profit|profit)$/,
        ],
        [
            'surplus',
            /^(how much can i (put aside|save|take home)|how much money can i (save|put aside|take home)|how much i fit save|available surplus)$/,
        ],
        [
            'stress',
            /^(what if sales fall and costs rise|what if sales drop and supplier prices increase|what happens if sales drop|stress test)$/,
        ],
    ];
    for (const [topic, pattern] of topics)
        if (pattern.test(text))
            return { topic };
    for (const [topic, pattern] of [
        [
            'restock',
            `^(?:can i (?:afford to )?(?:restock(?: with)?|buy stock(?: for)?)|i fit buy market) (${amountPattern})$`,
        ],
        ['withdrawal', `^(?:can i (?:withdraw|take home)|i fit carry) (${amountPattern})(?: go house)?$`],
    ]) {
        const match = text.match(new RegExp(pattern));
        if (match)
            return { topic, amount: parseAmount(match[1]) };
    }
    return null;
}
