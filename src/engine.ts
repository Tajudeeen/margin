export type Kind =
  | 'sale'
  | 'creditSale'
  | 'collection'
  | 'expense'
  | 'stock'
  | 'creditStock'
  | 'supplierPayment'
  | 'withdrawal'
  | 'capital'
  | 'loan'
  | 'principal'
  | 'interest'
  | 'adjustment';
export type Entry = {
  id: string;
  date: string;
  kind: Kind;
  amount: number;
  cost?: number;
  note: string;
  linkId?: string;
  dueDate?: string;
  closeId?: string;
};
export type Obligation = { id: string; date: string; amount: number; note: string };
export type Business = {
  name: string;
  currency: string;
  openingCash: number;
  openingDate: string;
  reserve: number;
  reserveReviewed?: boolean;
  dailyReceipts: number | null;
  dailyStock: number | null;
  dailyExpenses: number | null;
  obligationsComplete: boolean;
  balanceCheckedOn?: string;
  balanceCheckedAt?: string;
  balanceReviewRequired?: boolean;
};
export type State = {
  version: 1;
  business: Business;
  entries: Entry[];
  obligations: Obligation[];
  demo: boolean;
  closes?: DailyClose[];
  corrections?: Correction[];
  goals?: SavingsGoal[];
  allocations?: Allocation[];
};
export type SavingsGoal = { id: string; name: string; target: number; created: string };
export type Allocation = { id: string; goalId: string; date: string; amount: number };
export type Correction = { id: string; at: string; reason: string; before: Entry; after: Entry | null };
export type DailyClose = {
  id: string;
  date: string;
  cashSales: number;
  creditSales: number;
  stock: number;
  expenses: number;
  withdrawal: number;
  cost: number | null;
};
export const kinds: Record<Kind, string> = {
  sale: 'Cash sale',
  creditSale: 'Credit sale',
  collection: 'Customer repayment',
  expense: 'Operating expense',
  stock: 'Stock purchase',
  creditStock: 'Stock bought on credit',
  supplierPayment: 'Supplier payment',
  withdrawal: 'Owner withdrawal',
  capital: 'Owner contribution',
  loan: 'Loan received',
  principal: 'Loan principal repayment',
  interest: 'Interest expense',
  adjustment: 'Cash reconciliation',
};
const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const day = (offset = 0, base = localDate()) => {
  const d = new Date(base + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
export const minor = (v: string | number) => {
  const s = String(v).trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s))
    throw Error('Enter a non-negative amount with up to 2 decimal places.');
  const [a, b = ''] = s.split('.');
  return Number(a) * 100 + Number(b.padEnd(2, '0'));
};
const plus = new Set<Kind>(['sale', 'collection', 'capital', 'loan']);
const minus = new Set<Kind>(['expense', 'stock', 'supplierPayment', 'withdrawal', 'principal', 'interest']);
export const cashDelta = (e: Entry) =>
  plus.has(e.kind) ? e.amount : minus.has(e.kind) ? -e.amount : e.kind === 'adjustment' ? e.amount : 0;
export const cash = (s: State, asOf = day()) =>
  s.business.openingCash +
  s.entries
    .filter((e) => e.date >= s.business.openingDate && e.date <= asOf)
    .reduce((a, e) => a + cashDelta(e), 0);
// Earmarks are a virtual restriction on cash, not a bank transfer or an expense.
export const goalBalance = (s: State, id: string, asOf = day()) =>
  (s.allocations ?? [])
    .filter((a) => a.goalId === id && a.date <= asOf)
    .reduce((sum, a) => sum + a.amount, 0);
export const earmarked = (s: State, asOf = day()) =>
  (s.allocations ?? []).filter((a) => a.date <= asOf).reduce((sum, a) => sum + a.amount, 0);
