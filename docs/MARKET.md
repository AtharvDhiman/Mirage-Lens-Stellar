# Where refund comparison fits

## What support teams can already do

This is a comparison of published workflows reviewed on 26 December 2026. It is a small sample of product documentation. It cannot establish a global first or willingness to pay.

| Workflow | Existing capability | What to try in Mirage Lens |
| --- | --- | --- |
| [Stripe refunds](https://docs.stripe.com/refunds) | Partial refunds and reference numbers such as ARN or RRN can help trace a payment. | Keep a non-Stellar reference available for follow-up with the provider. |
| [Shopify Payments troubleshooting](https://help.shopify.com/en/manual/payments/shopify-payments/refunds-troubleshooting) | The merchant can inspect the order timeline, payments balance and original method. | Compare what a report says with the movements to the buyer on the selected order. |
| [Circle charge refunds](https://developers.circle.com/cpn/managed-payments/howtos/refund-pull-charge) | A merchant can return all or part of a paid charge to its source wallet. | Compare both destination and asset, then keep the original sale out of the returned total. |
| [Trustless Work escrow](https://docs.trustlesswork.com/trustless-work/introduction/technology-overview/escrow-types) | Milestones can support separate releases and disputes. | Review completed transfers even if a merchant's approval covered a larger amount. |
| [Stellar SEP-24 refunds](https://github.com/stellar/stellar-protocol/blob/f38ffc7b92e67a8bfac74391f9a1a6d6ce8b6531/ecosystem/sep-0024.md#refunds-object-schema) | A structured refund object can carry fees and multiple Stellar or external payment references. | Check the references locally against payouts already checked in a Mirage Testnet order. |

## A reproducible difference

Open [Scan a receipt](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/scan), expand **Compare an anchor refund report** and choose **Try a mixed refund**. The fictional report lists a 40 XLM refund and a 0.5 XLM fee. One reference matches a checked 25 XLM transfer. The other 15 XLM needs separate settlement evidence. A support reviewer can see why closing the ticket from this report alone would be premature. The order's checked amount stays the same. The example is a simulation of an anchor's statement, independent of the sample receipt.

The [comparison](../src/scan/provider.ts) accepts only the sanitized contents of a `refunds` object. Paste no personal information, full API response or token. An operator must first check the order, buyer, Testnet and input asset, including the issuer for USDC. The app cannot authenticate the pasted report. This is a limited comparison profile, without an anchor connection or a full SEP-24 implementation.

- Use decimal strings with up to seven fractional digits. Each of 1 to 100 rows has a positive amount, a fee, an ID and an ID type. Use simple codes in place of external identifiers. The limit is 32,768 characters.
- Check both totals before pairing anything. A Stellar ID must be a complete transaction hash with a matching amount in the selected payouts. Multiple rows may refer to one transaction. This profile flags all such rows for inspection. An external reference stays unresolved even when it resembles a transaction hash.
- Review missing rows, conflicting amounts, fees and external settlements separately. Never add the unmatched amount to the order balance. Closing the panel clears the pasted contents in the app.

## Commercial test still open

Use the [provider exercise](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/study/anchor) with consenting reviewers who have not seen the solution above. For a controlled trial, randomly assign separate groups to the same fictional case with a manual timeline or the comparison view. Record assignment separately from the local response. Count incorrect closures, requests for evidence, fee errors, completion time, abandonment and assistance in each arm. Include unsuccessful attempts. Have an independent facilitator record unique participants and ask potential purchasers about current tools and actual pilot commitments separately. The exercise alone measures comprehension. A small usability trial cannot demonstrate sales or market exclusivity.
