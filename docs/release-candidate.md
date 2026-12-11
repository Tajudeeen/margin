# Margin release candidate · Demonstration and acceptance

## Product story

A small shop can make sales and record a profit while still being unable to afford its next restock. Margin distinguishes cash, profit and committed operating capital and tests the consequences of a proposed financial decision before money moves. It does not transfer money or promise returns.

## Two-minute demo runbook

Open the sample business with no prior edits. The figures below are derived from the sample engine at this release, not real customer results. Keep the default 20% receipt decline and 15% stock-cost increase throughout the demonstration.

| Time | Show on screen | Voiceover |
|---|---|---|
| 0:00–0:17 | Overview, sample business | A shopkeeper can make a profit and still run out of cash. Margin is a financial planning tool for small businesses that need to know what they can afford before they spend. |
| 0:17–0:37 | Recorded cash, profit and estimated surplus | Ada's sample shop has 260,000 naira in recorded cash and 25,000 naira in recorded operating profit over seven days. But not all that cash is available to spend. Margin accounts for upcoming obligations, daily business activity and an 80,000 naira reserve. |
| 0:37–1:03 | Decisions, enter 120000 extra restock, run | Suppose she wants to restock with 120,000 naira. In the default stress scenario, Margin projects a lowest operating cash balance of 61,750 naira, below her reserve. The application flags the decision before a payment is made. |
| 1:03–1:23 | Change restock to 60000, rerun | Reducing the proposed purchase to 60,000 naira leaves a modeled low of 121,750 naira under the same assumptions. She can compare the alternatives without risking any real money. These are estimates, not guarantees. |
| 1:23–1:43 | Assistant, ask 'Can I restock with 50k?' | She can also ask a question in ordinary language. Margin routes supported questions to the same financial engine rather than letting an AI invent the answer. Manual entry works without an AI connection. |
| 1:43–1:58 | Reserves, then Overview | Owners can earmark surplus for growth without double-counting it as operating cash. Margin's goal is simple: protect the business first, identify surplus second, enable growth third. |

Rehearse the script against the actual screen recording; do not claim measured savings, user adoption or successful investment outcomes. Keep any demo post public with the public repository until judging ends.

## Release gate

- [x] Financial engine and assistant regression suite (94 passing regression tests and six actual fast-check property tests in CI).
- [x] Static assets served at root and nested paths.
- [x] Standalone Chromium candidate and recovery workflows.
- [x] Full repository on GitHub; source tree verified.
- [x] Install dependencies, commit the reproducible lockfile and verify Next.js production build.
- [ ] Review dependency security audit findings before production use.
- [x] CI static and built Next.js browser smoke suites: encrypted backup round trip, persistence after reload, cross-tab conflict rejection, backup import/export, service worker offline reload and mobile workflow.
- [ ] Validate privacy copy, keyboard navigation, contrast and screen-reader flow on deployed application; do not claim full accessibility conformance.
- [ ] Observe at least five real target users completing onboarding, one daily close and one decision check; record friction and fix critical issues.
- [ ] Deploy on Vercel with external AI disabled by default. Verify homepage, sample workspace, clean real-business setup and no production secrets in browser assets.
- [ ] Record a two-minute-or-shorter demo, write submission and submit before December 20, 2026, 11:59 PM WAT.

## Known differences from planned architecture

Native CSS and browser DOM UI instead of Tailwind/shadcn; direct IndexedDB instead of Dexie; Node built-in tests instead of Vitest. These choices preserve a dependency-free application and should be reviewed rather than silently replaced before judging. Standalone preview uses the real UI and engine with a session-only adapter; production storage and offline operation passed separate CI browser checks, but have not yet been tested on Vercel. Do not use the public preview for real business data.