export const operatingCash = (s: State, asOf = day()) => cash(s, asOf) - earmarked(s, asOf);
export function createGoal(s: State, goal: SavingsGoal): State {
  return validateState({ ...s, goals: [...(s.goals ?? []), goal] });
}
export function allocate(s: State, goalId: string, amount: number, id: string): State {
  const goal = (s.goals ?? []).find((g) => g.id === goalId);
  if (!goal || !validMoney(amount, true) || !amount) throw Error('Choose a goal and enter a nonzero amount.');
  const balance = goalBalance(s, goalId);
  if (amount < 0 && -amount > balance) throw Error('Cannot release more than this goal contains.');
  if (amount > 0) {
    const d = decision(s);
    if (!d) throw Error('Complete forecast inputs and reconcile before setting money aside.');
    if (amount > goal.target - balance) throw Error('Amount exceeds the remaining goal target.');
    if (amount > d.surplus) throw Error('Amount exceeds the estimated reserve-protected surplus.');
  }
  return validateState({
    ...s,
    allocations: [...(s.allocations ?? []), { id, goalId, date: day(), amount }],
  });
}
export function goalProjection(s: State, goalId: string, monthly: number) {
  const goal = (s.goals ?? []).find((g) => g.id === goalId);
  if (!goal || !validMoney(monthly)) throw Error('Invalid goal or monthly contribution.');
  const balance = goalBalance(s, goalId),
    remaining = goal.target - balance;
  return {
    balance,
    remaining,
    months: remaining === 0 ? 0 : monthly === 0 ? null : Math.ceil(remaining / monthly),
  };
}
export function profit(s: State, from = day(-6), to = day()) {
  const e = s.entries.filter((x) => x.date >= from && x.date <= to);
  const sales = e.filter((x) => x.kind === 'sale' || x.kind === 'creditSale');
  const revenue = sales.reduce((a, x) => a + x.amount, 0);
  const expenses = e.filter((x) => x.kind === 'expense').reduce((a, x) => a + x.amount, 0);
  const complete = sales.every((x) => x.cost !== undefined);
  const cogs = sales.reduce((a, x) => a + (x.cost ?? 0), 0);
  return {
    revenue,
    expenses,
    cogs: complete ? cogs : null,
    profit: complete ? revenue - cogs - expenses : null,
    hasRecords: e.length > 0 || (s.closes ?? []).some((c) => c.date >= from && c.date <= to),
  };
}
export function debts(s: State, asOf = day()) {
  const payments = new Map<string, number>();
  for (const p of s.entries) {
    if (p.linkId && p.date <= asOf && (p.kind === 'collection' || p.kind === 'supplierPayment')) {
      const key = p.kind + ':' + p.linkId;
      payments.set(key, (payments.get(key) ?? 0) + p.amount);
    }
  }
  return s.entries
    .filter((e) => (e.kind === 'creditSale' || e.kind === 'creditStock') && e.date <= asOf)
    .map((e) => {
      const kind = e.kind === 'creditSale' ? 'collection' : 'supplierPayment';
      const paid = payments.get(kind + ':' + e.id) ?? 0;
      return { ...e, paid, remaining: e.amount - paid };
    });
}
export function commitments(s: State, today = day()): Obligation[] {
  return [
    ...s.obligations,
    ...debts(s, today)
      .filter((e) => e.kind === 'creditStock' && e.remaining > 0)
      .map((e) => ({
        id: e.id,
        date: e.dueDate ?? '',
        amount: e.remaining,
        note: e.note || 'Supplier credit',
      })),
  ];
}
// New historical cash activity may already be included in a counted balance.
// Require another reconciliation rather than treating that balance as current.
export function appendEntries(
  s: State,
  entries: Entry[],
  closes = s.closes,
  afterBalanceCheck = false,
): State {
  const business = { ...s.business };
  if (
    business.balanceCheckedOn &&
    entries.some(
      (e) =>
        cashDelta(e) !== 0 &&
        (e.date < business.balanceCheckedOn! || (e.date === business.balanceCheckedOn && !afterBalanceCheck)),
    )
  )
    business.balanceReviewRequired = true;
  // A newly recorded loan is cash, but its repayment schedule must be reviewed.
  if (entries.some((e) => e.kind === 'loan')) business.obligationsComplete = false;
  return validateState({
    ...s,
    business,
    entries: [...s.entries, ...entries],
    ...(closes === undefined ? {} : { closes }),
  });
}
export function recordClose(s: State, c: DailyClose): State {
  if ((s.closes ?? []).some((x) => x.date === c.date)) throw Error('This day is already closed.');
  if (
    s.entries.some(
      (e) => e.date === c.date && ['sale', 'creditSale', 'stock', 'expense', 'withdrawal'].includes(e.kind),
    )
  )
    throw Error(
      'This date already has individual records. Use those records instead of duplicating a daily summary.',
    );
  if (c.cost !== null && (!validMoney(c.cost) || (c.cashSales + c.creditSales === 0 && c.cost !== 0)))
    throw Error('Invalid cost of goods sold.');
  const rows: Entry[] = [];
  const add = (kind: Kind, amount: number, cost?: number) => {
    if (amount)
      rows.push({
        id: c.id + '-' + kind,
        date: c.date,
        kind,
        amount,
        note: 'Daily close',
        closeId: c.id,
        ...(cost === undefined ? {} : { cost }),
      });
  };
  const total = c.cashSales + c.creditSales;
  const cc =
    c.cost === null || !total ? undefined : Number((BigInt(c.cost) * BigInt(c.cashSales)) / BigInt(total));
  add('sale', c.cashSales, cc);
  add('creditSale', c.creditSales, c.cost === null ? undefined : c.cost - (cc ?? 0));
  add('stock', c.stock);
  add('expense', c.expenses);
  add('withdrawal', c.withdrawal);
  const next = appendEntries(s, rows, [...(s.closes ?? []), c]);
  // A same-day aggregate may include cash already counted at setup or reconciliation.
  // Individual new transactions can still be recorded after a balance check.
  if (!s.demo && s.business.balanceCheckedOn === c.date && rows.some((e) => cashDelta(e) !== 0))
    next.business.balanceReviewRequired = true;
  return next;
}
// Keep IDs stable so collections continue to reference the same credit sale.
export function reopenClose(s: State, id: string): State {
  if (!s.closes?.some((c) => c.id === id)) throw Error('Daily summary no longer exists.');
  const entries = s.entries.map((e) => {
    if (e.closeId !== id) return e;
    const { closeId, ...individual } = e;
    return individual;
  });
  return validateState({
    ...s,
    entries,
    closes: s.closes.filter((c) => c.id !== id),
    business: { ...s.business, balanceReviewRequired: true },
  });
}
export function historyAssumptions(s: State, today = day()) {
  const dates = Array.from({ length: 7 }, (_, i) => day(i - 7, today));
  const rows = dates.map((d) => (s.closes ?? []).find((c) => c.date === d));
  if (rows.some((c) => !c)) return null;
  const r = rows as DailyClose[];
  return {
    dailyReceipts: Math.floor(r.reduce((a, c) => a + c.cashSales, 0) / 7),
    dailyStock: Math.ceil(r.reduce((a, c) => a + c.stock, 0) / 7),
    dailyExpenses: Math.ceil(r.reduce((a, c) => a + c.expenses, 0) / 7),
  };
}
export type ReadinessIssue = { code: string; message: string };
export function readiness(s: State, today = day()): ReadinessIssue[] {
  return checkReadiness(s, today, commitments(s, today));
}
function checkReadiness(s: State, today: string, scheduled: Obligation[]): ReadinessIssue[] {
  const b = s.business,
    issues: ReadinessIssue[] = [];
  const add = (code: string, message: string) => issues.push({ code, message });
  if (b.reserveReviewed === false) add('reserve', 'Choose how much emergency money to keep aside.');
  if (b.dailyReceipts === null) add('receipts', 'Enter estimated daily cash sales receipts.');
  if (b.dailyStock === null) add('stock', 'Enter estimated daily stock purchases.');
  if (b.dailyExpenses === null) add('expenses', 'Enter estimated daily cash expenses.');
  if (!b.obligationsComplete)
    add('commitments', 'Review upcoming payments and confirm the list is complete.');

  if (scheduled.some((o) => !o.date)) add('missing_due', 'Set a due date for outstanding supplier credit.');
  if (scheduled.some((o) => o.date && o.date < today))
    add('overdue', 'Resolve overdue payments before making a spending decision.');
  if (
    s.entries.some((e) => e.date <= today && e.kind === 'supplierPayment' && !e.linkId) &&
    debts(s, today).some((e) => e.kind === 'creditStock' && e.remaining > 0)
  )
    add('unlinked', 'Link old supplier payments to their original credit records.');
  if (!s.demo && b.balanceCheckedOn === undefined)
    add('unconfirmed_balance', 'Confirm your actual cash and bank balance before making spending decisions.');
  if (b.balanceReviewRequired)
    add(
      'review_balance',
      'Records changed after the balance check. Count your actual cash and bank balance again.',
    );
  if (b.balanceCheckedOn !== undefined && b.balanceCheckedOn < day(-2, today))
    add('stale_balance', 'Confirm your actual cash and bank balance again.');
  return issues;
}
export function reconcile(s: State, actual: number, id: string, reason: string, today = day()): State {
  if (
    !validMoney(actual) ||
    !reason.trim() ||
    reason.length > 175 ||
    !validDate(today) ||
    today < s.business.openingDate ||
    today > day()
  )
    throw Error('Enter an actual balance and a short reconciliation reason.');
  const delta = actual - cash(s, today);
  return validateState({
    ...s,
    business: {
      ...s.business,
      balanceCheckedOn: today,
      balanceCheckedAt: new Date().toISOString(),
      balanceReviewRequired: today !== day() && !!s.business.balanceReviewRequired,
    },
    entries: delta
      ? [
          ...s.entries,
          { id, date: today, kind: 'adjustment', amount: delta, note: 'Balance check: ' + reason.trim() },
        ]
      : s.entries,
  });
}
export function correctRecord(s: State, id: string, replacement: Entry | null, reason: string): State {
  const before = s.entries.find((e) => e.id === id);
  if (!before || before.closeId || before.kind === 'adjustment' || !reason.trim() || reason.length > 175)
    throw Error('Choose an individual record and enter a correction reason.');
  if (replacement && (replacement.id !== id || replacement.closeId || replacement.kind === 'adjustment'))
    throw Error('Invalid correction.');
  if (before.linkId && replacement && !replacement.linkId)
    throw Error('Keep the repayment linked or select the correct credit record.');
  const entries = s.entries.filter((e) => e.id !== id);
  if (replacement) entries.push(replacement);
  // Changing a cash-affecting record invalidates the previous balance check.
  // Corrections to an outflow may reverse payment of a scheduled commitment;
  // the removed commitment cannot be reconstructed automatically. Require review.
  const affectsCommitments = (e: Entry | null) =>
    e !== null && ['loan', 'expense', 'stock', 'supplierPayment', 'principal', 'interest'].includes(e.kind);
  const business = {
    ...s.business,
    balanceReviewRequired: true,
    obligationsComplete:
      affectsCommitments(before) || affectsCommitments(replacement) ? false : s.business.obligationsComplete,
  };
  return validateState({
    ...s,
    business,
    entries,
    corrections: [
      ...(s.corrections ?? []),
      { id, at: day(), reason: reason.trim(), before, after: replacement },
    ],
  });
}
type Scenario = { horizon?: number; drop?: number; rise?: number; purchase?: number; withdraw?: number };
export function forecast(s: State, options: Scenario = {}, today = day()) {
  const scheduled = commitments(s, today);
  if (checkReadiness(s, today, scheduled).length) return null;
  return project(s, today, scheduled, options);
}
function project(
  s: State,
  today: string,
  scheduled: Obligation[],
  { horizon = 30, drop = 0, rise = 0, purchase = 0, withdraw = 0 }: Scenario,
) {
  const b = s.business;

  const start = operatingCash(s, today);

  if (
    !Number.isInteger(horizon) ||
    horizon < 1 ||
    horizon > 90 ||
    ![drop, rise].every((v) => Number.isInteger(v) && v >= 0 && v <= 100) ||
    ![purchase, withdraw].every((v) => validMoney(v))
  )
    throw Error('Invalid simulation inputs.');
  const receipts = Math.floor((b.dailyReceipts! * (100 - drop)) / 100),
    stock = Math.ceil((b.dailyStock! * (100 + rise)) / 100);
  const expense = b.dailyExpenses!;
  const dueByDate = new Map<string, number>();
  for (const o of scheduled) dueByDate.set(o.date, (dueByDate.get(o.date) ?? 0) + o.amount);
  let balance = start - purchase - withdraw;
  let minimum = balance;
  let firstShortage: number | null = balance < 0 ? 0 : null;
  let firstBreach: number | null = balance < b.reserve ? 0 : null;
  const points = [{ date: today, balance, minimum: balance }];
  const due = dueByDate.get(today) ?? 0;
  balance -= due;
  minimum = Math.min(minimum, balance);
  if (balance < 0 && firstShortage === null) firstShortage = 0;
  if (balance < b.reserve && firstBreach === null) firstBreach = 0;
  points[0].balance = balance;
  points[0].minimum = minimum;
  for (let i = 1; i <= horizon; i++) {
    const date = day(i, today);
    const due = dueByDate.get(date) ?? 0; // conservative ordering: pay before receiving daily sales
    balance -= stock + expense + due;
    minimum = Math.min(minimum, balance);
    if (balance < 0 && firstShortage === null) firstShortage = i;
    if (balance < b.reserve && firstBreach === null) firstBreach = i;
    const dailyMinimum = balance;
    balance += receipts;
    points.push({ date, balance, minimum: dailyMinimum });
  }
  return {
    start,
    points,
    minimum,
    firstShortage,
    firstBreach,
    closing: balance,
    surplus: Math.max(0, minimum - b.reserve),
  };
}
export const decision = (s: State, purchase = 0, withdraw = 0) => {
  const today = day();
  const scheduled = commitments(s, today);
  if (checkReadiness(s, today, scheduled).length) return null;
  const run = (options: Scenario) => project(s, today, scheduled, options);
  const base = run({ purchase, withdraw }),
    stress = run({ drop: 20, rise: 15, purchase, withdraw });

  const affordable = base.firstBreach === null && stress.firstBreach === null;
  let warning = '';
  if (affordable) {
    const downside = run({ purchase, withdraw, horizon: 90, drop: 20, rise: 15 });
    const expected = run({ purchase, withdraw, horizon: 90 });
    const risks = [expected, downside].flatMap((f, i) => {
      const scenario = i === 0 ? 'under expected conditions' : 'if business slows';
      const events = [];
      if (f.firstBreach !== null && f.firstBreach !== f.firstShortage)
        events.push({
          day: f.firstBreach,
          text: 'Cash may fall below your reserve on day ' + f.firstBreach + ' ' + scenario + '.',
        });
      if (f.firstShortage !== null)
        events.push({
          day: f.firstShortage,
          text: 'Cash may go negative on day ' + f.firstShortage + ' ' + scenario + '.',
        });
      return events;
    });
    warning = risks
      .sort((a, b) => a.day - b.day)
      .map((r) => r.text)
      .join(' ');
    if (scheduled.some((o) => o.date > day(90, today)))
      warning +=
        (warning ? ' ' : '') + 'Scheduled payments beyond day 90 are excluded. Review them before spending.';
  }
  return { base, stress, warning, surplus: Math.min(base.surplus, stress.surplus), affordable };
};
export function empty(): State {
  return {
    version: 1,
    business: {
      name: 'My business',
      currency: 'NGN',
      openingCash: 0,
      openingDate: day(),
      reserve: 0,
      dailyReceipts: null,
      dailyStock: null,
      dailyExpenses: null,
      obligationsComplete: false,
    },
    entries: [],
    obligations: [],
    demo: false,
  };
}
export function sample(): State {
  const s = empty();
  s.demo = true;
  s.business = {
    name: "Ada's Provision Store",
    currency: 'NGN',
    openingCash: 22500000,
    openingDate: day(-6),
    reserve: 8000000,
    dailyReceipts: 1500000,
    dailyStock: 750000,
    dailyExpenses: 200000,
    obligationsComplete: true,
  };
  s.entries = [
    { id: 'a', date: day(-4), kind: 'sale', amount: 6500000, cost: 4200000, note: 'Weekend sales' },
    { id: 'b', date: day(-3), kind: 'stock', amount: 4500000, note: 'Drinks and provisions' },
    { id: 'c', date: day(-2), kind: 'sale', amount: 3000000, cost: 1800000, note: 'Cash sales' },
    { id: 'd', date: day(-1), kind: 'expense', amount: 1000000, note: 'Transport and electricity' },
    { id: 'e', date: day(-1), kind: 'withdrawal', amount: 500000, note: 'Owner withdrawal' },
  ];
  s.obligations = [
    { id: 'f', date: day(3), amount: 4500000, note: 'Supplier payment' },
    { id: 'g', date: day(10), amount: 3500000, note: 'Shop rent' },
  ];
  return s;
}
const validMoney = (x: unknown, signed = false) =>
  typeof x === 'number' && Number.isSafeInteger(x) && Math.abs(x) <= 99999999999 && (signed || x >= 0);
