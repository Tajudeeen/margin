# Margin — small-business pilot protocol

Status: prepared, not conducted. No participant results exist yet. Start with a release whose application CI, dependency audit and live deployment verification are green. Use a fresh browser profile and the sample workspace. Never replace a participant's existing real workspace just to run a test.

## Goal
Determine whether owners can independently record activity, understand cash versus profit, check affordability, and preserve records. Do not ask whether the interface is "nice" before observing behavior.

## Recruit
Invite 5–10 adult business owners who actually manage their own daily cash: provision/retail, food/catering, service and market traders. Seek variation in phone size, browser familiarity and internet reliability. Convenience sampling is acceptable for discovery, not a representative market estimate. Assign IDs P01–P10; do not record names, phone numbers, account details, actual balances or transaction histories. Participation is voluntary; allow stopping without explanation. Do not record screens/audio without separate permission. Start with fictional data only.

## Session (20–30 minutes)
Say: "We are testing the application, not you. Please use these fictional amounts. Try to do each task without my help. Tell me what you expect to happen. You can stop at any time." Do not explain how to navigate before timing. If stuck for 90 seconds, mark assisted, offer one neutral prompt; if still stuck, stop that task. Capture errors and hesitation in words, not sensitive screenshots.

Start each person with an independent fresh sample. Use the following tasks in order; record exact success, time, assistance, misunderstanding and observation. Expected answers are facilitator-only. Treat wrong or overconfident financial interpretations as failures, not just UI friction.

| ID | Read aloud | Observable success | Target |
|---|---|---|---|
| T1 | Open the sample business. Tell me how much money the business has. | Finds recorded cash ₦260,000; distinguishes recorded cash from money available to spend. | 60s |
| T2 | Record a cash sale of ₦2,000, with goods costing ₦1,200. | Exactly one cash sale with stated cost, cash becomes ₦262,000. | 30s |
| T3 | Record a transport expense of ₦500. | Exactly one expense, cash becomes ₦261,500. | 30s |
| T4 | Find whether you made a profit over the last seven days. Explain the difference between profit and cash. | Recorded operating profit ₦25,300 before tax/interest, not cash. | 60s |
| T5 | Check whether a ₦50,000 extra stock purchase fits the standard 30-day estimate. | Finds favorable standard result; no saved transaction; says estimate depends on assumptions. | 90s |
| T6 | Check ₦200,000 instead, then explain the result. | Finds adverse standard result; recognizes reserve risk and does not treat cash balance as permission to spend. | 90s |
| T7 | Try entering today's totals after recording individual transactions. | Understands why duplicate daily summary is unavailable; no duplicate saved. | 60s |
| T8 | Download a backup of these fictional records. | Finds backup, requests download and locates file. Explains clearing browser data may remove records. | 90s |
| T9 | In a separate fresh profile create a fictional shop with ₦10,000 cash and ₦20,000 in bank. | Balance ₦30,000, reserve not set, spending estimates unavailable until guided setup. | 120s |

For T2–T6, use the same session and do not actually execute any purchase. For T9 use a different profile; never clear a real workspace. Sample dates are relative to the local date; the expected profit assumes all the sample activity falls in the last seven days and the test happens on the same day. If not, restart the sample.

Optional: ask participants to try an assistant draft with fictional text "Cash sales 2000; expenses 1000", correct the sale to 3000, and explain the resulting cash change before confirmation. Use another sample profile so the core expected amounts remain valid.

## Exit questions
1. What did you think the app was telling you when you checked affordability?
2. Which task was hardest? What did you expect instead?
3. How do you currently keep business records? What would make you use Margin instead?
4. What would prevent you from opening it tomorrow?
5. What would you do if your phone were lost?

Do not interpret stated intent as retention. Report the exact words only after removing identifiers.

## Seven-day follow-up (optional, only after pilot gates pass)
Participants can use a fictional log or, by informed choice, shadow their own records while retaining their usual bookkeeping. Do not advise using the app as sole financial record or spending authority. Ask once daily whether they entered records, which task they used, whether a calculation was confusing, and whether they needed assistance. No actual financial figures are sent to the facilitator. At day 7 ask whether they chose to return unprompted, and why. Report days with voluntary use, missing days and dropouts separately.

For forecast validation, willing participants can compare their saved expected 7-day closing balance with observed cash on their own device. Have them share only signed percentage error or error band (0–5%, >5–15%, >15–30%, >30%, or not calculable if actual cash is zero or incomplete), whether known one-off events occurred, and whether inputs changed. Do not collect raw amounts. Keep forecasts frozen at the start; exclude neither inconvenient results nor missing observations silently. A small pilot cannot establish predictive accuracy or safety.

## Pilot acceptance criteria (targets, not results)
- At least 5 participants attempt the core tasks; report denominators and all failures.
- At least 80% independently complete T1–T4, T5–T6, and T8 (report each task separately); at least 80% correctly explain that an estimate is not guaranteed.
- Median successful unassisted transaction entry time ≤30 seconds; aim for ≤10 seconds after familiarization, not a claim.
- Zero observed duplicate entries, lost saved records, unauthorized disclosure or incorrect standard decision in the controlled fixture. A single critical defect stops real-record testing.
- Track seven-day usage separately; no retention claim without follow-up. Report median time and range, assisted completions, recurring pain points and device conditions.
- Prioritize issues: P0 data loss/wrong financial result/security, P1 core task blocked or systematically misunderstood, P2 friction or visual issue. Fix P0/P1 before public real-record pilot, rerun affected tasks, preserve anonymized before/after evidence.

## Evidence and privacy
Use the blank CSV templates locally (do not commit completed participant logs to a public repository). Keep only coded, minimized observations; do not request backups, screenshots of real data, credentials or financial identifiers. Delete raw notes after the report is prepared. Participants control their own records and backups. Publish aggregate counts, limitations and consented anonymized feedback only. Never invent testimonials, usage or forecast accuracy.
