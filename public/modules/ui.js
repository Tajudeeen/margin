import { quickSheet, quickLabels, quickEntry, completedEntries, undoEntries, guide, finishGuide, paymentRow, todayPanel, capacityHelp, } from './daily.js';
import { debtPanel, closePanel } from './records-view.js';
import { BACKUP_FILE_LIMIT, encodeBackup, encodeEncryptedBackup, decodeBackupFile, backupSummary, prepareRestoredState, } from './backup.js';
import { report, reportCsv } from './reports.js';
import { assistantKinds, localDraft, validateDraft, applyDraft, draftCashChange, explain, routeQuestion, } from './assistant.js';
import { appendEntries, cashDelta, cash, earmarked, operatingCash, createGoal, allocate, goalProjection, profit, forecast, decision, day, minor, kinds, empty, sample, debts, commitments, recordClose, reopenClose, readiness, reconcile, correctRecord, } from './engine.js';
import { WorkspaceConflict } from './storage.js';
import { allocationPreview, goalsPanel } from './savings-view.js';
import { WorkspaceStore } from './workspace.js';
import { recordPayment, paymentTarget, suggestActivity, paymentKinds } from './workflow.js';
import { DraftGuard } from './draft-guard.js';
import { displayDate, esc, money, val, field, chart, decisionResults, warningPanel, runway, } from './financial-view.js';
const id = () => crypto.randomUUID();
const icons = {
    assistant: '<path d="M4 4h16v12H9l-5 4zM8 8h8M8 12h5"/>',
    home: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    records: '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6M9 12h6"/>',
    decisions: '<path d="M4 19V5M4 19h16M8 15l4-5 3 2 5-7"/>',
    reserves: '<path d="M12 3 3 7v5c0 5 5 8 9 10 4-2 9-5 9-10V7zM9 12l2 2 4-4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="m12 2 2 3 3 1 4 1-1 4 1 3-3 2-1 4-4-1-3 1-2-3-4-1 1-4-1-3 3-2 1-4z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    arrow: '<path d="M7 17 17 7M7 7h10v10"/>',
    down: '<path d="M17 7 7 17M7 7v10h10"/>',
    wallet: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M21 10h-6v4h6"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
};
const icon = (n) => `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n] ?? icons.arrow}</svg>`;
const sections = [
    ['home', 'Overview'],
    ['records', 'Records'],
    ['decisions', 'Decisions'],
    ['reserves', 'Savings'],
    ['assistant', 'Assistant'],
    ['settings', 'Settings'],
];
export function mount(root) {
    let s = empty(), initialized = false, tab = 'home', horizon = 30, drop = 20, rise = 15, purchase = 0, withdraw = 0, editing = null, disposed = false, busy = false, onboarding = false, storageBlocked = false;
    let error = '', notice = '', questionText = '';
    let recordQuery = '', recordKind = 'all', recordPage = 0, reportFrom = '', reportTo = '';
    let projection = null;
    let draft = null, assistantText = '', draftDate = day(), draftId = '', answer = [], question = 'cash', questionAmount = '', draftOrigin = 'Local';
    let restoreDraft = null;
    const workspace = new WorkspaceStore();
    let dirty = false;
    const draftGuard = new DraftGuard();
    let lastActivity = Date.now();
    let lockMessage = '';
    const backupKey = 'margin:last-backup-request';
    const backupDate = () => {
        try {
            const v = Number(localStorage.getItem(backupKey) || 0);
            return Number.isFinite(v) && v > 0 && v <= Date.now() ? v : 0;
        }
        catch {
            return 0;
        }
    };
    const noteBackup = () => {
        try {
            localStorage.setItem(backupKey, String(Date.now()));
        }
        catch { }
    };
    const clearBackup = () => {
        try {
            localStorage.removeItem(backupKey);
        }
        catch { }
    };
    const backupLabel = () => backupDate()
        ? 'Last backup download requested: ' +
            new Date(backupDate()).toLocaleDateString('en-NG') +
            '. Confirm the file is saved somewhere safe.'
        : 'No backup download recorded on this browser.';
    const backupReminder = () => !s.demo && initialized && (!backupDate() || Date.now() - backupDate() >= 7 * 86400000)
        ? `<article class="card backup-reminder"><div><h2>Keep a copy of your records</h2><p>${backupDate() ? 'It has been at least a week since your last backup download request.' : 'You have not requested a backup yet.'} A backup helps if this phone or browser is lost.</p></div><button type="button" class="secondary" data-tab="settings" data-focus="backup-tools">Back up records</button></article>`
        : '';
    const trialResult = (amount) => {
        const left = decision(sample()).surplus - amount * 100;
        return (money(Math.abs(left)) +
            (left >= 0 ? ' left in the 30-day spending estimate' : ' over the 30-day spending estimate'));
    };
    const phoneNav = () => {
        const item = (key, label) => `<button class="nav ${tab === key ? 'active' : ''}" data-tab="${key}" aria-current="${tab === key ? 'page' : 'false'}">${icon(key)}<span>${label}</span></button>`;
        return (item('home', 'Home') +
            item('records', 'Records') +
            item('decisions', 'Decisions') +
            item('reserves', 'Savings') +
            `<details class="more"><summary class="nav ${['assistant', 'settings'].includes(tab) ? 'active' : ''}">${icon('menu')}<span>More</span></summary><div>${item('assistant', 'Assistant')}${item('settings', 'Settings')}</div></details>`);
    };
    const nav = () => sections
        .map(([key, label]) => `<button class="nav ${tab === key ? 'active' : ''}" data-tab="${key}" aria-current="${tab === key ? 'page' : 'false'}">${icon(key)}<span>${label}</span></button>`)
        .join('');
    const status = (f) => !f
        ? 'Incomplete data'
        : f.firstShortage !== null
            ? 'Business runs out of money'
            : f.firstBreach !== null
                ? 'Under pressure'
                : 'Stable outlook';
    const metric = (label, value, note, cls = '') => `<article class="card metric ${cls}"><span class="muted">${label}</span><strong>${value}</strong><small>${note}</small></article>`;
    const matchingRecords = () => s.entries
        .filter((e) => (recordKind === 'all' || e.kind === recordKind) &&
        (!recordQuery ||
            `${e.note} ${kinds[e.kind]} ${e.date}`.toLowerCase().includes(recordQuery.toLowerCase())))
        .slice()
        .reverse()
        .sort((a, b) => b.date.localeCompare(a.date));
    const transactions = (limit = 5, filtered = false) => {
        const rows = filtered
            ? matchingRecords().slice(recordPage * limit, (recordPage + 1) * limit)
            : s.entries
                .slice()
                .reverse()
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, limit);
        return (rows
            .map((e) => {
            const delta = cashDelta(e), direction = delta > 0 ? 'in' : delta < 0 ? 'out' : 'neutral';
            return `<div class="transaction"><div class="txicon ${delta > 0 ? 'income' : ''}">${icon(delta > 0 ? 'down' : delta < 0 ? 'arrow' : 'records')}</div><div class="txtext"><b>${esc(e.note || kinds[e.kind])}</b><small>${kinds[e.kind]} · ${displayDate(e.date)}${delta === 0 ? ' · No cash movement' : ''}</small></div><b class="amount-${direction}">${delta > 0 ? '+' : delta < 0 ? '−' : ''}${money(Math.abs(delta) || e.amount)}</b>${e.closeId ? '<small>Daily close</small>' : e.kind === 'adjustment' ? '<small>Balance check</small>' : `<button class="textbutton" data-edit="${esc(e.id)}" aria-label="Edit ${esc(e.note || kinds[e.kind])} on ${e.date}">Edit</button>`}</div>`;
        })
            .join('') ||
            `<div class="empty">${filtered && s.entries.length ? 'No records match these filters.' : 'No records yet. Record your first sale or expense.'}</div>`);
    };
    const reportsPanel = () => {
        const from = reportFrom >= s.business.openingDate && reportFrom <= day()
            ? reportFrom
            : [s.business.openingDate, day(-6)].sort().at(-1);
        const to = reportTo >= from && reportTo <= day() ? reportTo : day();
        const r = report(s, from, to);
        return `<article class="card report-card"><span class="eyebrow">BUSINESS REVIEW</span><h2>Financial report</h2><form id="report-period" class="report-period">${field('From', 'from', from, 'date', `min="${s.business.openingDate}" max="${day()}" required`)}${field('To', 'to', to, 'date', `min="${s.business.openingDate}" max="${day()}" required`)}<button class="secondary">Update report</button></form><div class="report-metrics">${metric('Cash received', money(r.inflow), 'Recorded inflows')}${metric('Cash paid', money(r.outflow), 'Recorded outflows')}${metric('Net cash movement', money(r.net), 'Inflow minus outflow')}${metric('Recorded operating profit', money(r.hasRecords ? r.profit : null), 'Before interest and tax')}</div><div class="statline">Opening cash <b>${money(r.opening)}</b></div><div class="statline">Closing cash <b>${money(r.closing)}</b></div><p class="muted">${r.rows.length} records · ${r.closedDays} completed daily summaries. Missing records may affect these totals. ${r.profit === null ? 'Cost of goods sold is incomplete.' : ''}</p><button class="primary" data-report-csv data-from="${from}" data-to="${to}">Export transaction CSV</button></article>`;
    };
    const recordHistory = () => {
        const count = matchingRecords().length;
        const pages = Math.max(1, Math.ceil(count / 20));
        recordPage = Math.min(recordPage, pages - 1);
        return `<article class="card"><h2>Transaction history</h2><form id="record-filter" class="record-filter"><label>Search records<input name="query" type="search" maxlength="100" value="${esc(recordQuery)}" placeholder="Name, note or date"></label><label>Transaction type<select name="kind"><option value="all">All types</option>${Object.entries(kinds)
            .map(([k, v]) => `<option value="${k}" ${recordKind === k ? 'selected' : ''}>${v}</option>`)
            .join('')}</select></label><div class="actions"><button class="secondary">Apply filters</button><button class="textbutton" type="button" data-clear-filter>Clear</button></div></form><small>${count} matching record${count === 1 ? '' : 's'} · Positive and negative amounts indicate cash movement; credit entries are unsigned.</small>${transactions(20, true)}<div class="pagination"><button type="button" class="secondary" data-page="${recordPage - 1}" ${recordPage === 0 ? 'disabled' : ''}>Previous</button><small>Page ${recordPage + 1} of ${pages}</small><button type="button" class="secondary" data-page="${recordPage + 1}" ${recordPage + 1 >= pages ? 'disabled' : ''}>Next</button></div></article>`;
    };
    const afterCountField = () => !s.demo && s.business.balanceCheckedOn === day()
        ? `<label class="check"><input type="checkbox" name="afterCount"> These transactions happened after my last balance check${s.business.balanceCheckedAt ? ' (' + esc(new Date(s.business.balanceCheckedAt).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })) + ')' : ''}. <small>Leave unchecked if unsure; Margin will ask you to check your balance again.</small></label>`
        : '';
    const obligations = () => s.obligations
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((o) => `<div class="scheduled-payment" id="payment-${esc(o.id)}"><div class="transaction"><div class="txicon">${icon('records')}</div><div class="txtext"><b>${esc(o.note || 'Payment')}</b><small>${displayDate(o.date)}${o.date < day() ? ' · Overdue' : ''}</small></div><b>${money(o.amount)}</b><button class="textbutton" data-remove-ob="${esc(o.id)}">Cancel</button></div><details><summary>Record payment</summary><form id="pay-${esc(o.id)}" data-target="${esc(o.id)}"><p class="muted">Record the full payment of ${money(o.amount)} only if it has actually been paid.</p><label>Payment category<select name="kind" required><option value="">Choose category</option>${paymentKinds.map((k) => `<option value="${k}">${esc(kinds[k])}</option>`).join('')}</select></label>${afterCountField()}<button class="primary">Confirm payment</button></form></details></div>`)
        .join('') || '<div class="empty">No scheduled one-off commitments recorded.</div>';
    const readinessPanel = () => {
        const issues = readiness(s);
        if (!issues.length)
            return '';
        const has = (...codes) => issues.some((i) => codes.includes(i.code));
        return `<article class="card next-steps"><span class="eyebrow">YOUR NEXT STEPS</span><h2>Get ready to check what you can afford</h2><p>Complete the missing checks below. You can keep recording money while you do this.</p>${has('reserve', 'receipts', 'stock', 'expenses', 'commitments') ? '<button class="primary" data-guide>Guide me through my forecast →</button>' : ''}<div class="guided-tasks">${has('reserve') ? '<button class="secondary" data-tab="reserves" data-focus="reserve">Choose emergency money →</button>' : ''}${has('receipts', 'stock', 'expenses') ? '<button class="secondary" data-tab="settings" data-focus="business">Tell us your usual sales and expenses →</button>' : ''}${has('commitments', 'missing_due', 'overdue', 'unlinked')
            ? `<button class="secondary" data-tab="records" data-focus="${esc(has('missing_due', 'unlinked')
                ? 'money-owed'
                : paymentTarget(s, commitments(s)
                    .filter((o) => o.date && o.date < day())
                    .sort((a, b) => a.date.localeCompare(b.date))[0]?.id))}">Review upcoming payments →</button>`
            : ''}${has('commitments') ? '<button class="secondary" data-tab="settings" data-focus="business">Confirm your payment list →</button>' : ''}${has('unconfirmed_balance', 'review_balance', 'stale_balance') ? '<button class="secondary" data-tab="settings" data-focus="reconcile">Confirm your actual balance →</button>' : ''}</div><details><summary>Why are estimates unavailable?</summary><ul class="action-list">${issues.map((i) => `<li>${esc(i.message)}</li>`).join('')}</ul><small>Estimates depend on complete records and accurate inputs.</small></details></article>`;
    };
    const setup = () => `<article class="card onboarding"><span class="eyebrow">STEP 1 OF 5 · START WITH CASH</span><h2>Tell us about your business</h2><p>You only need your business name and the money you have available today.</p><form id="setup">${field('Business name', 'name', '', 'text', 'required maxlength="100"')}<div class="setup-money"><h3>How much money is in your business?</h3><small>Exclude personal money. Enter 0 if there is no cash or bank balance.</small>${field('Cash in hand (₦)', 'cash', '', 'number', 'required')}${field('Business money in the bank (₦)', 'bank', '', 'number', 'required')}</div><button class="primary">Create business</button><button class="secondary" type="button" data-setup-cancel>Cancel</button></form><small>After saving, choose “Guide me through my forecast” to finish now or come back later.${initialized ? ' This replaces the current business only after you save.' : ''}</small></article>`;
    const assistantPanel = () => `<div class="bottom-grid"><article class="card"><span class="eyebrow">QUICK ENTRY</span><h2>Tell Margin what happened</h2><p class="muted">Use explicit amounts and distinguish cash sales from credit sales. Local interpretation works offline and never sends your text anywhere.</p><form id="assistant-draft"><label>Business activity<textarea name="text" required maxlength="1500" rows="5" placeholder="Cash sales 45k, buy market 20k, carry 5k go house">${esc(assistantText)}</textarea></label>${field('Transaction date', 'date', draftDate, 'date', `required min="${s.business.openingDate}" max="${day()}"`)}<button class="primary" name="mode" value="local">Review transactions</button><details><summary>Optional AI for invited testers</summary><p class="muted">Your entered text will be sent to the configured AI provider. Do not include names, account numbers or private identifiers. Your stored ledger is not sent. This option requires a server configured by the operator.</p><label>Assistant access token<input type="password" name="token" autocomplete="off"></label><label class="check"><input type="checkbox" name="consent"> I agree to send this text to the AI provider.</label><button class="secondary" name="mode" value="remote">Review with AI</button></details></form></article><article class="card"><span class="eyebrow">REVIEW BEFORE SAVING</span><h2>Transaction draft</h2>${draft ? `<p class="muted">${esc(draftOrigin)} · ${esc(draftDate)} · Nothing has been saved.</p>${draft.issues.length ? `<div class="error" role="alert"><b>Clarification needed</b><ul class="action-list">${draft.issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>` : ''}<form id="assistant-confirm">${draft.rows.map((r, i) => `<fieldset class="draft-row"><legend>Transaction ${i + 1}</legend><label>What happened?<select name="kind-${i}">${assistantKinds.map((k) => `<option value="${k}" ${r.kind === k ? 'selected' : ''}>${esc(kinds[k])}</option>`).join('')}</select></label>${field('Amount (₦)', 'amount-' + i, val(r.amount), 'number', 'required')}${field('Short note', 'note-' + i, r.note, 'text', 'maxlength="200"')}<div class="draft-cost" data-draft-cost="${i}">${field('Cost of the goods sold (optional)', 'cost-' + i, val(r.cost ?? null))}</div></fieldset>`).join('') || '<p>No supported transactions found.</p>'}<div class="statline">Draft cash movement <b id="draft-movement" aria-live="polite" aria-atomic="true">${money(draftCashChange(draft))}</b></div><p class="muted">Credit sales do not increase cash. Missing sale costs leave exact profit unavailable. Edit the type, amount or note if needed. If Margin flags an ambiguity, clarify the original description first. Do not submit records already entered manually.</p>${afterCountField()}<label class="check"><input type="checkbox" name="confirmed" required> I verified these amounts, categories and date, and these records are not duplicates.</label><button class="primary" ${draft.issues.length || !draft.rows.length ? 'disabled' : ''}>Save confirmed transactions</button><button type="button" class="secondary" data-clear-draft>Discard draft</button></form>` : '<p class="muted">Enter a description to review the interpreted records here.</p>'}</article><article class="card"><span class="eyebrow">BUSINESS ANSWERS</span><h2>Ask about your business</h2><p class="muted">Answers come from your current records and the financial engine, not AI-generated numbers.</p><form id="assistant-chat"><label>Ask a question<input name="question" type="text" maxlength="300" required value="${esc(questionText)}" placeholder="Can I restock with 50k?"></label><button class="primary">Ask Margin</button><small>Try “Am I making a profit?” or “How much can I save?” Supported questions only; no external AI needed.</small></form><details><summary>Choose a question instead</summary><form id="assistant-question"><label>What do you want to know?<select name="topic">${[
        ['cash', 'How long can my business survive?'],
        ['profit', 'Am I making a profit?'],
        ['surplus', 'How much can I put aside?'],
        ['restock', 'Can I afford to restock?'],
        ['withdrawal', 'Can I take money home?'],
        ['stress', 'What if sales fall and costs rise?'],
    ]
        .map(([v, l]) => `<option value="${v}" ${question === v ? 'selected' : ''}>${l}</option>`)
        .join('')}</select></label>${field('Proposed amount (₦; restock or withdrawal only)', 'amount', questionAmount)}<button class="primary">Get an explanation</button></form></details>${answer.length ? `<div class="assistant-answer" aria-live="polite">${answer.map((x) => `<p>${esc(x)}</p>`).join('')}</div>` : ''}</article></div>`;
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('margin-workspace') : null;
    let stale = false;
    function invalidate() {
        if (disposed || stale)
            return;
        keepDraft();
        stale = true;
        storageBlocked = true;
        root.innerHTML =
            '<main class="welcome"><article class="card"><h1>Reload your workspace</h1><p role="alert">This workspace changed in another tab or could not be verified. Reload for current balances and spending advice. Unsaved changes will be lost.</p><button class="primary" type="button">Reload workspace</button></article></main>';
        root.querySelector('button').onclick = () => location.reload();
        if (recovery && !workspace.protected) {
            root.querySelector('[role=alert]').textContent =
                'This workspace changed in another tab or could not be verified. Review your quick entry against the latest records before saving. A full reload discards this draft.';
            const recover = document.createElement('button');
            recover.className = 'secondary';
            recover.textContent = 'Refresh and review quick entry';
            root.querySelector('article').append(recover);
            recover.onclick = async () => {
                recover.disabled = true;
                const old = s.business;
                try {
                    await workspace.open();
                    if (!workspace.state ||
                        workspace.state.business.name !== old.name ||
                        workspace.state.business.openingDate !== old.openingDate ||
                        workspace.state.demo !== s.demo)
                        throw Error();
                    syncWorkspace();
                    tab = 'home';
                    undoIds = [];
                    error = notice = '';
                    editing = null;
                    dirty = false;
                    draftGuard.clear();
                    stale = false;
                    render();
                    resumeDraft();
                }
                catch {
                    recover.textContent = 'Could not match workspace. Reload to continue.';
                }
            };
        }
    }
    async function verify() {
        if (stale || disposed || workspace.phase !== 'ready')
            return false;
        try {
            if (await workspace.isCurrent())
                return !disposed && !stale;
        }
        catch {
            /* Never present unverified advice after a read failure. */
        }
        if (workspace.phase === 'ready' && !workspace.busy)
            invalidate();
        return false;
    }
    if (channel)
        channel.onmessage = () => void verify();
    const render = () => {
        if (stale)
            return;
        if (disposed)
            return;
        if (workspace.phase === 'locked') {
            root.innerHTML = `<main class="welcome"><div class="brand welcome-brand"><img class="logo brand-mark" src="./icon.svg" alt="" width="42" height="42"><span>margin.</span></div><article class="card onboarding locked-workspace"><span class="eyebrow">PRIVATE WORKSPACE</span><h1>Unlock your workspace</h1><p>Business records are encrypted on this device. Enter your workspace passphrase to continue.</p>${lockMessage ? `<p class="muted" role="status">${esc(lockMessage)}</p>` : ''}${error ? `<div role="alert" class="error">${esc(error)}</div>` : ''}<form id="workspace-unlock"><label>Workspace passphrase<input name="password" type="password" required minlength="12" maxlength="1024" autocomplete="current-password"></label><button class="primary">Unlock workspace</button></form><p class="muted">Margin cannot recover a forgotten passphrase. Keep a separate encrypted backup and its passphrase.</p><button type="button" class="secondary" data-locked-backup>Download encrypted records</button><small>This copies the encrypted file without unlocking. You still need the original passphrase to restore it.</small><p id="locked-backup-status" role="status"></p></article></main>`;
            return;
        }
        if (restoreDraft) {
            const incoming = backupSummary(restoreDraft), current = initialized ? backupSummary(s) : null;
            root.innerHTML = `<main class="welcome"><div class="brand welcome-brand"><img class="logo brand-mark" src="./icon.svg" alt="" width="42" height="42"><span>margin<span class="branddot">.</span></span></div><article class="card onboarding backup-review"><span class="eyebrow">DATA RECOVERY</span><h2>Review your backup</h2>${error ? `<div role="alert" class="error">${esc(error)}</div>` : ''}<p>This file has passed Margin's validation. Restoring it replaces the current workspace, not just matching transactions.</p><div class="statline">Business <b>${esc(incoming.name)}</b></div><div class="statline">Workspace type <b>${incoming.demo ? 'Sample business' : 'Real business'}</b></div><div class="statline">Recorded cash <b>${money(incoming.cash)}</b></div><div class="statline">Transactions <b>${incoming.records}</b></div><div class="statline">Commitments <b>${incoming.commitments}</b></div><div class="statline">Savings goals <b>${incoming.goals}</b></div><div class="statline">Money set aside <b>${money(incoming.earmarked)}</b></div>${current ? `<p class="error">Your current workspace (${esc(current.name)}, ${current.records} records) will be replaced. Export it first if you need to keep it.</p><button class="secondary" data-export>Export current workspace</button>` : ''}${!incoming.demo ? '<p class="muted">After restoring, reconcile your actual balance and review future payments before checking spending decisions.</p>' : ''}<div class="actions"><button class="primary" data-confirm-restore ${storageBlocked ? 'disabled' : ''}>Restore this backup</button><button class="secondary" data-cancel-restore>Cancel restore</button></div></article></main>`;
            return;
        }
        if (!initialized) {
            root.innerHTML = `<main class="welcome"><div class="brand welcome-brand"><img class="logo brand-mark" src="./icon.svg" alt="" width="42" height="42"><span>margin<span class="branddot">.</span></span></div>${error ? `<div role="alert" class="error">${esc(error)}</div>` : ''}${onboarding ? setup() : `<section class="welcome-grid"><article class="hero welcome-hero"><span class="eyebrow">BUSINESS CASH PLANNING</span><h1>Know before you spend.</h1><p>See what you can spend after bills, stock and emergency savings.</p><div class="trial"><label for="trial">Try a sample stock purchase</label><strong id="trial-price">₦50,000</strong><input id="trial" type="range" min="0" max="150000" step="5000" value="50000"><output for="trial" id="trial-result">${trialResult(50000)}</output></div></article><article class="card welcome-options"><h2>Open your workspace</h2><p>Start with your cash and bank balance or explore Ada’s sample shop.</p><button class="primary" data-start-setup ${storageBlocked ? 'disabled' : ''}>Start my business ${icon('arrow')}</button><button class="secondary" data-try-sample ${storageBlocked ? 'disabled' : ''}>Explore sample business</button><details class="restore-box"><summary>Restore a backup</summary><label>Passphrase for encrypted backups<input type="password" id="restore-password" maxlength="1024" autocomplete="off"></label><label class="secondary file">Choose backup file<input type="file" id="restore" accept="application/json,.json" ${storageBlocked ? 'disabled' : ''}></label></details><small>Records stay in this browser. Export a backup regularly.</small></article></section>`}<footer class="product-footer welcome-footer"><div class="footer-grid"><div class="footer-brand"><div class="brand"><img class="logo brand-mark" src="./icon.svg" alt="" width="42" height="42"><span>margin<span class="branddot">.</span></span></div><p>Financial clarity for small businesses.</p></div><nav class="footer-links" aria-label="Resources"><h2>Resources</h2><a href="https://github.com/Tajudeeen/margin#readme" target="_blank" rel="noopener noreferrer">Documentation</a><a href="https://github.com/Tajudeeen/margin/issues" target="_blank" rel="noopener noreferrer">Support &amp; feedback</a><a href="https://github.com/Tajudeeen/margin" target="_blank" rel="noopener noreferrer">Open source</a></nav><div class="footer-links"><h2>Privacy</h2><p>Local browser storage. No bank connection required. Planning estimates, not guarantees.</p></div></div><div class="footer-bottom">© 2026 Margin · Know before you spend.</div></footer></main>`;
            return;
        }
        const p = profit(s), d = decision(s), f = forecast(s, { horizon });
        const b = s.business;
        const heading = sections.find((x) => x[0] === tab)?.[1];
        const e = s.entries.find((x) => x.id === editing);
        const next = commitments(s)
            .slice()
            .sort((a, b) => a.date.localeCompare(b.date))[0];
        const main = onboarding
            ? setup()
            : tab === 'home'
                ? `<div class="overview-grid"><article class="hero capacity"><div class="hero-top"><span>Estimated spending capacity · 30 days</span><span class="status">${d?.warning ? 'Review future payments' : status(d?.stress ?? null)}</span></div><div class="capacity-value">${d ? money(d.surplus) : 'Complete your plan'}</div><p>${d ? 'After scheduled payments, savings and emergency money.' : 'Add your usual costs and review payments to see an estimate.'}</p>${warningPanel(d?.warning)}<div class="hero-bottom"><div><small>Total cash</small><b class="balance">${money(cash(s))}</b></div><div><small>Emergency money</small><b>${b.reserveReviewed === false ? 'Not set' : money(b.reserve)}</b></div>${earmarked(s) ? `<div><small>Set aside</small><b>${money(earmarked(s))}</b></div>` : ''}</div><div class="actions"><button data-tab="decisions" class="primary">Can I afford this? ${icon('arrow')}</button><button data-close class="glass">${icon('plus')} Close today</button></div>${capacityHelp(s)}</article><article class="card insight"><span class="eyebrow">NEXT PAYMENT</span><h2>${next ? esc(next.note) : 'No upcoming payment recorded'}</h2><strong class="big">${next ? money(next.amount) : '—'}</strong><p>${next ? 'Due ' + (next.date ? displayDate(next.date) : 'date needed') : 'Add expected one-off payments for a better forecast.'}</p><button class="textbutton" data-tab="records" data-focus="${esc(paymentTarget(s, next?.id))}">Review payments ${icon('arrow')}</button><details class="outlook"><summary>Forecast details</summary><p>${d ? 'Estimates are based on the numbers you provided.' : 'Follow the steps below to check what you can afford.'} Last recorded activity: ${displayDate(s.entries
                    .map((e) => e.date)
                    .sort()
                    .at(-1) ?? '')}. Closed days: ${(s.closes ?? []).length}.</p><span class="eyebrow">BUSINESS OUTLOOK</span><p>${d ? (d.stress.firstShortage !== null ? 'If business slows, cash may run out on day ' + d.stress.firstShortage : d.stress.firstBreach !== null ? 'If business slows, emergency money may fall below target on day ' + d.stress.firstBreach : 'Your emergency money stays intact for 30 days in the modeled slower-business scenario.') : 'Add your usual sales, expenses and upcoming payments to see estimates.'}</p></details></article></div><section class="quick-actions" aria-label="Quick business actions"><button data-fast="sale" class="card quick-action">${icon('down')}<span><b>Record a sale</b><small>Cash received</small></span></button><button data-fast="expense" class="card quick-action">${icon('arrow')}<span><b>Record expense</b><small>Money spent</small></span></button><button data-fast="stock" class="card quick-action">${icon('records')}<span><b>Bought stock</b><small>Inventory purchase</small></span></button><button data-tab="assistant" class="card quick-action">${icon('assistant')}<span><b>Ask Margin</b><small>Use your own words</small></span></button></section>${readinessPanel()}${todayPanel(s)}<div class="metrics">${metric('Recorded profit · last 7 days', money(p.hasRecords ? p.profit : null), !p.hasRecords ? 'No recorded activity' : p.profit === null ? 'Add what the goods sold cost you' : 'Recorded activity only · before interest and tax')}${metric('How long your money can last', runway(f, horizon), 'Expected conditions; no guarantee', 'runway')}${metric('Recorded sales · last 7 days', money(p.revenue), 'Cash and credit sales')}</div><div class="bottom-grid"><article class="card"><div class="sectionhead"><div><span class="eyebrow">LOOKING AHEAD</span><h2>How your money may change</h2></div><div class="seg"><button data-horizon="7" class="${horizon === 7 ? 'selected' : ''}">7D</button><button data-horizon="30" class="${horizon === 30 ? 'selected' : ''}">30D</button><button data-horizon="90" class="${horizon === 90 ? 'selected' : ''}">90D</button></div></div><div id="home-chart">${chart(s, horizon, 20, 15)}</div><small class="muted">Closing cash and stress-case daily lows (after earmarks). The daily low shows cash after payments, before receipts.</small></article><article class="card"><div class="sectionhead"><h2>Recent activity</h2><button class="textbutton" data-tab="records">View all</button></div>${transactions(5)}</article></div>`
                : tab === 'assistant'
                    ? assistantPanel()
                    : tab === 'records'
                        ? `<div class="bottom-grid"><article class="card record-entry"><span class="eyebrow">QUICK ENTRY</span><h2>${e ? 'Edit record' : 'Record money'}</h2><form id="record"><label>What happened?<select name="kind">${Object.entries(kinds)
                            .filter(([k]) => k !== 'adjustment' && (!['collection', 'supplierPayment'].includes(k) || e?.kind === k))
                            .map(([k, v]) => `<option value="${k}" ${e?.kind === k ? 'selected' : ''}>${v}</option>`)
                            .join('')}</select></label>${field('Amount (₦)', 'amount', e ? val(e.amount) : '', 'number', 'required')}${e ? '' : `<div class="amount-shortcuts" aria-label="Quick amounts">${[1000, 5000, 10000, 25000].map((n) => `<button type="button" class="secondary" data-amount="${n}">${money(n * 100)}</button>`).join('')}</div>`}<div class="sale-details">${field('Cost of the goods sold (optional; sales only)', 'cost', e ? val(e.cost ?? null) : '')}<small>Leave blank if unknown. Margin will not guess your profit.</small></div>${e && ['collection', 'supplierPayment'].includes(e.kind)
                            ? `<label>Link to original credit record<select name="linkId">${e.linkId ? '' : '<option value="">Unlinked legacy payment</option>'}${debts(s)
                                .filter((t) => t.kind === (e.kind === 'collection' ? 'creditSale' : 'creditStock'))
                                .map((t) => `<option value="${esc(t.id)}" ${e.linkId === t.id ? 'selected' : ''}>${esc(t.note || t.id)} — ${money(t.remaining)} outstanding</option>`)
                                .join('')}</select></label>`
                            : ''}<div class="credit-details">${field('When is payment due? (required for supplier credit)', 'dueDate', e?.dueDate ?? '', 'date')}</div>${field('Date', 'date', e?.date ?? day(), 'date', `min="${b.openingDate}" max="${day()}" required`)}${field('Short note (optional)', 'note', e?.note ?? '', 'text', 'maxlength="200"')}${e ? '' : afterCountField()}<button class="primary" type="submit">${e ? 'Save changes' : 'Save record'}</button>${e ? field('Why are you correcting this record?', 'reason', '', 'text', 'required maxlength="175"') : ''}${e ? '<button type="button" class="secondary" data-cancel>Cancel edit</button><button type="button" class="danger" data-delete="' + esc(e.id) + '">Delete record</button>' : ''}</form></article>${closePanel(s)}${recordHistory()}<details class="card advanced-records"><summary>Reports, debts and upcoming payments</summary><div class="advanced-record-grid">${debtPanel(s, afterCountField)}${reportsPanel()}<article class="card"><h2>Correction history</h2>${(s.corrections ?? [])
                            .slice()
                            .reverse()
                            .map((c) => `<div class="debtrow"><b>${esc(c.reason)}</b><small>${c.at} · ${esc(kinds[c.before.kind])} · ${money(c.before.amount)} → ${c.after ? money(c.after.amount) : 'Deleted'}</small></div>`)
                            .join('') || '<p class="muted">No individual record corrections yet.</p>'}</article><article class="card"><h2>Upcoming payments</h2><p class="muted">Only one-off payments not already included in daily expenses or stock. Record its payment and clear the commitment together. Do not add supplier credit here if it is already tracked as a debt.</p><form id="obligation">${field('Amount (₦)', 'amount', '', 'number', 'required')}${field('Due date', 'date', day(), 'date', 'required')}${field('Description', 'note', '', 'text', 'required maxlength="200"')}<button class="primary">Add payment</button></form></article><article class="card" id="scheduled-payments"><h2>Scheduled payments</h2>${obligations()}</article></div></details></div>`
                        : tab === 'decisions'
                            ? `<div class="bottom-grid"><article class="card"><span class="eyebrow">BEFORE YOU SPEND</span><h2>Can I afford this?</h2>${s.demo ? '<div class="sample-check"><span>Try a stock purchase with no withdrawal</span><button class="secondary" data-example="120000">₦120,000</button><button class="secondary" data-example="60000">₦60,000</button></div>' : ''}<form id="simulation">${field('Money for buying more stock (₦)', 'purchase', val(purchase))}${field('Money to take home (₦)', 'withdraw', val(withdraw))}<details class="scenario-options"><summary>What if business slows down?</summary><p class="muted">Explore a different scenario. The standard 30-day check always uses 20% lower cash sales and 15% higher stock costs.</p>${field('What if cash sales fall by (%)', 'drop', drop, 'number', 'max="100"')}${field('What if stock costs rise by (%)', 'rise', rise, 'number', 'max="100"')}</details><button class="primary">Check affordability</button></form></article><article class="card decision-output"><p class="muted" id="simulation-pending" hidden>Amounts have changed. Select Check affordability to update these results.</p><div id="decision-results" aria-live="polite">${decisionResults(s, purchase, withdraw, horizon, drop, rise)}</div><div class="actions"><button class="primary" data-book hidden>Record completed spending</button><button class="secondary" data-retry>Try another amount</button></div><small class="muted">Checking never moves money. Record only purchases or withdrawals you already made. Longer horizons assume unchanged daily activity and known commitments; uncertainty grows over time. Savings allocations continue to use the default 30-day reserve policy.</small></article></div>${readinessPanel()}`
                            : tab === 'reserves'
                                ? `<div class="overview-grid"><article class="hero reservehero"><span>Emergency money</span><div class="balance">${b.reserveReviewed === false ? 'Not set' : money(b.reserve)}</div><p>Keep this money available for unexpected costs.</p><div class="hero-bottom"><div><small>Money not set aside</small><b>${money(operatingCash(s))}</b></div><div><small>Estimated spending capacity · 30 days</small><b>${money(d?.surplus ?? null)}</b></div>${warningPanel(d?.warning)}</div></article><article class="card"><h2>Choose emergency money</h2><form id="reserve">${field('Emergency money to keep aside (₦)', 'reserve', b.reserveReviewed === false ? '' : val(b.reserve), 'number', 'required')}<button class="primary">Save emergency money</button></form><p class="muted">This is a planning threshold, not a savings account. No money is held or invested by Margin.</p></article></div><article class="card"><h2>How surplus is calculated</h2><p>We exclude money set aside for goals. We subtract emergency money from the lowest cash balance expected over 30 days, counting bills before daily sales. The estimate uses the more conservative of expected conditions and a 20% receipts drop with 15% higher daily stock costs.</p></article>${goalsPanel(s, projection)}`
                                : `<div class="bottom-grid"><article class="card"><h2>Your business and usual daily activity</h2><form id="business">${field('Business name', 'name', b.name, 'text', 'required maxlength="100"')}${field('Opening cash (₦)', 'opening', val(b.openingCash), 'number', 'required ' + (s.entries.length || (s.closes ?? []).length ? 'readonly' : ''))}${field('Opening date', 'openingDate', b.openingDate, 'date', 'required max="' + day() + '" ' + (s.entries.length || (s.closes ?? []).length ? 'readonly' : ''))}${field('Usual cash sales per day (₦)', 'dailyReceipts', val(b.dailyReceipts))}${field('Usual cash spent on stock per day (₦)', 'dailyStock', val(b.dailyStock))}${field('Usual other expenses per day (₦)', 'dailyExpenses', val(b.dailyExpenses))}<label class="check"><input type="checkbox" name="complete" ${b.obligationsComplete ? 'checked' : ''}> I have included all known upcoming cash commitments (including loan repayments) and avoided double counting.</label><details class="activity-suggestion"><summary>Suggest daily amounts from records</summary><p>Review the last seven completed days before using their averages. Only confirm days with complete sales, stock and expense records, including days with no activity.</p>${Array.from({ length: 7 }, (_, i) => day(i - 7))
                                    .map((date) => `<label class="check"><input type="checkbox" name="reviewedDay" value="${date}" ${(s.closes ?? []).some((c) => c.date === date) ? 'checked disabled' : ''}> ${date} ${(s.closes ?? []).some((c) => c.date === date) ? '· Daily summary saved' : '· I reviewed this day'}</label>`)
                                    .join('')}<button type="button" class="secondary" data-history>Review suggested daily amounts</button></details><button class="primary">Save business inputs</button></form><small>Enter zero only if the amount is known to be zero. Leave unknown amounts blank. Forecasts use saved assumptions. You can fill them from seven consecutive closed days, then review them.</small></article><article class="card"><h2>Confirm your balance & protect your records</h2><form id="reconcile">${field('Actual cash + bank balance (₦)', 'actual', '', 'number', 'required')}${field('Reason / balance check note', 'reason', 'Daily balance check', 'text', 'required maxlength="175"')}<button class="secondary">Confirm actual balance</button></form><p class="muted">Your records stay in this browser, not in a cloud account. Clearing site data or changing devices can remove access. Export a backup regularly.</p><div class="storage-protection"><button type="button" class="secondary" data-persist-storage>Reduce risk of browser data removal</button><small id="persistence-status" role="status">Ask your browser to keep Margin data when storage is low. This is not a backup.</small></div><div class="stack" id="backup-tools"><p id="backup-date" class="muted" role="status">${esc(backupLabel())}</p><section class="workspace-security"><h3>Workspace privacy</h3><p class="muted">${workspace.protected ? 'Encrypted on this device. Automatically locks after five minutes of inactivity. Save your entries before leaving; unsaved input will be discarded when it locks.' : 'Records are currently stored without application-level encryption. Protect this workspace on shared devices.'}</p><form id="workspace-protect"><label>${workspace.protected ? 'New workspace passphrase' : 'Workspace passphrase'} (at least 12 characters)<input type="password" name="password" minlength="12" maxlength="1024" required autocomplete="new-password"></label><label>Repeat passphrase<input type="password" name="repeat" minlength="12" maxlength="1024" required autocomplete="new-password"></label><button class="secondary">${workspace.protected ? 'Change workspace passphrase' : 'Encrypt local workspace'}</button><small>Keep the passphrase and a separate encrypted backup. A forgotten passphrase cannot be recovered. Existing exports are not changed.</small></form>${workspace.protected ? '<button class="secondary" type="button" data-lock-workspace>Lock workspace</button>' : ''}</section><button data-export class="secondary">Export JSON backup</button><form id="encrypted-export"><label>Backup passphrase (at least 12 characters)<input type="password" name="password" minlength="12" maxlength="1024" required autocomplete="new-password"></label><button class="secondary">Export encrypted backup</button><small>Keep this passphrase. Margin cannot recover it. Encryption requires HTTPS or localhost.</small></form><p class="muted">Plain JSON exports are not encrypted. Keep them private.</p><label>Restore passphrase (encrypted files only)<input type="password" id="restore-password" maxlength="1024" autocomplete="off"></label><label class="secondary file">Restore JSON or encrypted backup<input type="file" id="restore" accept="application/json,.json"></label><button class="secondary" data-demo>Load sample business</button><button class="danger" data-new>Start a new business</button></div></article></div>`;
        root.innerHTML = `<div class="shell"><a class="skip-link" href="#main-content">Skip to content</a><aside class="sidebar"><div class="brand"><img class="logo brand-mark" src="./icon.svg" alt="" width="42" height="42"><span>margin<span class="branddot">.</span></span></div><div class="workspace"><small>WORKSPACE</small><b>${esc(b.name)}</b><span>${s.demo ? 'Sample business' : 'Local workspace'}</span></div><nav aria-label="Main navigation">${nav()}</nav></aside><main id="main-content" tabindex="-1"><div class="mobile-topbar"><div class="mobile-brand"><img class="logo brand-mark" src="./icon.svg" alt="" width="42" height="42"><b>margin.</b></div><details class="mobile-menu"><summary aria-label="Menu">${icon('menu')}<span>Menu</span><svg class="menu-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><nav class="mobile-nav" aria-label="Mobile navigation">${nav()}</nav></details></div><header><div class="heading-copy"><h1 tabindex="-1">${tab === 'home' ? esc(b.name) : heading}</h1></div><span class="date">${displayDate(day())}</span></header>${s.demo ? '<div class="demo"><span>Sample business</span><button data-new>Start my business →</button></div>' : ''}<div id="feedback" aria-live="polite">${error ? `<div role="alert" class="error">${esc(error)}</div>` : notice ? `<div class="saved-notice" role="status">${esc(notice)}${undoIds.length ? '<button type="button" class="textbutton" data-undo>Undo</button>' : ''}</div>` : ''}</div><div class="content">${recovery ? '<div class="resume"><b>Unsaved quick entry</b><button class="textbutton" data-resume>Resume draft</button><button class="textbutton" data-forget>Discard</button></div>' : ''}${main}${tab === 'home' && !onboarding ? backupReminder() : ''}</div><footer class="product-footer"><div class="footer-grid"><div class="footer-brand"><div class="brand"><img class="logo brand-mark" src="./icon.svg" alt="" width="42" height="42"><span>margin<span class="branddot">.</span></span></div><p>Financial clarity for small businesses.</p><span class="footer-tag">Know before you spend.</span></div><nav class="footer-links" aria-label="Product shortcuts"><h2>Product</h2><button type="button" data-tab="home">Overview</button><button type="button" data-tab="records">Records</button><button type="button" data-tab="decisions">Decisions</button><button type="button" data-tab="reserves">Savings</button><button type="button" data-tab="assistant">Assistant</button><button type="button" data-tab="settings">Settings</button></nav><nav class="footer-links" aria-label="Resources"><h2>Resources</h2><a href="https://github.com/Tajudeeen/margin#readme" target="_blank" rel="noopener noreferrer">Documentation</a><a href="https://github.com/Tajudeeen/margin/issues" target="_blank" rel="noopener noreferrer">Support &amp; feedback</a><a href="https://github.com/Tajudeeen/margin" target="_blank" rel="noopener noreferrer">Open source</a></nav><div class="footer-links"><h2>Trust &amp; privacy</h2><button type="button" data-tab="settings">Backups &amp; settings</button><details><summary>Privacy &amp; limitations</summary><p>Records stay in this browser. Optional Groq requests send only consented text. Financial estimates are not guarantees. Margin does not hold or move money.</p></details></div></div><div class="footer-bottom"><span>© 2026 Margin · Built for small businesses.</span><span>NGN · Local-first · Zura Hack</span></div></footer></main><nav class="phone-nav" aria-label="Phone navigation">${phoneNav()}</nav></div>`;
        const kindSelect = root.querySelector('#record [name=kind]');
        if (kindSelect) {
            if (e?.kind === 'adjustment') {
                root.querySelector('#record').innerHTML =
                    '<p>To correct your cash balance, check it again in Settings.</p><button type="button" data-cancel class="secondary">Back</button>';
            }
        }
        syncRecordFields();
        syncDailyClose();
        syncDraft();
    };
    let undoIds = [];
    let recovery = null;
    let step = 0;
    function sheet(body, label) {
        const modal = document.createElement('dialog');
        modal.className = 'entry-sheet card';
        modal.setAttribute('aria-label', label);
        modal.innerHTML =
            '<button type="button" class="sheet-x" aria-label="Close" data-dismiss>×</button>' + body;
        root.append(modal);
        modal.addEventListener('cancel', (e) => {
            e.preventDefault();
            dismiss();
        });
        modal.dataset.opened = day();
        modal.showModal();
        modal.querySelector('input:not([disabled])')?.focus();
    }
    function keepDraft() {
        const form = root.querySelector('#quick');
        if (form && dirty)
            recovery = {
                kind: form.dataset.kind,
                values: new FormData(form),
                date: form.closest('dialog')?.dataset.opened ?? day(),
            };
    }
    function dismiss() {
        if (busy)
            return;
        const modal = root.querySelector('dialog');
        const form = modal?.querySelector('form');
        if (!modal || !form)
            return;
        if (form.id === 'quick')
            keepDraft();
        else if (!canDiscard())
            return;
        draftGuard.saved(form.id);
        dirty = draftGuard.dirty;
        modal.close();
        modal.remove();
        if (recovery)
            render();
    }
    function showStep(form, index) {
        step = index;
        form.querySelectorAll('fieldset').forEach((el, i) => {
            el.disabled = el.hidden = i !== step;
        });
        form.querySelector('progress').value = step + 2;
        form.querySelector('[data-back]').hidden = !step;
        form.querySelector('button[type=submit]').textContent = step === 3 ? 'Show my forecast' : 'Continue';
        form.querySelector('fieldset:not([hidden]) input,fieldset:not([hidden]) button')?.focus();
    }
    function resumeDraft() {
        if (!recovery)
            return;
        const { kind, values, date } = recovery;
        if (date !== day()) {
            alert('This draft is from a previous day. Use Records to enter it with the correct date.');
            return;
        }
        sheet(quickSheet(s, kind, afterCountField()), 'Review draft');
        const form = root.querySelector('#quick');
        for (const key of ['amount', 'note', 'cost', 'linkId']) {
            const input = form.querySelector('[name=' + key + ']');
            if (input && values.has(key))
                input.value = String(values.get(key));
        }
        form.querySelector('details').open = true;
        dirty = true;
        draftGuard.mark('quick');
    }
    const update = async (next, resetBackup = false, added = [], message = 'Changes saved in this workspace.') => {
        if (busy)
            return;
        if (storageBlocked) {
            error = 'Saving is blocked. Reload the workspace to recover current records before making changes.';
            const feedback = root.querySelector('#feedback');
            if (root.querySelector('dialog form')) {
                const form = root.querySelector('dialog form');
                form.querySelector('.form-error')?.remove();
                form.insertAdjacentHTML('afterbegin', `<p role="alert" class="error form-error">${esc(error)}</p>`);
            }
            else if (feedback)
                feedback.innerHTML = `<div role="alert" class="error">${esc(error)}</div>`;
            else
                render();
            return;
        }
        busy = true;
        try {
            await workspace.commit(next);
            channel?.postMessage('changed');
            if (resetBackup || s.demo !== next.demo || s.business.openingDate !== next.business.openingDate)
                clearBackup();
            undoIds = added;
            if (resetBackup || root.querySelector('#quick'))
                recovery = null;
            if (root.querySelector('#book')) {
                purchase = withdraw = 0;
                tab = 'home';
            }
            s = next;
            initialized = true;
            dirty = false;
            draftGuard.clear();
            if (projection && !(s.goals ?? []).some((g) => g.id === projection.goalId))
                projection = null;
            error = '';
            notice = resetBackup ? '' : message;
            editing = null;
            onboarding = false;
            answer = [];
            render();
        }
        catch (e) {
            if (e instanceof WorkspaceConflict) {
                invalidate();
                return;
            }
            error = String(e.message || e);
            const feedback = root.querySelector('#feedback');
            if (root.querySelector('dialog form')) {
                const form = root.querySelector('dialog form');
                form.querySelector('.form-error')?.remove();
                form.insertAdjacentHTML('afterbegin', `<p role="alert" class="error form-error">${esc(error)}</p>`);
            }
            else if (feedback)
                feedback.innerHTML = `<div role="alert" class="error">${esc(error)}</div>`;
            else
                render();
        }
        finally {
            busy = false;
        }
    };
    const syncWorkspace = () => {
        s = workspace.displayState();
        initialized = workspace.state !== null;
        storageBlocked = workspace.phase === 'blocked';
    };
    const canDiscard = (keep) => {
        const ok = draftGuard.allow(() => confirm('You have unsaved entries. Discard them?'), keep);
        if (ok)
            dirty = draftGuard.dirty;
        return ok;
    };
    const markDirty = (event) => {
        const target = event.target;
        if (target.id === 'trial') {
            const amount = Number(target.value);
            root.querySelector('#trial-price').textContent = '₦' + amount.toLocaleString('en-NG');
            root.querySelector('#trial-result').textContent = trialResult(amount);
            return;
        }
        if (!root.contains(target) || workspace.phase === 'locked' || workspace.phase === 'loading')
            return;
        const form = target.closest('form');
        if (form?.id === 'simulation') {
            const pending = root.querySelector('#simulation-pending');
            if (pending)
                pending.hidden = false;
            const book = root.querySelector('[data-book]');
            if (book)
                book.hidden = true;
            root.querySelector('.decision-output')?.classList.add('results-stale');
        }
        if (form?.id === 'assistant-confirm' && target.name !== 'confirmed') {
            const confirmation = form.querySelector('[name=confirmed]');
            if (confirmation)
                confirmation.checked = false;
            syncDraft();
        }
        if (form &&
            /^(quick|guide|book|record|close|setup|obligation|business|reconcile|reserve|goal-create|goal-add-.*|goal-release-.*|settle-.*|due-.*|pay-.*|assistant-draft|assistant-confirm|simulation)$/.test(form.id)) {
            dirty = true;
            draftGuard.mark(form.id);
        }
    };
    const beforeLeave = (event) => {
        if (dirty || recovery || busy || workspace.busy) {
            event.preventDefault();
            event.returnValue = '';
        }
    };
    const secureWorkspace = async (password, repeat) => {
        if (password !== repeat)
            throw Error('Passphrases do not match.');
        busy = true;
        try {
            if (workspace.protected)
                await workspace.changePassphrase(password);
            else
                await workspace.protect(password);
            channel?.postMessage('changed');
            syncWorkspace();
            error = '';
            notice = 'Workspace encryption saved.';
            lastActivity = Date.now();
            dirty = false;
            draftGuard.clear();
        }
        catch (e) {
            if (e instanceof WorkspaceConflict) {
                invalidate();
                return;
            }
            error = e.message;
        }
        finally {
            busy = false;
            render();
        }
    };
    const unlockWorkspace = async (password) => {
        busy = true;
        try {
            await workspace.unlock(password);
            syncWorkspace();
            error = '';
            notice = 'Workspace unlocked.';
            lastActivity = Date.now();
            lockMessage = '';
            dirty = false;
            draftGuard.clear();
            tab = 'home';
        }
        catch (e) {
            error = e.message;
        }
        finally {
            busy = false;
            render();
            if (workspace.phase === 'ready') {
                dirty = false;
                draftGuard.clear();
                lastActivity = Date.now();
            }
        }
    };
    const lockWorkspace = (automatic = false) => {
        if (!automatic && !canDiscard())
            return;
        try {
            workspace.lock();
            recovery = null;
            undoIds = [];
            lockMessage = automatic
                ? 'Locked after inactivity. Saved records are intact; any unsaved inputs were discarded.'
                : '';
            s = empty();
            initialized = false;
            draft = null;
            assistantText = '';
            draftId = '';
            answer = [];
            questionText = '';
            questionAmount = '';
            recordQuery = '';
            recordKind = 'all';
            recordPage = 0;
            reportFrom = '';
            reportTo = '';
            projection = null;
            restoreDraft = null;
            editing = null;
            onboarding = false;
            purchase = 0;
            withdraw = 0;
            tab = 'home';
            error = '';
            notice = '';
            dirty = false;
            draftGuard.clear();
            render();
            dirty = false;
            draftGuard.clear();
            root.querySelector('#workspace-unlock input')?.focus();
        }
        catch (e) {
            error = e.message;
            render();
        }
    };
    const checkIdle = () => {
        if (disposed ||
            busy ||
            workspace.busy ||
            !workspace.protected ||
            (workspace.phase !== 'ready' && workspace.phase !== 'blocked') ||
            Date.now() - lastActivity < 300000)
            return false;
        lockWorkspace(true);
        return true;
    };
    const activity = (event) => {
        if (checkIdle()) {
            event.stopImmediatePropagation();
            if (event.cancelable)
                event.preventDefault();
            return;
        }
        if (event.isTrusted && !document.hidden)
            lastActivity = Date.now();
    };
    const onVisibility = () => {
        if (!document.hidden && !workspace.busy)
            void verify();
        checkIdle();
    };
    const idleTimer = window.setInterval(() => {
        checkIdle();
        if (!channel && !document.hidden && !workspace.busy)
            void verify();
    }, 5000);
    const requestPersistence = async () => {
        const status = root.querySelector('#persistence-status');
        if (!status)
            return;
        try {
            if (!navigator.storage?.persist) {
                status.textContent = 'This browser does not offer persistent storage. Keep a backup.';
                return;
            }
            const granted = await navigator.storage.persist();
            status.textContent = granted
                ? 'Browser storage protection is enabled. Backups are still necessary.'
                : 'The browser did not grant persistent storage. Export regular backups.';
        }
        catch {
            status.textContent = 'Storage protection could not be enabled. Keep a backup.';
        }
    };
    const lockedBackup = async () => {
        if (busy)
            return;
        const status = root.querySelector('#locked-backup-status');
        busy = true;
        try {
            const payload = await workspace.exportLockedBackup();
            const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = 'margin-encrypted-recovery-' + day() + '.json';
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            if (status)
                status.textContent =
                    'Encrypted download requested. Confirm the file is saved and keep the original passphrase.';
        }
        catch (e) {
            if (status)
                status.textContent = e.message;
        }
        finally {
            busy = false;
        }
    };
    const focusSection = (id) => {
        const target = document.getElementById(id);
        if (!target || !root.contains(target))
            return;
        for (let parent = target.parentElement; parent && root.contains(parent); parent = parent.parentElement) {
            if (parent instanceof HTMLDetailsElement)
                parent.open = true;
        }
        target.tabIndex = -1;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'start' });
    };
    const readEditedDraft = (form) => {
        if (!draft)
            throw Error('No transaction draft.');
        const f = new FormData(form), get = (name) => String(f.get(name) ?? '');
        return validateDraft({
            issues: draft.issues,
            rows: draft.rows.map((_, i) => {
                const kind = get('kind-' + i), cost = get('cost-' + i).trim();
                return {
                    kind,
                    amount: minor(get('amount-' + i)),
                    note: get('note-' + i),
                    ...(['sale', 'creditSale'].includes(kind) && cost !== '' ? { cost: minor(cost) } : {}),
                };
            }),
        });
    };
    const syncDraft = () => {
        const form = root.querySelector('#assistant-confirm');
        if (!form)
            return;
        for (const wrap of form.querySelectorAll('[data-draft-cost]')) {
            const kind = form.querySelector('[name="kind-' + wrap.dataset.draftCost + '"]')?.value;
            const show = kind === 'sale' || kind === 'creditSale';
            wrap.hidden = !show;
            const field = wrap.querySelector('input');
            if (field)
                field.disabled = !show;
        }
        const total = form.querySelector('#draft-movement');
        if (total) {
            try {
                total.textContent = money(draftCashChange(readEditedDraft(form)));
            }
            catch {
                total.textContent = 'Check the amounts';
            }
        }
    };
    const syncDailyClose = () => {
        const form = root.querySelector('#close'), guidance = root.querySelector('#close-guidance');
        if (!form || !guidance)
            return;
        const date = String(new FormData(form).get('date') ?? '');
        const closed = (s.closes ?? []).some((c) => c.date === date);
        const recorded = s.entries.filter((e) => e.date === date && ['sale', 'creditSale', 'stock', 'expense', 'withdrawal'].includes(e.kind));
        const blocked = closed || recorded.length > 0;
        const totals = form.querySelector('.close-totals'), button = form.querySelector('button');
        if (totals)
            totals.hidden = blocked;
        if (button)
            button.disabled = blocked;
        guidance.textContent = closed
            ? 'This date already has a saved daily summary. Reopen it below if you need to correct it.'
            : recorded.length
                ? recorded.length +
                    ' individual record(s) already exist for this date. Review them in transaction history; do not enter them again.'
                : 'Enter today’s totals once. If you already counted your actual balance, confirm it again after saving.';
    };
    const syncRecordFields = () => {
        const kind = root.querySelector('#record [name=kind]')?.value;
        const cost = root.querySelector('#record [name=cost]'), due = root.querySelector('#record [name=dueDate]');
        const sale = kind === 'sale' || kind === 'creditSale', credit = kind === 'creditSale' || kind === 'creditStock';
        if (cost) {
            cost.disabled = !sale;
            const wrapper = cost.closest('.sale-details');
            if (wrapper)
                wrapper.hidden = !sale;
        }
        if (due) {
            due.disabled = !credit;
            due.required = kind === 'creditStock';
            const wrapper = due.closest('.credit-details');
            if (wrapper)
                wrapper.hidden = !credit;
        }
    };
    let navigation = 0;
    const handler = async (event) => {
        const t = event.target.closest('button');
        if (!t || !root.contains(t))
            return;
        const a = t.dataset;
        if (busy)
            return;
        if (a.dismiss !== undefined) {
            dismiss();
            return;
        }
        if (a.fill) {
            const amount = root.querySelector('#quick [name=amount]');
            amount.value = a.fill;
            amount.dispatchEvent(new Event('input', { bubbles: true }));
            amount.focus();
            return;
        }
        if (a.addBill !== undefined) {
            const list = root.querySelector('#bills');
            list.insertAdjacentHTML('beforeend', paymentRow());
            list.lastElementChild?.querySelector('input')?.focus();
            return;
        }
        if (a.removeBill !== undefined) {
            t.closest('.plan-bill')?.remove();
            return;
        }
        if (a.back !== undefined) {
            t.closest('form')?.querySelector('.form-error')?.remove();
            showStep(t.closest('form'), step - 1);
            return;
        }
        if (a.example && s.demo) {
            const form = root.querySelector('#simulation');
            const stock = form.querySelector('[name=purchase]');
            stock.value = a.example;
            form.querySelector('[name=withdraw]').value = '0';
            stock.dispatchEvent(new Event('input', { bubbles: true }));
            form.requestSubmit();
            return;
        }
        if (a.retry !== undefined) {
            const input = root.querySelector('#simulation [name=purchase]');
            input.focus();
            input.select();
            return;
        }
        if (a.lockedBackup !== undefined) {
            void lockedBackup();
            return;
        }
        if (a.amount !== undefined) {
            const amount = root.querySelector('#record [name=amount]');
            if (amount) {
                amount.value = a.amount;
                dirty = true;
                draftGuard.mark('record');
                amount.focus();
            }
            return;
        }
        if (a.persistStorage !== undefined) {
            void requestPersistence();
            return;
        }
        if (a.lockWorkspace !== undefined) {
            lockWorkspace();
            return;
        }
        if (a.horizon && workspace.phase === 'ready' && (!(await verify()) || busy || !root.contains(t)))
            return;
        if (a.horizon) {
            const n = Number(a.horizon);
            if ([7, 30, 90].includes(n)) {
                horizon = n;
                const results = root.querySelector('#decision-results'), homeChart = root.querySelector('#home-chart');
                if (results) {
                    results.innerHTML = decisionResults(s, purchase, withdraw, horizon, drop, rise);
                    const detail = results.querySelector('.exploratory-results');
                    if (detail)
                        detail.open = true;
                }
                if (homeChart) {
                    const value = root.querySelector('.runway strong');
                    if (value)
                        value.textContent = runway(forecast(s, { horizon }), horizon);
                    homeChart.innerHTML = chart(s, horizon, 20, 15);
                    for (const button of root.querySelectorAll('[data-horizon]')) {
                        const active = Number(button.dataset.horizon) === n;
                        button.classList.toggle('selected', active);
                        button.setAttribute('aria-pressed', String(active));
                    }
                }
            }
            return;
        }
        if (Object.keys(a).length &&
            a.history === undefined &&
            a.export === undefined &&
            a.reportCsv === undefined &&
            !canDiscard())
            return;
        if (a.fast ||
            a.book !== undefined ||
            a.guide !== undefined ||
            a.resume !== undefined ||
            a.undo !== undefined) {
            if (!(await verify()) || busy || !root.contains(t) || root.querySelector('dialog'))
                return;
            if (a.resume !== undefined) {
                resumeDraft();
                return;
            }
            if (a.fast) {
                if (recovery?.kind === a.fast) {
                    resumeDraft();
                    return;
                }
                if (recovery) {
                    if (!confirm('Discard your unsaved ' +
                        quickLabels[recovery.kind].toLowerCase() +
                        ' and start a different entry?'))
                        return;
                    recovery = null;
                    root.querySelector('.resume')?.remove();
                }
                sheet(quickSheet(s, a.fast, afterCountField()), 'Quick entry');
                return;
            }
            if (a.guide !== undefined) {
                step = 0;
                sheet(guide(s), 'Forecast setup');
                return;
            }
            if (a.undo !== undefined && undoIds.length) {
                if (confirm('Undo this entry? The correction stays in your history. Check your balance again afterwards.'))
                    void update(undoEntries(s, undoIds), false, [], 'Entry undone. Check your balance to refresh estimates.');
                return;
            }
            if (a.book !== undefined && !t.hidden && (purchase || withdraw)) {
                sheet(`<form id="book"><h2>Record completed spending</h2>${purchase ? '<p>Stock purchase · ' + money(purchase) + '</p>' : ''}${withdraw ? '<p>Money taken home · ' + money(withdraw) + '</p>' : ''}<p>Today’s cash will decrease by <b>${money(purchase + withdraw)}</b>. No payment will be sent.</p>${afterCountField()}<label class="check"><input type="checkbox" name="done" required> I already spent this money and haven’t recorded it yet.</label><button class="primary">Save to records</button></form>`, 'Confirm completed spending');
                return;
            }
        }
        if (a.forget !== undefined) {
            if (confirm('Discard this unsaved entry?')) {
                recovery = null;
                render();
            }
            return;
        }
        if (a.cancelRestore !== undefined) {
            restoreDraft = null;
            error = '';
            render();
            return;
        }
        if (a.confirmRestore !== undefined && restoreDraft) {
            const next = prepareRestoredState(restoreDraft);
            void update(next, true).then(() => {
                if (s === next) {
                    restoreDraft = null;
                    draft = null;
                    assistantText = '';
                    answer = [];
                    projection = null;
                    recordQuery = '';
                    recordKind = 'all';
                    recordPage = 0;
                    reportFrom = '';
                    reportTo = '';
                    tab = 'home';
                    purchase = 0;
                    withdraw = 0;
                    render();
                }
            });
            return;
        }
        if (a.clearFilter !== undefined) {
            recordQuery = '';
            recordKind = 'all';
            recordPage = 0;
            render();
            return;
        }
        if (a.page !== undefined) {
            recordPage = Math.max(0, Number(a.page) || 0);
            render();
            return;
        }
        if (a.startSetup !== undefined) {
            onboarding = true;
            error = '';
            render();
            return;
        }
        if (a.trySample !== undefined) {
            tab = 'home';
            void update(sample(), true);
            return;
        }
        if (a.clearDraft !== undefined) {
            draft = null;
            assistantText = '';
            render();
            return;
        }
        if (a.setupCancel !== undefined) {
            onboarding = false;
            render();
            return;
        }
        if (a.close !== undefined) {
            tab = 'records';
            editing = null;
            render();
            root.querySelector('#daily-close')?.scrollIntoView({ block: 'start' });
            return;
        }
        if (a.history !== undefined) {
            const form = root.querySelector('#business');
            if (!form)
                return;
            const h = suggestActivity(s, new FormData(form).getAll('reviewedDay').map(String));
            if (!h) {
                const feedback = root.querySelector('#feedback');
                if (feedback)
                    feedback.innerHTML =
                        '<div role="alert" class="error">Review all seven completed days before using suggestions.</div>';
                return;
            }
            for (const [k, v] of Object.entries(h)) {
                const input = form.querySelector('[name="' + k + '"]');
                if (input)
                    input.value = String(val(v));
            }
            dirty = true;
            draftGuard.mark('business');
            const feedback = root.querySelector('#feedback');
            if (feedback)
                feedback.innerHTML =
                    '<div role="status" class="saved-notice">Suggested amounts filled in. Review them and save business inputs to apply.</div>';
            return;
        }
        if (a.reopen) {
            if (confirm('Convert this summary to individual records? Amounts and linked repayments stay intact. Edit the entries in Transaction history, then confirm your balance.'))
                void update(reopenClose(s, a.reopen));
            return;
        }
        if (a.tab) {
            const request = ++navigation;
            if (a.tab !== 'settings' &&
                a.tab !== 'records' &&
                workspace.phase === 'ready' &&
                (!(await verify()) || request !== navigation || busy || !root.contains(t)))
                return;
            answer = [];
            notice = '';
            error = '';
            onboarding = false;
            tab = a.tab;
            editing = null;
            render();
            root.querySelector('main h1')?.focus({ preventScroll: true });
            window.scrollTo(0, 0);
            if (a.focus)
                focusSection(a.focus);
            return;
        }
        if (a.edit) {
            editing = a.edit;
            tab = 'records';
            render();
            root.querySelector('#record')?.scrollIntoView({ block: 'start' });
            root.querySelector('#record [name=amount]')?.focus({ preventScroll: true });
            return;
        }
        if (a.cancel !== undefined) {
            editing = null;
            render();
            return;
        }
        if (a.delete) {
            const reason = prompt('Why are you deleting this record?');
            if (reason) {
                try {
                    void update(correctRecord(s, a.delete, null, reason));
                }
                catch (e) {
                    error = e.message;
                    render();
                }
            }
            return;
        }
        if (a.removeOb && confirm('Cancel this unpaid commitment? Use Pay if you have paid it.')) {
            void update({ ...s, obligations: s.obligations.filter((o) => o.id !== a.removeOb) });
            return;
        }
        if (a.demo !== undefined || a.new !== undefined) {
            if (confirm('Replace this local workspace? Export a backup first if you need it.')) {
                draft = null;
                assistantText = '';
                answer = [];
                if (a.new !== undefined) {
                    onboarding = true;
                    tab = 'home';
                    error = '';
                    render();
                }
                else {
                    tab = 'home';
                    void update(sample(), true);
                }
            }
            return;
        }
        if (a.reportCsv !== undefined) {
            try {
                const csv = reportCsv(s, a.from ?? '', a.to ?? '');
                const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
                const link = document.createElement('a');
                link.href = url;
                link.download = 'margin-report-' + a.from + '-' + a.to + '.csv';
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
            catch (e) {
                error = e.message;
                render();
            }
            return;
        }
        if (a.export !== undefined) {
            if (workspace.protected && !confirm('This JSON backup is not encrypted. Export it anyway?'))
                return;
            try {
                const url = URL.createObjectURL(new Blob([encodeBackup(s)], { type: 'application/json' }));
                const link = document.createElement('a');
                link.href = url;
                link.download = 'margin-backup-' + day() + '.json';
                link.click();
                noteBackup();
                const backupStatus = root.querySelector('#backup-date');
                if (backupStatus)
                    backupStatus.textContent = backupLabel();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
            catch (e) {
                error = e.message;
                render();
            }
        }
    };
    const remoteDraft = async (text, token) => {
        busy = true;
        error = '';
        try {
            const r = await fetch('/api/assistant', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                body: JSON.stringify({ text }),
                signal: AbortSignal.timeout(25000),
            });
            if (!r.ok)
                throw Error('AI interpretation unavailable. Check the server configuration or use local entry.');
            draft = validateDraft(await r.json());
            draftOrigin = 'AI';
            dirty = false;
            draftGuard.clear();
        }
        catch (e) {
            error = e.message;
            draft = null;
        }
        finally {
            busy = false;
            render();
        }
    };
    const encryptedExport = async (password) => {
        busy = true;
        try {
            const text = await encodeEncryptedBackup(s, password);
            const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = 'margin-encrypted-' + day() + '.json';
            link.click();
            noteBackup();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            error = '';
            notice = 'Encrypted backup exported. Keep your passphrase separately.';
        }
        catch (e) {
            error = e.message;
        }
        finally {
            busy = false;
            render();
        }
    };
    const submit = async (event) => {
        const form = event.target;
        if (!form.id)
            return;
        event.preventDefault();
        if (busy)
            return;
        if (/^(simulation|assistant-chat|assistant-question|goal-add-.*)$/.test(form.id)) {
            if (!(await verify()) || busy || !root.contains(form))
                return;
        }
        if (!canDiscard(form.id))
            return;
        const f = new FormData(form), get = (k) => String(f.get(k) ?? ''), m = (k) => minor(get(k)), opt = (k) => (get(k).trim() === '' ? null : m(k));
        try {
            if (form.closest('dialog') && form.closest('dialog')?.dataset.opened !== day())
                throw Error('The date changed. Close this form and review the correct date before recording.');
            if (form.id === 'guide') {
                if (step === 2) {
                    for (const value of f.getAll('billAmount'))
                        if (!minor(String(value)))
                            throw Error('Enter a positive payment amount or remove the payment.');
                    if (f.getAll('billName').some((v) => !String(v).trim()))
                        throw Error('Name every payment so you can identify it.');
                }
                form.querySelector('.form-error')?.remove();
                if (step < 3) {
                    showStep(form, step + 1);
                    return;
                }
                form.querySelectorAll('fieldset').forEach((el) => (el.disabled = false));
                const data = new FormData(form);
                form.querySelectorAll('fieldset').forEach((el, i) => (el.disabled = i !== step));
                const planned = finishGuide(s, data, id);
                tab = 'home';
                void update(planned, false, [], decision(planned) ? 'Your forecast is ready.' : 'Plan saved. Complete the remaining checks below.');
                return;
            }
            if (form.id === 'quick' || form.id === 'book') {
                if (form.id === 'book' && !decision(s, purchase, withdraw)?.affordable)
                    throw Error('Check affordability again before recording.');
                if (form.id === 'book' && !f.has('done'))
                    throw Error('Confirm the completed spending.');
                if (s.closes?.some((c) => c.date === day()) && form.dataset.kind !== 'collection')
                    throw Error('Today already has a daily summary. Reopen it in Records first.');
                const rows = form.id === 'quick'
                    ? [quickEntry(s, form.dataset.kind, f, id())]
                    : completedEntries(purchase, withdraw, id);
                if (!rows.length)
                    throw Error('Check your amounts first.');
                const updated = appendEntries(s, rows, s.closes, f.has('afterCount'));
                void update(updated, false, rows.map((e) => e.id), rows.map((e) => kinds[e.kind] + ' ' + money(e.amount)).join(' · ') + ' saved.');
                return;
            }
            if (form.id === 'workspace-unlock') {
                void unlockWorkspace(get('password'));
                return;
            }
            if (form.id === 'workspace-protect') {
                if (get('password') !== get('repeat'))
                    throw Error('Passphrases do not match.');
                if (!canDiscard())
                    return;
                void secureWorkspace(get('password'), get('repeat'));
                return;
            }
            if (form.id === 'encrypted-export') {
                void encryptedExport(get('password'));
                return;
            }
            const next = structuredClone(s);
            if (form.id === 'report-period') {
                report(s, get('from'), get('to'));
                reportFrom = get('from');
                reportTo = get('to');
                error = '';
                render();
                return;
            }
            else if (form.id === 'record-filter') {
                recordQuery = get('query').trim().slice(0, 100);
                recordKind = Object.hasOwn(kinds, get('kind')) ? get('kind') : 'all';
                recordPage = 0;
                render();
                return;
            }
            else if (form.id === 'goal-create') {
                void update(createGoal(s, { id: id(), name: get('name'), target: m('target'), created: day() }));
                return;
            }
            else if (form.id.startsWith('goal-add-') || form.id.startsWith('goal-release-')) {
                const amount = m('amount') * (form.id.startsWith('goal-release-') ? -1 : 1);
                const proposed = allocate(s, form.dataset.target ?? '', amount, id());
                if (amount > 0 && !confirm(allocationPreview(proposed, amount)))
                    return;
                void update(proposed);
                return;
            }
            else if (form.id.startsWith('goal-plan-')) {
                const goalId = form.dataset.target ?? '', monthly = m('monthly');
                goalProjection(s, goalId, monthly);
                projection = { goalId, monthly };
                error = '';
                render();
                return;
            }
            else if (form.id === 'assistant-draft') {
                assistantText = get('text');
                draftDate = get('date');
                draftId = id();
                draft = null;
                error = '';
                if (/\btoday\b/i.test(assistantText) && draftDate !== day())
                    throw Error('The selected date conflicts with the word today.');
                const remote = event.submitter?.getAttribute('value') === 'remote';
                if (remote) {
                    if (!f.has('consent') || !get('token').trim())
                        throw Error('Explicit consent and an access token are required for AI.');
                    void remoteDraft(assistantText, get('token'));
                    return;
                }
                draft = localDraft(assistantText);
                draftOrigin = 'Local';
                dirty = false;
                draftGuard.clear();
                render();
                return;
            }
            else if (form.id === 'assistant-confirm') {
                if (!draft || !f.has('confirmed'))
                    throw Error('Review and confirm the draft first.');
                const reviewed = readEditedDraft(form);
                const next = applyDraft(s, reviewed, draftDate, draftId, f.has('afterCount'));
                void update(next).then(() => {
                    if (s === next) {
                        draft = null;
                        assistantText = '';
                        answer = [];
                        tab = 'records';
                        render();
                    }
                });
                return;
            }
            else if (form.id === 'assistant-chat') {
                questionText = get('question');
                const route = routeQuestion(questionText);
                answer = route
                    ? explain(s, route.topic, route.amount ?? 0)
                    : [
                        'That question is not supported yet. Try asking about cash runway, profit, savings, restocking or withdrawals, or choose a question below.',
                    ];
                error = '';
                render();
                return;
            }
            else if (form.id === 'assistant-question') {
                question = get('topic');
                questionAmount = get('amount');
                if (['restock', 'withdrawal'].includes(question) && !opt('amount'))
                    throw Error('Enter the proposed amount.');
                answer = explain(s, question, opt('amount') ?? 0);
                error = '';
                render();
                return;
            }
            else if (form.id === 'setup') {
                const fresh = empty();
                fresh.business = {
                    ...fresh.business,
                    name: get('name'),
                    openingCash: m('cash') + m('bank'),
                    reserve: 0,
                    reserveReviewed: false,
                    balanceCheckedOn: day(),
                    balanceCheckedAt: new Date().toISOString(),
                };
                tab = 'home';
                void update(fresh, true);
                return;
            }
            else if (form.id === 'close') {
                void update(recordClose(s, {
                    id: id(),
                    date: get('date'),
                    cashSales: m('cashSales'),
                    creditSales: m('creditSales'),
                    stock: m('stock'),
                    expenses: m('expenses'),
                    withdrawal: m('withdrawal'),
                    cost: opt('cost'),
                }));
                return;
            }
            else if (form.id.startsWith('pay-')) {
                void update(recordPayment(s, form.dataset.target ?? '', get('kind'), id(), f.has('afterCount')));
                return;
            }
            else if (form.id.startsWith('settle-')) {
                const target = debts(s).find((e) => e.id === form.dataset.target);
                if (!target || !m('amount') || m('amount') > target.remaining)
                    throw Error('Enter an amount within the outstanding balance.');
                void update(appendEntries(s, [
                    {
                        id: id(),
                        date: day(),
                        kind: target.kind === 'creditSale' ? 'collection' : 'supplierPayment',
                        amount: m('amount'),
                        linkId: target.id,
                        note: 'Settlement: ' + (target.note || kinds[target.kind]).slice(0, 175),
                    },
                ], s.closes, f.has('afterCount')));
                return;
            }
            else if (form.id.startsWith('due-')) {
                const target = next.entries.find((e) => e.id === form.dataset.target && e.kind === 'creditStock');
                if (!target)
                    throw Error('Supplier debt not found.');
                target.dueDate = get('dueDate');
            }
            else if (form.id === 'record') {
                const kind = get('kind');
                const amount = m('amount');
                if (!amount)
                    throw Error('Amount must be greater than zero.');
                if (kind === 'creditStock' && !get('dueDate'))
                    throw Error('Enter the supplier payment due date.');
                const previous = s.entries.find((e) => e.id === editing);
                if (previous?.closeId)
                    throw Error('Reopen the daily close to change these records.');
                const entry = {
                    id: editing ?? id(),
                    kind,
                    amount,
                    date: get('date'),
                    note: get('note'),
                    ...(['collection', 'supplierPayment'].includes(kind) && get('linkId')
                        ? { linkId: get('linkId') }
                        : {}),
                    ...(['creditSale', 'creditStock'].includes(kind) && get('dueDate')
                        ? { dueDate: get('dueDate') }
                        : {}),
                    ...((kind === 'sale' || kind === 'creditSale') && get('cost') !== '' ? { cost: m('cost') } : {}),
                };
                if (editing) {
                    if (previous?.linkId &&
                        entry.linkId &&
                        previous.linkId !== entry.linkId &&
                        !confirm('Move this repayment to a different credit record? This changes both outstanding balances.'))
                        return;
                    void update(correctRecord(s, editing, entry, get('reason')));
                    return;
                }
                void update(appendEntries(s, [entry], s.closes, f.has('afterCount')), false, [entry.id]);
                return;
            }
            else if (form.id === 'obligation') {
                next.obligations.push({ id: id(), date: get('date'), amount: m('amount'), note: get('note') });
            }
            else if (form.id === 'reserve') {
                next.business.reserve = m('reserve');
                next.business.reserveReviewed = true;
            }
            else if (form.id === 'business') {
                if ((s.entries.length || (s.closes ?? []).length) &&
                    (m('opening') !== s.business.openingCash || get('openingDate') !== s.business.openingDate))
                    throw Error('Opening values are locked after recording activity. Check your actual balance instead.');
                next.business = {
                    ...next.business,
                    ...(m('opening') !== s.business.openingCash || get('openingDate') !== s.business.openingDate
                        ? { balanceReviewRequired: true }
                        : {}),
                    name: get('name'),
                    openingCash: m('opening'),
                    openingDate: get('openingDate'),
                    dailyReceipts: opt('dailyReceipts'),
                    dailyStock: opt('dailyStock'),
                    dailyExpenses: opt('dailyExpenses'),
                    obligationsComplete: f.has('complete'),
                };
            }
            else if (form.id === 'reconcile') {
                void update(reconcile(s, m('actual'), id(), get('reason')));
                return;
            }
            else if (form.id === 'simulation') {
                const p = opt('purchase') ?? 0, w = opt('withdraw') ?? 0, dd = Number(get('drop')), rr = Number(get('rise'));
                if (!Number.isInteger(dd) || !Number.isInteger(rr) || dd < 0 || dd > 100 || rr < 0 || rr > 100)
                    throw Error('Enter percentages from 0 to 100.');
                purchase = p;
                withdraw = w;
                drop = dd;
                rise = rr;
                draftGuard.saved('simulation');
                dirty = draftGuard.dirty;
                error = '';
                const results = root.querySelector('#decision-results');
                if (results) {
                    const wasOpen = !!results.querySelector('.exploratory-results[open]');
                    results.innerHTML = decisionResults(s, purchase, withdraw, horizon, drop, rise);
                    const detail = results.querySelector('.exploratory-results');
                    if (detail)
                        detail.open = wasOpen;
                    root.querySelector('.decision-output')?.classList.remove('results-stale');
                    const pending = root.querySelector('#simulation-pending');
                    if (pending)
                        pending.hidden = true;
                    const book = root.querySelector('[data-book]');
                    if (book)
                        book.hidden = !(p || w) || !decision(s, p, w)?.affordable;
                    if (window.innerWidth <= 680)
                        results.scrollIntoView({ block: 'start' });
                    form.querySelector('.form-error')?.remove();
                }
                return;
            }
            void update(next);
        }
        catch (e) {
            error = e.message;
            const existing = form.querySelector('.form-error');
            existing?.remove();
            const alert = document.createElement('p');
            alert.className = 'error form-error';
            alert.setAttribute('role', 'alert');
            alert.tabIndex = -1;
            alert.textContent = error;
            form.prepend(alert);
            alert.focus({ preventScroll: true });
            alert.scrollIntoView({ block: 'nearest' });
        }
    };
    const change = async (event) => {
        const t = event.target;
        if (t.closest('#record') && t.name === 'kind')
            syncRecordFields();
        if (t.closest('#close') && t.name === 'date')
            syncDailyClose();
        if (t.id !== 'restore' || !t.files?.[0] || busy || storageBlocked)
            return;
        if (!canDiscard()) {
            t.value = '';
            return;
        }
        busy = true;
        try {
            if (t.files[0].size > BACKUP_FILE_LIMIT)
                throw Error('Backup exceeds the supported file size.');
            const password = root.querySelector('#restore-password')?.value ?? '';
            restoreDraft = await decodeBackupFile(await t.files[0].text(), password);
            error = '';
        }
        catch (e) {
            restoreDraft = null;
            error = e.message;
        }
        finally {
            busy = false;
            render();
        }
    };
    const closeMenu = (event) => {
        const menu = root.querySelector('.mobile-menu[open], .more[open]');
        if (!menu)
            return;
        if (event.type === 'keydown') {
            if (event.key !== 'Escape')
                return;
            menu.open = false;
            menu.querySelector('summary')?.focus();
        }
        else if (event.target instanceof Node && !menu.contains(event.target)) {
            menu.open = false;
        }
    };
    for (const type of ['pointerdown', 'keydown', 'input', 'touchstart'])
        window.addEventListener(type, activity, true);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onVisibility);
    root.addEventListener('input', markDirty);
    root.addEventListener('change', markDirty);
    window.addEventListener('beforeunload', beforeLeave);
    root.addEventListener('keydown', closeMenu);
    root.addEventListener('click', closeMenu);
    root.addEventListener('click', handler);
    root.addEventListener('submit', submit);
    root.addEventListener('change', change);
    root.innerHTML =
        '<div class="launch-screen" role="status"><div class="launch-inner"><img src="./icon.svg" width="112" height="112" alt=""><div class="launch-wordmark">margin<span>.</span></div><p>Know before you <strong>spend.</strong></p><span class="launch-progress" aria-hidden="true"></span><small>Opening your workspace…</small></div></div>';
    const minimumLaunch = new Promise((resolve) => setTimeout(resolve, 1500));
    const workspaceReady = workspace
        .open()
        .then(() => {
        if (!disposed)
            syncWorkspace();
    })
        .catch((e) => {
        storageBlocked = true;
        error = 'Local storage unavailable (writes disabled): ' + e.message;
    });
    void Promise.all([minimumLaunch, workspaceReady]).then(render);
    return () => {
        disposed = true;
        channel?.close();
        window.clearInterval(idleTimer);
        for (const type of ['pointerdown', 'keydown', 'input', 'touchstart'])
            window.removeEventListener(type, activity, true);
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pageshow', onVisibility);
        root.removeEventListener('input', markDirty);
        root.removeEventListener('change', markDirty);
        window.removeEventListener('beforeunload', beforeLeave);
        root.removeEventListener('keydown', closeMenu);
        root.removeEventListener('click', closeMenu);
        root.removeEventListener('click', handler);
        root.removeEventListener('submit', submit);
        root.removeEventListener('change', change);
    };
}