const validDate = (x: unknown) =>
  typeof x === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  !isNaN(Date.parse(x)) &&
  new Date(x).toISOString().slice(0, 10) === x;
export function validateState(x: unknown): State {
  const s = x as State;
  const b = s?.business;
  if (
    s?.version !== 1 ||
    !b ||
    typeof b.name !== 'string' ||
    !b.name.trim() ||
    b.name.length > 100 ||
    b.currency !== 'NGN' ||
    !validDate(b.openingDate) ||
    b.openingDate > day() ||
    !validMoney(b.openingCash, true) ||
    !validMoney(b.reserve) ||
    (b.reserveReviewed !== undefined && typeof b.reserveReviewed !== 'boolean') ||
    ![b.dailyReceipts, b.dailyStock, b.dailyExpenses].every((v) => v === null || validMoney(v)) ||
    (b.balanceCheckedOn !== undefined && (!validDate(b.balanceCheckedOn) || b.balanceCheckedOn > day())) ||
    (b.balanceCheckedAt !== undefined &&
      (typeof b.balanceCheckedAt !== 'string' ||
        !Number.isFinite(Date.parse(b.balanceCheckedAt)) ||
        new Date(b.balanceCheckedAt).toISOString() !== b.balanceCheckedAt ||
        b.balanceCheckedOn === undefined)) ||
    (b.balanceReviewRequired !== undefined && typeof b.balanceReviewRequired !== 'boolean') ||
    typeof b.obligationsComplete !== 'boolean' ||
    typeof s.demo !== 'boolean' ||
    !Array.isArray(s.entries) ||
    !Array.isArray(s.obligations) ||
    s.entries.length > 10000 ||
    s.obligations.length > 10000
  )
    throw Error('Invalid business backup.');
  const ids = new Set<string>();
  for (const e of s.entries) {
    if (
      !e ||
      typeof e.id !== 'string' ||
      !e.id ||
      ids.has(e.id) ||
      !Object.hasOwn(kinds, e.kind) ||
      !validDate(e.date) ||
      e.date < b.openingDate ||
      e.date > day() ||
      !validMoney(e.amount, e.kind === 'adjustment') ||
      e.amount === 0 ||
      !(e.cost === undefined || validMoney(e.cost)) ||
      typeof e.note !== 'string' ||
      e.note.length > 200
    )
      throw Error('Invalid or duplicate record.');
    ids.add(e.id);
  }
  for (const o of s.obligations) {
    if (
      !o ||
      typeof o.id !== 'string' ||
      !o.id ||
      ids.has(o.id) ||
      !validDate(o.date) ||
      !validMoney(o.amount) ||
      o.amount === 0 ||
      typeof o.note !== 'string' ||
      o.note.length > 200
    )
      throw Error('Invalid or duplicate commitment.');
    ids.add(o.id);
  }
  const linked = new Map<string, number>();
  for (const e of s.entries) {
    if (
      e.dueDate !== undefined &&
      (!['creditStock', 'creditSale'].includes(e.kind) || !validDate(e.dueDate) || e.dueDate < e.date)
    )
      throw Error('Invalid credit due date.');
    if (e.linkId !== undefined) {
      const target = s.entries.find((t) => t.id === e.linkId);
      if (
        !target ||
        !(
          (e.kind === 'collection' && target.kind === 'creditSale') ||
          (e.kind === 'supplierPayment' && target.kind === 'creditStock')
        ) ||
        e.date < target.date
      )
        throw Error('Invalid linked repayment.');
      const amount = (linked.get(target.id) ?? 0) + e.amount;
      if (amount > target.amount) throw Error('Repayment exceeds outstanding debt.');
      linked.set(target.id, amount);
    }
  }
  if (s.closes !== undefined && (!Array.isArray(s.closes) || s.closes.length > 10000))
    throw Error('Invalid daily closes.');
  const dates = new Set<string>(),
    closeIds = new Set<string>();
  for (const c of s.closes ?? []) {
    if (
      !c ||
      typeof c.id !== 'string' ||
      !c.id ||
      closeIds.has(c.id) ||
      !validDate(c.date) ||
      c.date < b.openingDate ||
      c.date > day() ||
      dates.has(c.date) ||
      ![c.cashSales, c.creditSales, c.stock, c.expenses, c.withdrawal].every((v) => validMoney(v)) ||
      !(c.cost === null || validMoney(c.cost)) ||
      (c.cashSales + c.creditSales === 0 && c.cost !== null && c.cost !== 0)
    )
      throw Error('Invalid daily close.');
    dates.add(c.date);
    closeIds.add(c.id);
    const rows = s.entries.filter((e) => e.closeId === c.id);
    const expected: [Kind, number][] = [
      ['sale', c.cashSales],
      ['creditSale', c.creditSales],
      ['stock', c.stock],
      ['expense', c.expenses],
      ['withdrawal', c.withdrawal],
    ];
    if (
      rows.length !== expected.filter(([, v]) => v > 0).length ||
      expected.some(
        ([k, v]) =>
          rows.filter((e) => e.kind === k && e.date === c.date && e.amount === v).length !== (v > 0 ? 1 : 0),
      ) ||
      s.entries.some((e) => e.date === c.date && expected.some(([k]) => k === e.kind) && e.closeId !== c.id)
    )
      throw Error('Daily close does not match its records.');
    const sales = rows.filter((e) => e.kind === 'sale' || e.kind === 'creditSale');
    if (
      c.cost === null
        ? sales.some((e) => e.cost !== undefined)
        : sales.some((e) => e.cost === undefined) || sales.reduce((a, e) => a + (e.cost ?? 0), 0) !== c.cost
    )
      throw Error('Daily close cost mismatch.');
  }
  if (s.entries.some((e) => e.closeId !== undefined && !closeIds.has(e.closeId)))
    throw Error('Orphan daily close record.');
  if (
    s.corrections !== undefined &&
    (!Array.isArray(s.corrections) ||
      s.corrections.length > 10000 ||
      s.corrections.some(
        (c) =>
          !c ||
          typeof c.id !== 'string' ||
          !validDate(c.at) ||
          c.at > day() ||
          typeof c.reason !== 'string' ||
          !c.reason.trim() ||
          c.reason.length > 175 ||
          !auditEntry(c.before, c.id) ||
          (c.after !== null && !auditEntry(c.after, c.id)),
      ))
  )
    throw Error('Invalid correction history.');
  validateGoals(s, ids);
  return s;
}

