# Frozen refund wording benchmark

**Question.** Can a text reader distinguish a report of money reaching a recipient from a promise, dispatch, failed attempt, reversal or inconclusive message?

## Protocol

A separate coding agent wrote and labelled 96 English messages using public workflow documentation. It knew the six target labels and the distinction between a recipient credit and a transfer being sent. It did not inspect the scanner implementation, training examples or earlier fixture files to compose the cases. The agent had context about the product and past aggregate results. This is an internal holdout. No independent merchant supplied or adjudicated these messages.

The [case file](../fixtures/blind33/cases.json) and [lock](../fixtures/blind33/lock.json) were written at 17:06:25 UTC on 26 December 2026, before the author inspected the scoring code or ran predictions. The lock covers the case bytes including labels, source themes, order and final LF. Its SHA-256 in the [runner](../scripts/blind33.ts) is `fda747ee3a28e6cf8b7d7c18b26f01efa8a6d33f9f893012d4e739cee0d822de`. The digest checks consistency. The recorded local time is not an external timestamp.

The 96 rows comprise 16 examples in each class. Some amounts recur deliberately across stages. The reader sees only the single English text line. The other fields are withheld from the reader. Labels describe the message, independent of whether any payment happened.

| Label | Labelling rule |
| --- | --- |
| Paid | The text reports a credit or receipt in the recipient's account, statement or wallet. |
| Approved | A refund was accepted or authorized. No dispatch is reported. |
| Initiated | A refund has entered processing or was sent onward without confirmation of receipt. |
| Failed | A refund or refund request was refused, failed or could not be completed. |
| Reversed | An existing refund was reversed or returned to the merchant. |
| Unclear | The text cannot establish a refund outcome. This includes inquiries, fees, policies, requests awaiting a decision and purchase-only events. |

## Reproduce

Install the pinned dependencies with `npm ci` and run `node --import tsx scripts/blind33.ts`. For a historical comparison, place the same runner and both frozen fixture files in a separate checkout of revision `2c99484` with that revision's own dependencies, then run the same command there. The runner never sends these messages to an external model.

The primary metric is six-way exact agreement over all 96 rows, using the assisted path including external wording from [status-score.ts](../scripts/status-score.ts). A warranted review counts toward the score. An extra review or out-of-vocabulary answer counts as a miss. The runner reports false Paid decisions among the 80 non-Paid rows and Paid matches among 16 expected credits. It also reports the classifier alone and, if available, the separate candidate reader. Neither replaces the primary column. The supplementary subset excludes normalized training matches as computed by each revision. Its composition can vary between revisions.

## Source themes

The links describe workflow concepts. All examples are fictional paraphrases or newly composed notifications in the style of customer statements, bank notices and support messages. They do not reproduce production templates, establish platform capabilities for every asset or currency, or represent provider endorsements.

