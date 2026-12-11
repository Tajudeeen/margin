# Margin — final hackathon release checklist

## Product story

A shopkeeper can make a profit and still be unable to afford the next restock. Margin separates recorded cash from recorded profit and reserve-protected spending headroom. It tests proposed spending against expected cash flow and a fixed conservative 30-day scenario before money moves.

Margin is an offline-capable, local-first planning prototype, not a bank, lender, payment processor or guarantee of financial safety. Manual records and deterministic decisions work without an AI connection.

## Two-minute demonstration

Use a fresh sample workspace in a separate browser profile. Never reset an existing real business for the demonstration. The amounts below come from the fictional sample, not from customers. Keep the standard scenario unchanged; optional scenarios are exploratory.

| Time | Screen and action | Narration |
|---|---|---|
| 0:00–0:16 | Open sample overview | A business can be making sales and still run out of money. Margin helps small-business owners understand their finances before they spend, rather than finding out afterward. |
| 0:16–0:36 | Show recorded cash, profit, reserve and upcoming payments | Ada's sample shop has 260,000 naira in cash and 25,000 naira in recorded operating profit. But some money is needed for future payments and an 80,000 naira emergency reserve. Cash is not the same as money available to spend. |
| 0:36–0:59 | Decisions: enter 120000 for extra stock; Check affordability | What if she buys another 120,000 naira of stock? The standard 30-day check includes expected activity and a slower-business scenario. Its downside cash low is 61,750 naira, below her emergency target. Margin flags that risk. |
| 0:59–1:19 | Change purchase to 60000; check again | At 60,000 naira, the standard downside low is 121,750 naira. The modeled emergency money remains intact. Other forecast periods can be explored separately, but never override the standard check. These are estimates, not guarantees. |
| 1:19–1:40 | Assistant: ask "Can I restock with 50k?" | Owners can also ask in ordinary language. Supported questions use the same financial engine, and interpreted transactions must be reviewed before saving. The core application works without external AI. |
| 1:40–1:58 | Reserves; return to overview | Margin also helps owners plan savings without counting that money twice as operating cash. Records remain in their browser, with optional encryption and backups. The goal is simple: know what the business can afford before committing money. |

Rehearse against the actual release, check all displayed figures, and keep the recording within two minutes. No sample or test figure represents measured business impact. Do not claim users, adoption, forecast accuracy or successful real payments without evidence.

## Release gates

Feature development is frozen for the hackathon MVP. Fix release blockers and observed usability problems only.

| Gate | Evidence / status |
|---|---|
| Financial regression and property tests | 119 regression and 6 property tests passed at `7d3ecdb`; recheck the final revision. |
| Production build and static checks | Passed at `7d3ecdb`; recheck the final revision. |
| Browser acceptance (static, Next.js, standalone, recovery) | Previous full suite passed at `43c34cb`. Latest suite stopped on an ambiguous exploratory disclosure selector. Corrected test must pass before sign-off. |
| Security audit | [Dependency audit](https://github.com/Tajudeeen/margin/actions/workflows/security.yml) passed at `7d3ecdb` (high-severity threshold, not an independent security audit). |
| Live deployment | [Live verification](https://github.com/Tajudeeen/margin/actions/workflows/live-deployment.yml) passed at `7d3ecdb` for checked assets and headers. Recheck final revision. |
| Actual business-owner pilot | [Protocol and templates](pilot/protocol.md) prepared. No sessions conducted; no user-validation claim. |
| Accessibility | Targeted keyboard, focus, responsive and text-alternative improvements; full conformance audit outstanding. |
| External AI | Restricted testing only. Manual/local assistant remains available. Live credentials and per-user identity are not verified. Leave unrestricted public access disabled. |
| Submission | Record demo, prepare public post and submit. Verify organizer requirements and deadline from official rules. |

## Submission details

- Project: Margin
- Tagline: Know before you spend.
- Live application: https://exploremargin.vercel.app
- Public repository: https://github.com/Tajudeeen/margin
- Track: fintech and payments, Zura Hack: Beta Edition (confirm official submission category)
- Problem: small-business owners can confuse revenue, profit and available cash, particularly when facing future bills, restocking decisions and irregular activity.
- Solution: deterministic local-first cash and profit tracking, a standard reserve-protected 30-day affordability check, exploratory scenarios, savings plans and reviewable transaction drafts.
- Differentiation: decision support before spending; optional AI interprets text, not financial verdicts. No bank custody or transfers.
- Technology: TypeScript, Next.js hosting, native CSS, direct IndexedDB, service worker, Web Crypto, Node tests, fast-check and Playwright; optional restricted Groq API and Upstash rate limiting.
- Limitations: NGN only, manual financial records and assumptions, no bank sync or cloud recovery, estimates not guarantees; real-world validation outstanding.
- Credits: acknowledge open-source dependencies and AI coding assistance accurately.

The existing project README records December 20, 2026 at 11:59 PM WAT, a public X demo with #zurahack and @zura_hack, and a two-minute maximum. These requirements have not been independently rechecked here; verify them with the organizer before submitting.

## Final sign-off

1. Check the final commit on main and all three CI workflows.
2. Open the public build in a fresh browser profile and complete the fictional pilot's core tasks.
3. Observe at least five intended users where feasible; do not fabricate results or collect private financial data.
4. Record the sample walkthrough; review audio, visible results and timing.
5. Publish the demo and submit using official requirements.

Keep the last verified release identifiable. A successful static deployment check does not replace browser acceptance or real-user testing.
