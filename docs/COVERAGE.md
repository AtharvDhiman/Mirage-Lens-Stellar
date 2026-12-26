# Matching in both directions

[Try the equal-total case](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/balance) · [Testnet transaction](https://stellar.expert/explorer/testnet/tx/96993c5721065099e1ddfd1e36793c865d2713a45a9e4578c50bd3dee2b8e81e) · [Review your own sanitized export](SDP.md)

A payout team can send exactly the intended amount to a custodial wallet and still have a routing discrepancy. This sample pairs a fictional instruction file with three real payments to one base account. Compare both directions before closing a case.

| Destination | Exported instructions | Stellar payments | Review |
| --- | ---: | ---: | --- |
| Routing ID 41 | 1 XLM | 1 XLM | Compare the operation ID with the original instruction. |
| Routing ID 43 | 1 XLM | 0 XLM | Ask for the routing assignment in effect when the batch was made. |
| Base account | 1 XLM | 1 XLM | Check how the custodian applies unrouted funds. |
| Routing ID 42 | 0 XLM | 1 XLM | Inspect operation 27727982445473794 and check adjacent exports. |
| Total | 3 XLM | 3 XLM | One XLM is unmatched in each direction. |

The two gaps may have a common cause. Do not add them and report a loss. Neither the CSV nor the ledger proves who controls a subaccount, what the custodian credited internally or whether the sender owes money. Never issue a replacement payment based on these differences.

![The two unmatched routes, shown separately](../submission/screenshots/equal-totals.png)

## Method

The [reader](../src/settlement/coverage.ts) groups eligible rows and payments from the specified sender by outer transaction hash, exact destination including any routing ID, asset code, issuer and seven-decimal integer amount. The whole group of matching payments is available to every matching row. With r rows and p payments at amount a, at most min(r,p) pairs can be formed without reusing an operation. Report max(0,r−p) × a on the instruction side and max(0,p−r) × a on the payment side. Track them by asset and issuer without netting. This is a best case before assigning individual records. Operator references still need separate review.

The screen includes transfers missing from the file within the retrieved transactions. It cannot see a transaction whose hash never appeared on any eligible row. It counts excluded records and other senders separately. Missing history, unsupported operations or repeated evidence suppress the coverage totals. The masked row CSV retains the evidence source. The reverse ledger view, including operations with no corresponding record, stays local and separate from the row CSV.

## A stricter live check

Select **Require RPC agreement** and **Check on Testnet**. Horizon supplies the transaction and its ordered operations. The [second reader](../src/settlement/witness.ts) checks the Testnet passphrase and requests the same public hashes through [Stellar RPC getTransaction](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getTransaction). It compares success, outer hash, ledger, transaction position within the ledger, close time, fee sponsorship, exact envelope and result XDR. Any mismatch, incomplete operation list, unsupported operation or unavailable transaction withholds the whole strict review. No automatic fallback occurs. Horizon alone remains the default.

These two API views can share infrastructure and can have different retention periods. Agreement cannot establish ledger inclusion independently of the services. Both services can observe the requesting IP and queried hashes. The CSV, sender field and entered references stay in the browser.

## Controlled checks

The [routing test](../tests/coverage.test.ts) enumerates all 64 three-row lists drawn from four possible destinations. Every list totals 3 XLM and points to the same underlying account. A separate oracle tries all six permutations of the three operations for each list. Six lists have complete coverage and 58 have gaps. Among the 58, exactly 21 would find a matching payment for every row if reuse were allowed. These are constructed inputs with known assignments. Their frequency says nothing about production error rates.

Run the local checks and the optional network comparison from an installed checkout.

```sh
npm test -- tests/coverage.test.ts tests/rail.test.ts tests/sdp.test.ts
npm run verify:payments
```

The live command compares both API views and the decoded [pooled](../evidence/settlement/pooled.json) and [six-operation](../evidence/settlement/batch.json) archives. If history expires, the replay and local tests remain available.
