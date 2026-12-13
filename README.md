# Margin

**Know before you spend.** Margin is a local-first financial decision tool for microbusinesses. Built from scratch for Zura Hack: Beta Edition (fintech and payments). It helps an owner understand cash runway, profit, restocking affordability, protected savings and downside scenarios. It is a planning prototype, not a bank, investment platform or guarantee of financial safety.

## Try it

**Live application:** [exploremargin.vercel.app](https://exploremargin.vercel.app).

### Can Ada afford ₦120,000 of stock?

Ada has ₦260,000 in cash and a ₦25,000 operating profit. Her rent and supplier bill are due soon. In **Explore sample business → Decisions**, compare ₦120,000 with ₦60,000. Under slower sales, one choice puts cash ₦18,250 below her emergency target on day 10. The other leaves ₦41,750 above it.

[Check the calculation and reproduce 60 scenarios](docs/validation.md) · [Read the demo walkthrough](docs/release-candidate.md) · [Automated checks](https://github.com/Tajudeeen/margin/actions/workflows/verify.yml)

### Run locally

The compiled web application is included. With Python installed, start the dependency-free version:

```bash
python -m http.server 8080 --directory public
```

Open `http://localhost:8080/index.html` in a current browser. Choose **Explore sample business** for an illustrative workspace or **Start my business** to enter your own records. Python is only serving static files; no financial data is sent to a backend. HTTPS or localhost is required for the service worker. Back up your records regularly.

For a temporary, standalone demo (sample data only; resets on reopening):

```bash
python scripts/build-preview.py margin-preview.html
```

This command requires `tsc` on PATH. Open the generated HTML in a browser. The standalone version uses an in-memory storage adapter and disables external AI, but runs the real compiled UI and financial calculations.

## Next.js and Vercel

```bash
npm ci
npm test
npm run build
npm run dev
```

Node 22 is recommended. Next.js redirects its homepage to the same canonical PWA shell (`/index.html`). To deploy on Vercel, import `Tajudeeen/margin` from GitHub, select the `main` production branch and name the project `margin`. The committed `vercel.json` uses Next.js, `npm ci` and `npm run build`. The designated production URL is `https://exploremargin.vercel.app`. No environment variables are needed for manual workflows and the local assistant. A static host may instead publish `public/` after `npm run preview:compile`; it has no external AI API. A manual GitHub Pages workflow is included as an alternative. The live deployment is verified independently by GitHub Actions. Deployment configuration requires an authorized Vercel account.

## Features

- Overview: estimated 30-day spending capacity, actual recorded cash, seven-day recorded profit, cash runway, protected reserve, commitments, 7-, 30- and 90-day charts and quick-entry shortcuts.
- Records: individual entries or daily summaries, debt settlements linked to the original records, scheduled payments, corrections, search, date-range reports and CSV export.
- Decisions: test extra stock purchases or owner withdrawals against expected cash flow and customizable downside assumptions. No real payment occurs.
- Savings: define minimum emergency liquidity, create virtual savings goals, earmark or release funds, and estimate time to target using fixed contributions.
- Assistant: constrained English and Nigerian Pidgin transaction parsing with explicit confirmation; supported plain-language questions route to the same deterministic engine. Unknown questions are not guessed. Manual workflows never depend on AI.
- Settings: edit assumptions, confirm known commitments, reconcile actual balance, export backups and review a restore before replacing the workspace. Restored real-business data requires new balance and commitments checks.

## Financial model

All amounts use integer kobo (NGN). Recorded operating profit = recorded revenue minus known cost of goods sold and operating expenses, before interest and tax. Credit sales increase revenue but not cash; inventory purchases are not automatically the cost of goods sold. Loans are financing, not sales. Owner withdrawals are cash outflows, not operating expenses. Unknown sale costs prevent an exact profit calculation. Missing or unrecorded activity can make all figures incomplete.

If another tab saves a change, Margin checks the stored workspace and hides outdated advice. Reload the older tab to use the updated records. Finish unsaved edits in one tab before changing another. The browser notification contains no financial data. Spending checks, assistant questions and savings additions also verify the saved snapshot before use.

The spending result separates total cash, earmarked savings and operating cash after a purchase or withdrawal, before bills. Adding savings requires confirmation after a preview of the remaining operating cash, the 30-day downside minimum and any longer-term warning. Canceling leaves the goal unchanged.

A positive 30-day spending check also warns about modeled cash shortages or reserve breaches through day 90 under expected or slower trading, with the earliest risk listed first. Payments scheduled after day 90 trigger a separate reminder. Neither warning changes the 30-day limit.

Reopening a daily summary converts its totals into editable individual entries. Linked repayments stay attached. Use Transaction history to correct the entries and then confirm your balance. To move a repayment, select the correct original credit record and confirm the move.

The 90-day view is exploratory; the reserve and savings allocation policy still uses 30 days. Longer forecasts assume unchanged daily activity and known commitments, so uncertainty increases with horizon. Forecasts use user-reviewed daily cash receipts, stock purchases, expenses and scheduled obligations. Payments are modeled before receipts; day zero covers remaining commitments today. The default conservative scenario reduces receipts by 20% and raises daily stock costs by 15%. Surplus is the minimum projected headroom above the reserve in both expected and default stress cases after excluding virtual goal earmarks. Missing data, stale real-business balance confirmations, unreviewed commitments or overdue obligations can block spending estimates. The forecast is a scenario, not a prediction or guarantee. Loans require manual repayment scheduling. Forecast assumptions are not statistically backtested.

## Optional Groq AI (restricted testers only)

Margin uses Groq's Chat Completions API for optional natural-language transaction extraction. The default is `openai/gpt-oss-20b`; set `GROQ_MODEL=openai/gpt-oss-120b` to evaluate the larger model. Create an API key at [Groq Console](https://console.groq.com/keys). Set `GROQ_API_KEY` and a random `MARGIN_AI_ACCESS_TOKEN` (at least 24 characters) in `.env.local` or Vercel's server-side environment variables. Set `MARGIN_AI_ENABLE_RESTRICTED_TESTING=true` only for a restricted tester deployment, then restart or redeploy. The previous generic provider variables `MARGIN_AI_ENDPOINT`, `MARGIN_AI_API_KEY` and `MARGIN_AI_MODEL` are replaced by the Groq configuration; no endpoint override is needed.

On the Assistant screen, enter the tester access token, explicitly consent to send the entered text to Groq, and review every draft before saving. Do not include private identifiers. The stored ledger is not sent; Groq never computes final financial results or moves money. The local assistant and manual workflows continue to work without Groq. Hosted AI also requires `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, using a dedicated Upstash Redis database. A shared atomic quota permits up to 10 requests per minute window and 100 per 24-hour window, with no business text or personal identifiers stored in Redis. Missing or unavailable quota service disables remote AI; the local assistant remains available. The shared tester access token is not per-user production authentication. Leave external AI disabled on an unrestricted public deployment. Live Groq model accuracy and account connectivity still require testing with a real key.

## Verification

```bash
npm test
python tests/static_smoke.py
pip install playwright==1.56.0
python -m playwright install chromium
python tests/preview_candidate.py
python tests/preview_recovery.py
python tests/browser_smoke.py
# After a successful npm run build:
python tests/production_smoke.py
```

The [application CI](https://github.com/Tajudeeen/margin/actions/workflows/verify.yml), [dependency audit](https://github.com/Tajudeeen/margin/actions/workflows/security.yml), and [live deployment verification](https://github.com/Tajudeeen/margin/actions/workflows/live-deployment.yml) are the release gates. The most recent completed financial suite at commit `7d3ecdb` passed 119 regression tests and six fast-check properties, plus the production build and static checks. Its browser suite stopped on an ambiguous disclosure selector; the corrected selector must pass the entire browser suite before the release is declared verified. The dependency audit and live asset/header verification passed for that commit. External AI connectivity and real-user validation remain unverified. See [release checklist](docs/release-candidate.md) for the submission gate.

## Privacy, scope and limitations

No custody, transfers, real deposits, bank connectivity, cloud sync or guaranteed investment returns. Records are stored in the browser. Application-level encryption at rest is optional and must be enabled in Settings. Plain JSON backups contain private information in plain text. Optional passphrase-protected backups use browser Web Crypto (AES-256-GCM with PBKDF2-SHA-256, 600,000 iterations, fresh salt and nonce); restore requires the original passphrase. Backup encryption alone does not encrypt the IndexedDB workspace; enable Workspace privacy separately. The standalone demo is temporary and should never contain real financial information. Scope is deliberately narrow: NGN only, no inventory valuation, manual generic commitment payments and no automated lending. Uses native CSS, direct IndexedDB and TypeScript rather than the originally proposed Tailwind/shadcn/Dexie stack. Real-user validation is still pending.

## Submission preparation

See [demo walkthrough and release checklist](docs/release-candidate.md), [design notes](docs/design.md) and the version history in Git. Credit open-source dependencies and AI coding assistance in the hackathon write-up. The code must be public and the demo posted on X with `#zurahack` and `@zura_hack` (two minutes maximum) before December 20, 2026, 11:59 PM WAT. The designated Vercel deployment is `https://exploremargin.vercel.app`. Verify the deployed revision and production configuration independently; hackathon submission is not confirmed.

## Workspace security

Settings > Workspace privacy can encrypt the local financial workspace and lock it on demand. On each page reload the encrypted workspace requires its passphrase. Migration replaces the stored snapshot atomically only after encryption succeeds. Existing unprotected workspaces remain readable until the owner opts in. Every protected save remains encrypted; passphrase changes are also atomic. Passphrases are retained only in the unlocked page session, not saved to browser storage. Margin cannot recover forgotten passphrases; keep a separate encrypted backup. An already-open, unlocked tab may still hold previously decrypted records, so close other tabs before sharing a device. Encryption does not protect against malicious code, a compromised device or old plaintext backups. Unknown workspace formats fail closed; future schema upgrades require explicit migrations. The central WorkspaceStore owns persistent financial transitions; UI-only state remains in the view. Unsaved financial form changes prompt before navigation or leaving the page. This is local protection, not a hosted account system.

Protected workspaces automatically lock after five minutes without interaction, including when returning to an inactive tab. Unsaved inputs are discarded on automatic lock; save entries before leaving. Settings also offers a browser persistent-storage request. The browser may decline it; even when granted, it does not prevent manual deletion and is not a backup.

## Simplified first use

New business setup requires only the name and starting cash/bank amounts. Emergency money and usual daily sales, stock and expenses are entered later through guided next steps. The financial engine treats an unreviewed emergency reserve as incomplete; a new business cannot obtain spending estimates simply by accepting a silent zero. Existing workspaces retain their saved reserve. The dashboard and decision screens use plain-language labels, and scenario assumptions are expandable. Manual accounting categories and all existing validation rules remain available.

After creating a business, select **Guide me through my forecast** on Overview. The remaining four steps cover cash sales, recurring spending, one-off payments and emergency money. Review all payments before confirming. The guide saves these inputs together on the final step.

## Daily workflow

- Use Overview to save a sale, expense or stock purchase. When a customer owes money, select **Record repayment** and choose the credit sale. **Review today** shows the cash movements so far. Use Records for older entries or other transaction types.
- Closing a quick entry keeps one draft in this tab. Resume or discard it on the dashboard. After a conflicting save, an unprotected workspace can refresh and review the draft if the business still matches. Locking, reloading or replacing the workspace clears it. Drafts never go into backups.
- Select **Why this amount?** for an explanation based on your own forecast. After an affordable check, choose **Record completed spending** only if you have already spent the money. Confirming records the purchases or withdrawals together. Margin never moves funds.
- **Undo** in the save notice reverses the latest eligible entry or spending batch and preserves its correction history. Review the balance and payment list again when requested.


Records starts with quick entry, followed by daily summary and transaction history. Quick amount buttons and context-sensitive cost and credit due-date fields reduce unnecessary inputs. Reports, debts and upcoming payments remain available in an expandable section. Daily summaries are disabled for dates with existing individual summary-category records; the engine still rejects duplicates. Assistant drafts allow type, amount, note and applicable cost edits, preview the resulting cash movement and require renewed confirmation. Unresolved ambiguities still block saving. Decision results distinguish immediate cash, the emergency target and the standard 30-day check; editing inputs marks the previous result stale.

## Trust and reliability

For real businesses, the dashboard gently reminds owners to export a backup when none has been requested in the current browser or seven days have elapsed. The browser stores only a local download-request timestamp, not a guarantee that a file was saved. A restored or replaced workspace resets the reminder. Protected workspaces can download their existing ciphertext without unlocking; restoration still requires the original passphrase. Plaintext exports from protected workspaces require confirmation. Charts include a text-based summary, and mobile financial fields request decimal keyboards. Keyboard focus moves to the relevant guided task. These are targeted accessibility improvements, not a full WCAG conformance claim.

The separate **Verify live deployment** workflow compares the actual Vercel shell, service worker, manifest, stylesheet and icon bytes against the selected source revision and checks response headers. A failure can mean a delayed or unavailable deployment rather than an application code failure. It runs on pushes and can also be run manually after Vercel publishes. It does not write records or invoke paid AI. Public Groq access remains restricted until a production identity provider and live credentials are configured.

## Small-business pilot

See [pilot protocol](docs/pilot/protocol.md) for the controlled fictional tasks, privacy rules, success thresholds and seven-day follow-up. Blank task and follow-up CSV templates and a findings report are in `docs/pilot/`. No real participant results are claimed. Keep completed participant notes private. Run the release gates before recruiting testers.

## Financial decision and workflow hardening

The standard 30-day affordability verdict always uses expected conditions plus the fixed conservative scenario (20% lower receipts, 15% higher stock costs), regardless of the selected exploratory period or custom scenario. Custom results are explicitly exploratory. Changing forecast periods updates only the chart/result area, preserving form inputs. A shared form guard checks for unsaved financial entries across navigation and competing form actions. Scheduled payment forms require the correct category and record the full payment together with removal of the corresponding obligation. Guided payment links target the relevant outstanding record. Same-day cash activity after reconciliation is conservatively flagged unless the owner confirms it happened after the last count; count confirmation stores an optional timestamp, while old backups remain compatible. This timestamp is not proof of when a transaction occurred. Reviewable seven-day suggestions require complete reviewed days, and fill inputs without automatically changing saved assumptions. Separate financial view, workflow and draft guard modules reduce coupling; the main UI controller still needs further decomposition as the product grows.
