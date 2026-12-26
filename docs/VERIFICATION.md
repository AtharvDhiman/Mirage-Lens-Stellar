# Checking refund totals

From an installed checkout, run `npm test -- tests/assurance.test.ts`. This suite uses checked-in public Testnet evidence and deterministic local data. It makes no RPC calls and needs no wallet.

## What the suite compares

| Input | Independent check |
| --- | --- |
| 18 captured host function executions, including upload and deployment | Re-encode the return value and ordered contract events as Stellar's `InvokeHostFunctionSuccessPreImage`. Its SHA-256 digest must match the successful operation result. Pairing each capture with its neighbor's successful result must fail. |
| Seven captured XLM and USDC payouts | Inspect the raw ledger changes. Each increments the order count once, increases paid by the transfer amount, preserves the other order fields, creates the indexed receipt and records its ID at the same index in the replay guard. |
| A two-payment order | Re-encode individual ledger fields. Payments in one ledger are allowed. Earlier or future ledger numbers, repeated or zero IDs, zero amounts and inconsistent cumulative or final totals must fail before wallet use. |
| 192 generated histories | Track the buyer and merchant balances separately from the receipt reducer. Compare the buyer's gain since purchase and the merchant's remaining balance after deducting the nonrefundable amount with the verifier's totals. |

The generated cases span XLM and USDC, every installment count from 1 through 32 and three amount patterns. These include single atomic units, uneven splits and the signed 64-bit ceiling. Each history starts with a sale and an approval. The suite checks 3,168 successive payout states with reversed and duplicated receipts, then repeats each check with one payout receipt missing. Any such gap must leave both the returned and remaining totals unknown.

## Limits

The balance model exercises the TypeScript reconciliation rules with decoded records. It omits fees, reserves and trustline availability. The [contract tests](CONTRACT.md) separately run the release Wasm in a local Soroban host. The archived examples check specific executions. A matching result digest binds the events and return value, but cannot authenticate the archive, prove ledger inclusion or establish today's balance. Live checks depend on the configured Testnet RPC. See the [architecture and trust assumptions](ARCHITECTURE.md).

## Trace a combined refund

Use **Which payouts add up to my receipt?** after checking an order. Enter a positive total in the order asset. The optional cutoff follows contract installment order, so a later payout cannot silently fill an earlier gap. An amount can match multiple groups, including two different transfers of the same value. Inspect the numbered buttons and compare the full transaction references and buyer before attributing a line to a payment. The amount is local, clears on closing the panel and stays out of saved reports.

The [search](../src/trace.ts) accepts complete reconciliations only. It restores contract order, removes excluded rows, checks totals and uses integer units with seven decimal places. It counts subsets without reusing a payout, splitting up to 32 installments into two halves of at most 65,536 subsets each. Equal values remain distinct. It shows at most two example paths. Sixteen out of 32 equal installments yield 601,080,390 combinations in the [boundary test](../tests/trace.test.ts). An exact sum is only a lead for investigation. The search never changes the returned amount or submits a transaction.

## Read limits

A live order verification shares a 90-second deadline across both snapshots, events and receipts. An initial transaction hash lookup is separate. The existing 20-second per-request timeout and single retry for eligible transient reads stay in place. HTTP 429 or an unsuccessful response with a visible Retry-After header stops the order check. A cancellation discards late responses. [Recorded-order tests](../tests/resilience.test.ts) cover backoff and timeout handling. No write retries are added.
