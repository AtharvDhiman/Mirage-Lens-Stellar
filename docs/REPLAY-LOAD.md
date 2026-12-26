# Verifying several refund histories at once

On 26 December 2026, [the offline check](../scripts/replay-load.ts) completed 4,096 lookups through the [production verifier](../src/verify.ts). It used 16 distinct historical Testnet transactions from four orders, including an unrelated transfer, and returned their records 10,112 times. All expected outcomes matched. The run made 54,464 calls to an in-memory transport and zero network requests.

## Why this matters

The same 25 XLM can appear in orders with different approvals. Two installments of 1 USDC can be separate payments. A later state can arrive while an earlier transaction list is still being checked. The test overlaps those cases and checks that every result belongs to its requested order and snapshot. A buyer should never see an uncertain amount silently change into a zero balance.

## Run it

With the locked dependencies installed, run this command from the repository root.

```sh
npx --no-install tsx scripts/replay-load.ts
```

The command takes no arguments. It reads the archived [XLM](../evidence/testnet/bundle.json), [USDC](../evidence/testnet/usdc.json) and [extension](../evidence/varial/archive.json) captures. It checks bundle digests and the extension archive before the timed run. A local transport supplies the [deployment record](../evidence/testnet/deployment.json), archived ledger entries and transaction responses. Event pages, response ordering, outages and cancellation are simulated. The transaction and ledger XDR bytes are unchanged. The script blocks fetch and fails if any fetch is attempted.

## What the check requires

Each of 512 batches interleaves eight asynchronous lookups on one Node.js thread. A rotating assignment pairs every scenario with each of the eight snapshots 64 times. A separate table of expected amounts and installment sequences provides the comparison for each result. All completed lookups check the asset, purchase, approval, paid amount, original ledger and order ID.

| Scenario | Required behavior |
| --- | --- |
| Ordinary lookup | Return the expected amount received and the outstanding amount against the approval. A recorded approval without a payout has a known zero return. |
| Duplicate events | Read a full page of 40 repeated events and a final duplicate per ledger. Retrieve each distinct receipt once. |
| Unrelated receipts | Exclude an unrelated direct payment and an installment in a different asset. Keep both exclusion reasons visible. |
| Reordered state | Recover the correct installment sequence even when the batch entries arrive in reverse. |
| Missing approval | Keep the verifiable payout subtotal but withhold both final totals when the approval receipt is unavailable. |
| Stalled pagination | Stop on a repeated cursor, report unavailable history for each ledger and withhold totals. |
| User cancellation | Stop at the first event page without requesting any transaction. Propagate the original cancellation. |
| State changes | Swap to the next saved state of the same order during the final read. For snapshots without a successor, omit the last installment on that read. Withhold final totals in both cases. |

## Local measurements

The Windows run used Node 22.19.0 and took 8.39 seconds for the batch loop. The table uses nearest-rank percentiles of elapsed milliseconds per lookup, including time shared with the other requests in its batch. The first batch is included. The check enforces outcomes and read bounds. The durations depend on the machine and other activity.

| Result | Lookups | p50 ms | p95 ms |
| --- | ---: | ---: | ---: |
| Known totals | 2,048 | 13.60 | 28.97 |
| Totals withheld | 1,536 | 13.29 | 28.18 |
| Cancelled | 512 | 3.91 | 8.08 |
| All outcomes | 4,096 | 12.93 | 26.97 |

These timings cover local verification of repeated records. They cannot estimate RPC service limits, public Testnet throughput, distinct-user concurrency, transaction submission time or time to finality. The [local contract write exercise](SCALE.md) and the [public transaction evidence](../evidence/testnet/README.md) measure separate aspects of the system.
