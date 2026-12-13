import { commitments, forecast, type State } from './engine.js';
import { spendingReview } from './workflow.js';
export const displayDate = (date: string) =>
  date
    ? new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'None';
export const esc = (x: unknown) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
export const money = (n: number | null) =>
  n === null
    ? 'Not available'
    : new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(
        n / 100,
      );
export const val = (n: number | null) => (n === null ? '' : n / 100);
export const field = (label: string, name: string, value: unknown = '', type = 'number', extra = '') =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${type === 'number' ? `min="0" step="0.01" inputmode="decimal" ${extra.includes('max=') ? '' : 'max="999999999"'}` : ''} ${extra}></label>`;
export const chart = (s: State, horizon: number, drop = 0, rise = 0, purchase = 0, withdraw = 0) => {
  const a = forecast(s, { horizon, purchase, withdraw }),
    b = forecast(s, { horizon, drop, rise, purchase, withdraw });
  if (!a || !b)
    return '<div class="empty">Add forecast assumptions and confirm upcoming commitments in Settings to unlock projections.</div>';
  const all = [...a.points, ...b.points].flatMap((p) => [p.balance, p.minimum]);
  const lo = Math.min(0, ...all, s.business.reserve),
    hi = Math.max(1, ...all, s.business.reserve);
  const tick = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 });
  const x = (i: number) => 78 + (i / horizon) * 504,
    y = (v: number) => 190 - ((v - lo) / (hi - lo)) * 154;
  const line = (ps: typeof a.points, key: 'balance' | 'minimum' = 'balance') =>
    ps.map((p, i) => `${x(i)},${y(p[key])}`).join(' ');
  return `<svg class="chart" viewBox="0 0 620 226" role="img" aria-label="Projected closing cash and stress-case daily low balances"><defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#a9b88c" stop-opacity=".35"/><stop offset="1" stop-color="#a9b88c" stop-opacity="0"/></linearGradient></defs>${[
    0, 1, 2, 3,
  ]
    .map((i) => {
      const v = lo + ((hi - lo) * i) / 3;
      return `<line x1="78" x2="582" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" opacity=".1"/><text x="70" y="${y(v) + 4}" text-anchor="end">${tick.format(v / 100)}</text>`;
    })
    .join(
      '',
    )}<polygon points="78,190 ${line(a.points)} 582,190" fill="url(#fill)"/><line x1="78" x2="582" y1="${y(s.business.reserve)}" y2="${y(s.business.reserve)}" stroke="#c0783c" stroke-dasharray="5 5"/><polyline points="${line(a.points)}" stroke="#46755b" stroke-width="3.5" fill="none" stroke-linejoin="round"/><circle cx="582" cy="${y(a.closing)}" r="5" fill="#46755b" stroke="white" stroke-width="2"/><polyline points="${line(b.points)}" stroke="#7962ad" stroke-width="2.5" fill="none" stroke-dasharray="5 4"/><polyline points="${line(b.points, 'minimum')}" stroke="#b05b36" stroke-width="2" fill="none" stroke-dasharray="2 3"/>${[0, Math.round(horizon / 2), horizon].map((i) => `<text x="${x(i)}" y="214" text-anchor="middle">${i === 0 ? 'Today' : 'Day ' + i}</text>`).join('')}</svg><div class="legend"><span><i class="dot green"></i>Expected</span><span><i class="dot purple"></i>Stress closing</span><span><i class="dot low"></i>Stress daily low</span><span><i class="dot orange"></i>Reserve</span></div><details class="chart-summary"><summary>Read the chart as numbers</summary><div class="statline">Expected closing money <b>${money(a.closing)}</b></div><div class="statline">Lowest expected balance <b>${money(a.minimum)}</b></div><div class="statline">Lowest balance if business slows <b>${money(b.minimum)}</b></div><div class="statline">Emergency money target <b>${money(s.business.reserve)}</b></div></details>`;
};

export const warningPanel = (warning?: string) =>
  warning ? `<p class="error" role="alert">${esc(warning)}</p>` : '';
export function runway(f: ReturnType<typeof forecast>, horizon: number) {
  return f ? (f.firstShortage === null ? `≥ ${horizon} days` : `Day ${f.firstShortage}`) : 'Unknown';
}
// Both outflows are immediate. Removing them shifts every daily low by their sum.
function explainLow(s: State, stress: NonNullable<ReturnType<typeof forecast>>, spend: number) {
  const index = stress.points.findIndex(p => p.minimum === stress.minimum);
  const low = stress.points[index];
  const gap = low.minimum - s.business.reserve;
  const before = gap + spend;
  const bills = commitments(s, stress.points[0].date)
    .filter(o => o.date <= low.date)
    .sort((a, b) => a.date.localeCompare(b.date));
  const when = (i: number) => i === 0 ? 'today' : displayDate(stress.points[i].date);
  const advice = before < 0
    ? 'Even without extra spending, the projected low falls short by ' + money(-before) + '. Review your bills and daily estimates first.'
    : gap < 0
      ? 'Reduce the combined purchase and withdrawal by at least ' + money(-gap) +
        ' to keep the reserve intact. The estimated 30-day limit is ' + money(before) + '.'
      : 'The projected low is ' + money(gap) + ' above your target.';
  return `<section class="low-explanation" aria-label="Reserve calculation">
    <strong>${gap < 0 ? money(-gap) + ' below target' : gap === 0 ? 'Exactly at target' : money(gap) + ' above target'}</strong>
    <p>With 20% lower cash sales and 15% higher stock costs, operating cash reaches its low of ${money(low.minimum)} ${index ? 'on ' : ''}${when(index)}${index ? ' before sales come in' : ''}.</p>
    ${stress.firstBreach !== null && stress.firstBreach !== index ? `<p>First dip below target · ${when(stress.firstBreach)}</p>` : ''}
    ${gap < 0 ? `<p>${advice}</p>` : ''}
    <details><summary>How the low was calculated</summary>
      <div class="statline">Low without extra spending <b>${money(low.minimum + spend)}</b></div>
      <div class="statline">Proposed spending <b>${money(spend)}</b></div>
      <div class="statline">Emergency target <b>${money(s.business.reserve)}</b></div>
      <p>Scheduled payments included through the low</p>
      ${bills.map(o => `<div class="statline"><span>${esc(o.note || 'Payment')} · ${displayDate(o.date)}</span><b>${money(o.amount)}</b></div>`).join('') || '<p>None scheduled.</p>'}
      <p>Daily stock and expenses come out before daily receipts. The forecast assumes no extra sales from the purchase.</p>
    </details></section>`;
}

export const decisionResults = (
  s: State,
  purchase: number,
  withdraw: number,
  horizon: number,
  drop: number,
  rise: number,
) => {
  const b = s.business;
  return `<h2>Standard 30-day check</h2>${(() => {
    const r = spendingReview(s, purchase, withdraw, horizon, drop, rise),
      std = r.standard,
      a = r.exploratory.expected,
      z = r.exploratory.stress;
    return std && a && z
      ? `<div class="decision-result ${!purchase && !withdraw && std.affordable && !std.warning ? 'baseline' : std.affordable && !std.warning ? 'safe' : 'risk'}"><b>${!purchase && !withdraw ? 'Your outlook before extra spending' : std.affordable ? 'Within your estimated spending limit' : 'Would go below your emergency money'}</b>${warningPanel(std.warning)}<p>${!purchase && !withdraw ? (std.affordable ? 'Enter an amount to see how it changes your cash and emergency money.' : 'Your current plan already dips below your emergency money. Review upcoming payments.') : std.affordable ? 'Your emergency money stays intact for 30 days, even if business slows.' : 'You may dip into emergency money. Try a smaller amount or review upcoming payments.'} This is an estimate, not a guarantee.</p></div>${explainLow(s, std.stress, purchase + withdraw)}<div class="statline">How much more you could spend <b>${money(std.surplus)}</b></div><div class="statline">Total cash after spending <b>${money(r.immediateCash)}</b></div><div class="statline">Money set aside <b>${money(r.earmarked)}</b></div><div class="statline">Money left to run the business before bills <b>${money(r.availableCash)}</b></div><div class="statline">Emergency money target <b>${money(b.reserve)}</b></div><div class="statline">Lowest cash if business slows <b>${money(std.stress.minimum)}</b></div><details class="exploratory-results"><summary>Explore other forecast periods and scenarios</summary><div class="sectionhead"><h3>${horizon}-day decision result</h3><div class="seg" aria-label="Forecast period">${[7, 30, 90].map((n) => `<button data-horizon="${n}" class="${horizon === n ? 'selected' : ''}" aria-pressed="${horizon === n}">${n}D</button>`).join('')}</div></div><p class="muted">Exploratory result only: ${a.firstBreach === null && z.firstBreach === null ? 'the chosen scenario stays above emergency money' : 'the chosen scenario falls below emergency money'}. This does not override the standard check.</p><div class="statline">Lowest cash available if business slows <b>${money(z.minimum)}</b></div><div class="statline">Emergency money falls below target <b>${z.firstBreach === null ? 'Not projected' : 'Day ' + z.firstBreach}</b></div><div class="statline">Business runs out of money <b>${z.firstShortage === null ? 'Not projected' : 'Day ' + z.firstShortage}</b></div>${chart(s, horizon, drop, rise, purchase, withdraw)}</details>`
      : '<p>Complete the steps below before checking affordability.</p>';
  })()}`;
};
