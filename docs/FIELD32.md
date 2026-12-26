# Reading conflicting provider refund messages

A screenshot can show an issuance notice and a later hold on adjacent lines. A support agent who sees only the first line might close the ticket too early. The [printed status reader](../src/scan/printed-stage.ts) now flags conflicting evidence for review. It never assigns a refund to an account.

## Published vocabulary

| Source | What matters for the operator |
| --- | --- |
| [PayPal status guide](https://www.paypal.com/us/cshelp/article/where-is-my-refund-help130) | A pending refund may still be clearing. An explicit hold needs a separate check even when the seller issued the refund. |
| [Google Play refund requests](https://support.google.com/googleplay/answer/15576615?hl=en) | A canceled request can correspond to an order that was never charged. An explicit cancellation status warrants checking the original payment. |
| [Stripe refund API](https://github.com/stripe/stripe-node/blob/master/src/resources/Refunds.ts) | A refund may require customer action. Keep the ticket open while this condition is outstanding. |
| [Adyen payment lifecycle](https://docs.adyen.com/account/payments-lifecycle) and [accounting report](https://docs.adyen.com/reporting/invoice-reconciliation/payment-accounting-report/) | A compact failure or reversal code can follow an earlier refund entry. Acquirer reconciliation fields such as `RefundNotCleared` may coexist with shopper receipt. Those fields require review. |

The [provider rules](../src/scan/provider-status.ts) recognize specific printed labels, including a status split from a refund heading. They also recognize selected compact processor codes on their own line. A generic status without a refund context cannot establish a refund. A hold or unresolved provider code can suppress a credit interpretation on the same line. When a screenshot contains both an issued indication and a contradictory status on another line, the document hint asks for review. Each underlying OCR row remains independently inspectable. Only the Stellar verifier can establish a payment for an order.

## Checks and limits

Run the focused cases after installing dependencies.

```sh
npx vitest run tests/field32.test.ts tests/printed-stage.test.ts tests/external-stage.test.ts
npm run test:status -- --mixed
```

The first 20 [reviewed text cases](../tests/field32.test.ts) deliberately target missed labels and conflicts. The [previous version](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/tree/f45449e1502a0f688c64a8f6ac2b9dbdd15e4942/src/scan) matched one of those exact labels. Four conflicts displayed an issued hint. All 20 expected labels now match, with all four conflicts marked for review. Other tests cover negation, unrelated payment fields, uncertain credit wording, explicit failures, and preservation of amounts and hashes.

A regression run across the 13 existing synthetic text suites in [fixtures/status](../fixtures/status) found zero false Paid labels for the assisted path including external wording. The 1,344 entries include reviewed and overlapping examples. The [mixed set](REFUND-WORDING.md) still matched 122 of 144 including external wording. The raw model and its training data are unchanged.

These are constructed English text cases informed by public documentation. They cannot estimate image recognition quality, customer outcomes, market adoption, or independent field accuracy. The reader cannot authenticate the provider, infer chronology from line order, or resolve every platform-specific meaning of cancellation and reversal. Check the original account activity before acting.
