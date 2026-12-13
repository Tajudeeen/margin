import test from 'node:test';
import assert from 'node:assert/strict';
import { sample, day, decision, cash, profit } from '../public/modules/engine.js';
import { decisionResults } from '../public/modules/financial-view.js';

// Independent closed-form oracle in kobo. Each row specifies the manually
// rounded downside receipts and total daily outflow, without engine helpers.
const profiles = [
  // name, receipts, stock, expenses, stressed receipts, stressed outflow
  ['usual sales', 1500000, 750000, 200000, 1200000, 1062500],
  ['no sales', 0, 0, 400000, 0, 400000],
  ['one kobo rounding', 101, 51, 20, 80, 79],
  ['falling cash', 500000, 400000, 100000, 400000, 560000],
  ['no daily activity', 0, 0, 0, 0, 0],
];
const calendars = [
  [], [[0, 9000000]], [[3, 4500000], [10, 3500000]],
  [[30, 2500000], [30, 2500000], [31, 20000000]],
];
const proposals = [[0, 0], [12000000, 0], [4000000, 2000000]];
function oracle(bills, spend, receipts, costs) {
  const lows = Array.from({length: 31}, (_, d) =>
    26000000 - spend + Math.max(0, d - 1) * receipts - d * costs -
      bills.filter(([due]) => due <= d).reduce((sum, [, amount]) => sum + amount, 0));
  const first = limit => {
    const index = lows.findIndex(value => value < limit);
    return index < 0 ? null : index;
  };
  return { lows, minimum: Math.min(...lows), firstBreach: first(8000000),
    firstShortage: first(0), closing: lows[30] + receipts };
}

for (const [label, dailyReceipts, dailyStock, dailyExpenses, slow, high] of profiles)
  for (const [index, bills] of calendars.entries())
    for (const [purchase, withdrawal] of proposals)
      test(`30-day validation / ${label} / calendar ${index} / ${purchase} + ${withdrawal} kobo`, () => {
        const s = sample();
        Object.assign(s.business, {dailyReceipts, dailyStock, dailyExpenses});
        s.obligations = bills.map(([offset, amount], i) =>
          ({id: 'bill'+i, date: day(offset), amount, note: 'Scheduled'}));
        const spend = purchase + withdrawal;
        const expected = oracle(bills, spend, dailyReceipts, dailyStock + dailyExpenses);
        const downside = oracle(bills, spend, slow, high);
        const result = decision(s, purchase, withdrawal);
        for (const [actual, reference] of [[result.base, expected], [result.stress, downside]]) {
          assert.deepEqual(actual.points.map(p => p.minimum), reference.lows);
          for (const key of ['minimum','firstBreach','firstShortage','closing'])
            assert.equal(actual[key], reference[key], key);
        }
        const gap = Math.min(expected.minimum, downside.minimum) - 8000000;
        assert.equal(result.affordable, gap >= 0);
        assert.equal(result.surplus, Math.max(0, gap));
      });

test('Ada can reproduce both offers and the exact boundary without changing records', () => {
  const s = sample(), original = structuredClone(s);
  assert.equal(cash(s), 26000000);
  assert.equal(profit(s).profit, 2500000);
  assert.equal(decision(s, 12000000).stress.minimum, 6175000);
  assert.equal(decision(s, 6000000).stress.minimum, 12175000);
  assert.equal(decision(s, 10175000).affordable, true);
  assert.equal(decision(s, 10175001).affordable, false);
  assert.deepEqual(s, original);
});

test('explanations handle unsafe baselines, missing inputs and escaped bill notes', () => {
  const s = sample();
  s.obligations[0].note = '<img src=x>';
  s.obligations[0].amount = 30000000;
  const render = () => decisionResults(s, 500000, 0, 7, 0, 0);
  assert.match(render(), /Even without extra spending/);
  assert.match(render(), /&lt;img src=x&gt;/);
  assert.doesNotMatch(render(), /<img|Reduce the combined/);
  s.business.dailyReceipts = null;
  assert.doesNotMatch(render(), /low-explanation/);
});
