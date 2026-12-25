# Checking the archived payments from their original records

On 25 December 2026 an AI-assisted engineering review checked all four saved orders. The [second implementation](../tests/independent-evidence.test.ts) uses the Stellar SDK directly. It imports no app code, wallet flow, verifier, CLI helper or expected report. It starts with the transaction envelopes and operation changes and then compares the result with each archived state. No wallet connection, network request, signing or account secret is involved.

This is an internal consistency review. A third party has not audited the project.

## What the checks found

The account balance changes in each purchase and payout matched the corresponding token transfer event. The four approvals moved no tokens. The unrelated 15 XLM payment went to a different destination and changed none of the four orders' buyer balances. Network fees are separate from these operation amounts.

| Order | Purchase | Approved | Returned to buyer | Still due on approval | Saved order snapshots |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Partial XLM](../evidence/testnet/bundle.json) | 100 | 40 | 25 | 15 | 1 |
| [Completed XLM approval](../evidence/testnet/bundle.json) | 100 | 40 | 25 + 15 | 0 | 3 |
| [Circle USDC](../evidence/testnet/usdc.json) | 3 | 2 | 1 + 1 | 0 | 3 |
| [Varial XLM](../evidence/varial/archive.json) | 100 | 100 | 25 + 75 | 0 | 1 |

The seven checks cover the following evidence.

- **21 envelopes.** Compare the [17 published SDK transactions](../evidence/testnet/manifest.json) and [four extension transactions](../evidence/varial/manifest.json) with unique transaction hashes computed on Testnet. Verify each existing source signature, compare the published ledger number, check the success result and compare the charged fee against the signed maximum. Each recorded example uses a single ordinary source signature. These assertions are specific to the saved cases.
- **Deployment.** Hash the Wasm from the [signed upload](../evidence/testnet/deployment.json). Check the digest against the [deployment pin](../deployments/testnet.json), the signed creation call and the resulting instance executable. Compare the raw instance bytes with the saved deployment and extension reads.
- **Four orders.** Derive each order ID from its purchase arguments. Reconstruct the returned amount using the buyer's XLM balance or the exact Circle USDC trustline at each installment. Check the opposing merchant delta, transfer endpoints and amount, event payload, order updates, installment indices and replay guards. Each preceding order state must match the previous write byte for byte. All eight snapshots must agree with reconstructed records by ledger key, XDR and modification ledger.
- **Unrelated transfer.** Independently check the 15 XLM debit and credit outside the four orders. The same amount as an outstanding refund can still have the wrong recipient.

## Receipt checks added to the app

The [verifier](../src/verify.ts) now rejects a contradictory RPC transaction hash when supplied, invalid ledger numbers and malformed receipt timestamps. It requires the timestamp to fall within any signed transaction time bounds and the claimed ledger to match the modification ledger of each created or updated operation entry. Previous state entries may legitimately come from older ledgers.

Both direct payments and contract transfers require a plain signed 128-bit amount or a map containing only the symbol `amount` with a signed 128-bit value. Five [regression checks](../tests/receipt-envelope.test.ts) cover these rules, including malformed amounts, repeated map keys and additional recipient metadata. The map cases use local operation doubles with matching result digests. They were never sent to Testnet.

## Repeat locally

From a checkout with locked dependencies already installed, run the 12 new tests.

```sh
npm test -- tests/independent-evidence.test.ts tests/receipt-envelope.test.ts
```

The wider review passed 82 tests in eight files with Vitest 5.1.2. It also included [balance checks](VERIFICATION.md), [the earlier review](REVIEW.md), missing records, raw transaction decoding, USDC and the extension archive.

```sh
npm test -- tests/independent-evidence.test.ts tests/receipt-envelope.test.ts tests/assurance.test.ts tests/verify.test.ts tests/review.test.ts tests/archival.test.ts tests/usdc.test.ts tests/varial.test.ts
```

## Consistency checks added in the public receipt review

The [six additional tests](../tests/evidence-consistency.test.ts) use the archived XLM order and a local transport. Four assertions exposed two problems before the fix.

- A transport could supply a contradictory optional `hash` field with a correct transaction reference. The verifier now checks it before assigning the requested reference. When the final payout cannot be supported, the earlier verified 25 XLM stays visible and the conclusion is withheld.
- The state reader now compares the modification ledger of each order and installment with the payment or approval recorded inside it. A record cannot have been written before the action it describes. A later restoration remains acceptable.

Run `npm test -- tests/evidence-consistency.test.ts`. This review did not require a new payment or deployment.

## Trust boundary

An envelope signature authenticates the signed transaction. The execution result, modification ledger, actual inclusion time and balance metadata come from the captured RPC response. Internal agreement cannot prove ledger inclusion or freshness. The checker shares the locked SDK and repository data with the app. A coordinated replacement of evidence and pins, or an error common to both SDK users, may evade these checks. Compare the deployment and hashes with independently obtained public references, then run the [live rechecks](TEST-RESULTS.md) when history is available. Testnet can reset. A verified historical transfer cannot establish the identity of the person showing a receipt or their current balance.
