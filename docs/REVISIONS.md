# Did the anchor correct a refund or list another payment?

A support reviewer may receive two complete reports for one order. Adding them together can double-count an earlier payment. [Stellar Anchor Platform’s accounting correction](https://github.com/stellar/anchor-platform/pull/2097) describes how a repeated refund ID can replace a stored amount, including a change from 60 to 70. Mirage Lens compares the contents of two reports locally. It cannot determine why a provider sent them or authenticate their sequence.

## Try the Testnet example

Open [Scan](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/scan), expand **Compare two refund versions** and choose **Try a correction**. The fictional reports share the same [checked 25 XLM payout](../evidence/testnet/README.md) from the partial order.

| In XLM | Earlier | Later |
| --- | ---: | ---: |
| Reported refund | 20 | 25 |
| Fee listed separately | 0.5 | 0.5 |
| Amount with matching payout evidence | 0 | 25 |
| Unmatched amount | 20 | 0 |

The first amount differs from the checked transfer. The correction agrees with that one transfer. The order still shows 25 XLM returned and 15 XLM outstanding on the 40 XLM approval. **Try a repeat** places the corrected report in both boxes. Both versions have the same details, including the fee. The unchanged payment still counts once on the order.

## Reproduce a 60 to 70 change

Use **Clear both versions** first. For this separate fictional exercise, assume both reports refer to the same buyer, order and XLM asset. Paste the following complete objects in chronological order. The same sanitized external code represents the same provider reference throughout.

**Earlier**

```json
{
  "amount_refunded": "60",
  "amount_fee": "1",
  "payments": [{ "id": "Code-A", "id_type": "external", "amount": "60", "fee": "1" }]
}
```

**Later**

```json
{
  "amount_refunded": "70",
  "amount_fee": "1",
  "payments": [{ "id": "Code-A", "id_type": "external", "amount": "70", "fee": "1" }]
}
```

Confirm the exercise assumptions and choose **Compare versions**. Expect one amount change, a later refund of 70 and a separate fee of 1. The later report replaces the earlier description. Neither external amount has Stellar support. The example tests a reporting change only. It does not alter the sample order’s approval or establish a new obligation.

- Copy the later object into both boxes, confirm again and compare. The result shows a repeat with one unchanged reference.
- Change only the later fee and its `amount_fee` to `"1.0000001"`. The single changed field is the fee.
- Change the later `amount_refunded` to `"71"` while leaving its payment amount at `"70"`. The inconsistent total blocks comparison.

## Before using your own records

- Check the buyer, order, Testnet input asset and issuer, completeness and chronology in a separate record. Use successive full `refunds` objects. Partial updates and notification envelopes cannot establish which payments disappeared.
- Follow the [sanitized input profile](MARKET.md). Leave out names, account details, tokens and other transaction fields. Substitute a distinct short code for each external ID and preserve that mapping. Each version allows 1 to 100 payment rows and 32,768 characters.
- The [SEP-24 formulas](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0024.md#amount-formulas) separate payment amounts and fees. A payment of 40 with a fee of 10 requires totals of 40 and 10 here. Reporting 50 and 10 pauses the comparison. Seven-place integer arithmetic preserves a single stroop.
- The [comparison](../src/scan/provider.ts) keys rows by ID type and ID. Stellar hashes ignore case. External codes preserve it. Sorting rows and padding decimals leave the result unchanged. An ID type change appears as a removal and an addition. Duplicate references within either version block the comparison because row identity is ambiguous.
- Both versions use the same checked order evidence available now. The columns cannot reconstruct historical balances. Only an exact Stellar hash and amount can link to a checked payout. An added reference needs evidence and a removal alone cannot establish reversal. Ask the provider for settlement records before acting.
- The panel makes no network requests. Pasted text remains visible in the input boxes. The summary uses row numbers and omits IDs. Editing either box resets confirmation and dismisses results. Closing the panel clears both boxes.

This is a limited read-only comparison. It does not process notifications, submit payments, implement the full standard or establish provider adoption.

## Local checks

After installing dependencies, run the [unit cases](../tests/revision.test.ts). For the [mobile browser tests](../tests/revision.spec.ts), build first and install the two Playwright engines as described in the [README](../README.md#how-to-run).

```sh
npm test -- tests/revision.test.ts tests/provider.test.ts
npm run build
npx playwright test tests/revision.spec.ts tests/validation.spec.ts --grep "a corrected figure|mixed refund"
```
