# Public Testnet payment compatibility

**142 of 150 direct payment operations decoded (94.67%)** in the bounded check. Six held records had the same sender and destination, and two sent credit assets back to their issuers. This is a technical compatibility measurement. The purpose of the payments and the independence of the operators are unknown. It cannot establish merchant demand, customer refund accuracy or mainnet performance.

## Two observations on 26 December 2026

Both checks sampled the [Horizon payments feed](https://developers.stellar.org/docs/data/apis/horizon/api-reference/list-all-payments) in descending order. Each examined 1,081 rows across six pages. We skipped 931 entries whose type differed from `payment`. The clamp to 150 direct payment operations covered 119 distinct transactions. The project’s [six-operation example](../evidence/settlement/batch.json) was explicitly excluded, with zero rows from that transaction in either window. The sampler also skips the [pooled example](../evidence/settlement/pooled.json), created after the sampled ledger range.

| Accepted operations | Initial feed, 16:39:02–18 UTC | Bounded feed, 16:41:38–45 UTC |
| --- | ---: | ---: |
| Ordinary envelope | 110 / 118 | 110 / 118 |
| Fee bump | 25 / 32 | 32 / 32 |
| Total | 135 / 150 | 142 / 150 |
| Native XLM and credit assets | 24 and 111 | 24 and 118 |
| Distinct transactions represented by accepted rows | 104 / 119 | 111 / 119 |

The initial decoder excluded muxed accounts. Its 15 rejected records included seven with muxed fields, six self-payments and two issuer destinations. The bounded check used the decoder with muxed destination support. Its seven muxed rows all had muxed destinations only, and all seven were accepted. All eight remaining exclusions had the features listed above. These categories describe the first observed exclusion feature per row. They need not be the sole reason for rejection.

The first run used the moving feed with no fixed upper cursor. The second used an exclusive upper bound at the start of ledger 6,455,898. Their aggregate counts agree on sample composition, but individual records were never paired. The windows may overlap substantially. Do not pool them or interpret the difference as a paired treatment effect.

A [fee bump](https://developers.stellar.org/docs/build/guides/transactions/fee-bump-transactions) can have a different fee source from the inner payment sender. For each run, a second lookup used [transaction operations](https://developers.stellar.org/docs/data/apis/horizon/api-reference/retrieve-a-transactions-operations) to check agreement with the joined feed for four accepted transactions, including a fee bump. All four sampled payments matched every decoded field on each run. Both lookups use Horizon and the same application decoder. This tests consistency within one source.

## Repeat the measurement

After `npm ci`, run either command from the Stellar repository. The first uses the latest available data. The second uses the public ledger boundary of the bounded observation, expressed as the ledger number shifted left by 32 bits.

```sh
npm run test:compatibility
npm run test:compatibility -- --cursor 27727870776311808
```

The [read-only sampler](../scripts/compatibility.ts) checks the Testnet network passphrase before making any payment queries. It reads up to ten descending pages of 200 rows, stopping at 150 direct payment candidates. It accepts only validated decimal cursors. At most four distinct accepted transactions are cross-checked, selecting a fee bump first when available and then the newest remaining samples. Each cross-check makes three requests including a network check. All requests use the fixed public Horizon Testnet host over HTTPS. A timeout, HTTP failure or malformed page ends the run without retries. No transactions are submitted.

The command prints aggregates only and saves no response files. Horizon can observe requests and the client IP. There is no offline replay of these records. A reset or expired history may prevent reproduction. Results may cluster around repeated senders or a small number of batches.