function auditEntry(e: Entry, id: string) {
  return (
    !!e &&
    e.id === id &&
    Object.hasOwn(kinds, e.kind) &&
    validDate(e.date) &&
    validMoney(e.amount, e.kind === 'adjustment') &&
    e.amount !== 0 &&
    typeof e.note === 'string' &&
    e.note.length <= 200 &&
    (e.cost === undefined || validMoney(e.cost))
  );
}

function validateGoals(s: State, ids: Set<string>) {
  const goals = s.goals ?? [],
    moves = s.allocations ?? [];
  if (
    (s.goals !== undefined && !Array.isArray(s.goals)) ||
    (s.allocations !== undefined && !Array.isArray(s.allocations)) ||
    goals.length > 100 ||
    moves.length > 10000
  )
    throw Error('Invalid savings records.');
  const map = new Map<string, SavingsGoal>(),
    balances = new Map<string, number>();
  for (const g of goals) {
    if (
      !g ||
      typeof g.id !== 'string' ||
      !g.id ||
      ids.has(g.id) ||
      typeof g.name !== 'string' ||
      !g.name.trim() ||
      g.name.length > 100 ||
      !validMoney(g.target) ||
      g.target === 0 ||
      !validDate(g.created) ||
      g.created < s.business.openingDate ||
      g.created > day()
    )
      throw Error('Invalid or duplicate savings goal.');
    ids.add(g.id);
    map.set(g.id, g);
  }
  let last = '';
  for (const a of moves) {
    const g = a && map.get(a.goalId);
    if (
      !g ||
      typeof a.id !== 'string' ||
      !a.id ||
      ids.has(a.id) ||
      !validDate(a.date) ||
      a.date < g.created ||
      a.date > day() ||
      a.date < last ||
      !validMoney(a.amount, true) ||
      a.amount === 0
    )
      throw Error('Invalid savings allocation.');
    const total = (balances.get(g.id) ?? 0) + a.amount;
    if (total < 0 || total > g.target) throw Error('Savings allocation exceeds goal bounds.');
    balances.set(g.id, total);
    ids.add(a.id);
    last = a.date;
  }
  // An existing earmark can become underfunded after a real expense. Preserve it, surface risk, and let owners release it.
}
