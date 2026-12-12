import {
  cash,
  decision,
  earmarked,
  goalBalance,
  goalProjection,
  operatingCash,
  type State,
} from './engine.js';
import { displayDate, esc, money, field, val, warningPanel } from './financial-view.js';
export function allocationPreview(next: State, amount: number) {
  const result = decision(next);
  if (!result) throw Error('Review the forecast before setting money aside.');
  return [
    `Set aside ${money(amount)}?`,
    `Operating cash left: ${money(operatingCash(next))}`,
    `Lowest operating cash over 30 days if business slows: ${money(result.stress.minimum)}`,
    result.warning,
  ]
    .filter(Boolean)
    .join('\n');
}
export const goalsPanel = (s: State, projection: { goalId: string; monthly: number } | null) => {
  const d = decision(s),
    allocated = earmarked(s),
    available = operatingCash(s);
  return `<div class="bottom-grid"><article class="card"><span class="eyebrow">PLAN FOR GROWTH</span><h2>Savings plans</h2><p class="muted">Set money aside in your plan, not in a separate bank account. Earmarks reduce the cash Margin treats as available for operations. Release them if your business needs the money.</p><div class="statline">Recorded cash <b>${money(cash(s))}</b></div><div class="statline">Earmarked for goals <b>${money(allocated)}</b></div><div class="statline">Unallocated operating cash <b>${money(available)}</b></div><div class="statline">Additional estimated surplus <b>${money(d?.surplus ?? null)}</b></div>${warningPanel(d?.warning)}${available < 0 ? '<div class="error">Earmarks exceed recorded cash. Release or reconcile them; do not assume these goals are funded.</div>' : d && !d.affordable ? '<div class="error">Your projected operating cash falls below the reserve in at least one modeled scenario. Consider releasing earmarks before spending.</div>' : ''}<hr><h3>Create a goal</h3><form id="goal-create">${field('Goal name', 'name', '', 'text', 'required maxlength="100"')}${field('Target amount (₦)', 'target', '', 'number', 'required')}<button class="primary">Create goal</button></form></article>${(
    s.goals ?? []
  )
    .map((g) => {
      const balance = goalBalance(s, g.id),
        remaining = g.target - balance,
        max = Math.min(remaining, d?.surplus ?? 0);
      const plan = projection?.goalId === g.id ? goalProjection(s, g.id, projection.monthly) : null;
      return `<article class="card goal-card"><span class="eyebrow">SAVINGS GOAL</span><h2>${esc(g.name)}</h2><strong class="big">${money(balance)}</strong><p class="muted">of ${money(g.target)} target · ${money(remaining)} remaining</p><progress max="${g.target}" value="${balance}" aria-label="Goal allocation progress"></progress><form id="goal-add-${esc(g.id)}" data-target="${esc(g.id)}">${field('Set aside (₦)', 'amount', '', 'number', 'required max="' + val(max) + '"')}<button class="primary" ${max <= 0 ? 'disabled' : ''}>Put money aside</button><small>Estimated additional capacity: ${money(max)}</small></form><form id="goal-release-${esc(g.id)}" data-target="${esc(g.id)}">${field('Release to operating cash (₦)', 'amount', '', 'number', 'required max="' + val(balance) + '"')}<button class="secondary" ${balance <= 0 ? 'disabled' : ''}>Release money set aside</button></form><hr><form id="goal-plan-${esc(g.id)}" data-target="${esc(g.id)}">${field('Hypothetical monthly contribution (₦)', 'monthly', projection?.goalId === g.id ? val(projection.monthly) : '', 'number', 'required')}<button class="secondary">Estimate time to target</button></form>${plan ? `<p><b>${plan.months === null ? 'No completion date at zero contribution' : plan.months === 0 ? 'Target already allocated' : plan.months + ' monthly contribution' + (plan.months === 1 ? '' : 's') + ' to target'}</b></p>` : ''}<small>Illustrative only. Assumes fixed future contributions, no returns or withdrawals. Future contributions must pass the surplus check.</small></article>`;
    })
    .join('')}<article class="card"><h2>Allocation history</h2>${
    (s.allocations ?? [])
      .slice()
      .reverse()
      .map(
        (a) =>
          `<div class="transaction"><div class="txtext"><b>${esc((s.goals ?? []).find((g) => g.id === a.goalId)?.name)}</b><small>${displayDate(a.date)} · ${a.amount > 0 ? 'Earmarked' : 'Released'}</small></div><b>${money(Math.abs(a.amount))}</b></div>`,
      )
      .join('') || '<p class="muted">No virtual allocations yet.</p>'
  }</article></div>`;
};
