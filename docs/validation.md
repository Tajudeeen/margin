# Can Ada afford to restock?

Open [Margin](https://exploremargin.vercel.app) in a fresh browser profile. Choose **Explore sample business**, then **Decisions**. Tap each sample amount and expand **How the low was calculated**. These buttons simulate a purchase with zero withdrawal. Return to Home to confirm the balance is unchanged. Use a fresh sample because editing records or letting bills become overdue changes the outcome.

## Check the arithmetic

Ada's fictional shop has ₦260,000 cash and ₦25,000 recorded operating profit. Her reserve target is ₦80,000. Sales on credit cannot pay a bill until collected.

| Extra stock today | Cash after purchase | Lowest operating cash in the slower scenario | Difference from reserve |
|---|---:|---:|---:|
| ₦0 | ₦260,000 | ₦181,750 | +₦101,750 |
| ₦120,000 | ₦140,000 | ₦61,750 | −₦18,250 |
| ₦60,000 | ₦200,000 | ₦121,750 | +₦41,750 |

With receipts down 20%, daily cash sales become ₦12,000. Stock costs rise 15% to ₦8,625. Other daily expenses are ₦2,000. Each completed day adds ₦1,375. The supplier is due ₦45,000 on day 3 and rent is ₦35,000 on day 10.

On day 10, before sales arrive, nine days of net receipts are available. Subtract that morning's costs and both bills.

```text
₦260,000 + 9 × ₦1,375 − ₦10,625 − ₦45,000 − ₦35,000 = ₦181,750
```

A purchase today lowers each projected balance by its price. The model assumes no increase in sales from new stock. Try ₦101,750 and then ₦101,750.01 to cross the reserve boundary by one kobo. A result at the boundary leaves no extra buffer.

## Reproduce the checks

With Node 22, run `npm ci` and `npm run validate:finance`. The [test suite](../tests/validation.test.mjs) reports each case and exits unsuccessfully on a mismatch. Run `npm test` for the wider ledger, backup, assistant and property tests.

The focused suite contains 60 scenarios and two regression tests. Five daily activity profiles include stalled sales, fractional rounding and falling cash. Four payment schedules cover today, overlapping bills and the horizon boundary. Three spending combinations include a withdrawal. The independent calculation subtracts cumulative costs and payments from opening cash plus prior receipts for each date. It checks both forecasts, daily lows, closing balances, first reserve breaches, first shortages, spending limits and verdicts.

These checks measure arithmetic under specified assumptions. They cannot establish future sales, accuracy of a trader's records or user outcomes. The [owner pilot](pilot/protocol.md) remains separate. No human performance figures are claimed.