| Official reference | Rows | Workflow used for context |
| --- | ---: | --- |
| [PayPal](https://www.paypal.com/us/cshelp/article/where-is-my-refund-help130) | 8 | Dispatch to an issuer and later account credit |
| [Stripe](https://docs.stripe.com/refunds) | 9 | Pending refunds, failed returns and statement timing |
| [Razorpay](https://razorpay.com/docs/payments/refunds/) | 6 | Partial refunds, bank references and processing |
| [Wise](https://wise.com/help/articles/2971476/how-long-do-refunds-take) | 4 | Return timing for a bank transfer |
| [Apple](https://support.apple.com/en-us/118224) | 5 | A claim decision and subsequent credit |
| [Google Play](https://support.google.com/googleplay/answer/15576193?hl=en) | 5 | Payment-method timing and Play balance credit |
| [Adyen](https://docs.adyen.com/online-payments/refund) | 13 | Issuer processing and [refunds reversed back to a merchant](https://docs.adyen.com/api-explorer/Webhooks/1/post/REFUNDED_REVERSED) |
| [Cash App Pay](https://developers.cash.app/cash-app-pay-partner-api/guides/technical-guides/payment-processing/refunds) | 7 | Authorization, capture and available balance |
| [Shopify Payments](https://help.shopify.com/en/manual/payments/shopify-payments/payouts/refunds) | 6 | Funding constraints on merchant refunds |
| [Square](https://developer.squareup.com/docs/payments-api/refund-payments) | 5 | An approved purchase and a separate refund status |
| [Coinflow](https://docs.coinflow.cash/guides/checkout/payment-scenarios/refunds/crypto-refunds) | 5 | Destination wallet, network limits and chain references |
| [BitPay](https://developer.bitpay.com/reference/refunds) | 5 | Invoice refund states and previews |
| [Stellar Anchor Platform](https://developers.stellar.org/docs/platforms/anchor-platform/api-reference/platform/rpc/methods/notify_refund_sent) | 10 | Refund payments, fees and references across rails |
| [EBANX](https://docs.ebanx.com/docs/pay-in/management/merchant-area/reports/settlement-financial-reports/settlement-report) | 8 | Settlement adjustments after a processed refund is reversed |

## Limits

One author assigned the labels. Phrasing and amounts are correlated within the set. The reversal examples concentrate on two provider themes. Balanced English messages with one amount per line cannot estimate the error rate on multilingual receipts, images, OCR output, complete transaction histories or real customers. This benchmark does not measure merchant demand, independent usability or on-chain settlement. After opening the results for error analysis, use these cases for regression only. A fresh lock is needed for the next blind assessment.

## Results and a second blind set

The first reader change matched 38/96 on the primary and optional columns, the same as [the baseline](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/tree/2c99484) on the primary column. The raw classifier matched 85/96 and incorrectly called two messages Paid. Diagnostic grouping showed that 41 errors were reviewable external messages without an external-stage reading. The reader was then extended to recognize external currency cues. Results on that first set after diagnosis are regression results.

A different coding agent, given no project files, examples or results, authored a [second set of 72](../fixtures/blind33/transfer.json). It has 12 messages in each class and mixes fiat and Stellar wording. Source fields in this set are fictional context labels. The file was frozen on 26 December 2026 at 17:10:59 UTC before scoring. SHA-256 `cf582c293b0f4f4629d77c8e4029884b0acd354e6fafc98a33b8b14e852c6894`. Neither set had a normalized training match. Both versions ran on identical bytes. The optional column uses all eligible local non-credit suggestions. Counts in parentheses are incorrect Paid labels, already included among the misses.

| Set and version | Primary exact (false Paid) | With optional suggestions (false Paid) | Raw classifier (false Paid) |
| --- | ---: | ---: | ---: |
| 96 · baseline | 38 (0) | unavailable | 85 (2) |
| 96 · currency update, after diagnosis | 47 (0) | 50 (0) | 85 (2) |
| 96 · final regression | 47 (0) | 50 (0) | 86 (1) |
| 72 · baseline | 36 (1) | unavailable | 62 (0) |
| 72 · currency update, first blind run | 39 (1) | 40 (1) | 62 (0) |
| 72 · final regression | 38 (0) | 39 (0) | 60 (0) |

**Safety trade-off.** One order showed a paid purchase next to a refund link. Both the baseline and the currency update read that as a refund credit. After inspection the [control filter](../src/scan/refund-controls.ts) was added and both sets were rerun. The final assisted version missed one more label overall in the second set while removing the false credit. With all eligible suggestions it had 27 extra reviews and six wrong labels on that set. It identified zero of 12 actual credit descriptions there and four of 16 on the first set. Avoiding false credits alone is insufficient. The raw model recognizes more descriptions but cannot authorize payment or supply a Paid suggestion.

```sh
npm run test:blind
npm run test:blind -- --transfer
```

The [older mixed set](STATUS33.md) was much easier for the assisted reader. Report these sets separately. No result here estimates customer receipt accuracy.
