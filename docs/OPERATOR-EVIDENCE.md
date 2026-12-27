# What goes wrong between a payout and a support ticket?

**Start with a payout operations team investigating a status conflict.** A failed record can point to money that moved. Equally, several attempts can produce just one payment. The practical test for Mirage Lens is whether a reviewer can identify the right prior operation or explain what evidence is missing before a second payment is considered.

Reviewed on 27 December 2026. This is public desk research and a local Testnet exercise. The findings below use public material only. No customer records, interviews, sales, usage or pilot outcomes are included.

## Which teams plan to reconcile payments?

Two of the 28 awarded proposals in [Stellar Community Fund round 43](https://communityfund.stellar.org/awards/reciQ16Y1ztmnmE3N) explicitly mention both the Stellar Disbursement Platform (SDP) and reconciliation. To repeat the screen, open each awarded submission once and search its text case-insensitively for the whole word `SDP` or the phrase `Stellar Disbursement Platform`, then for `reconcil`. Both matches were read in context. Alternate terms can escape this filter. The round was selected after finding Bloccpay, so this count cannot estimate market prevalence.

PathPulse is a separate example from [round 44](https://communityfund.stellar.org/awards/rec4FnYypcsKpBRB4). Dates below are [submission deadlines](https://communityfund.stellar.org/awards). Awards support the wider projects. These proposed workflows show engineering priorities and leave implementation, procurement and interest in Mirage Lens unverified.

| Public plan | Work the team specified | What to test with a support lead |
| --- | --- | --- |
| [Bloccpay, round 43, deliverable 2.1](https://communityfund.stellar.org/submissions/recay7Oe3yuqGc0nn) · 26 April 2026 deadline | Compare payroll records, SDP status and chain confirmations. Put discrepancies in a review queue. Prevent replayed events from duplicating ledger entries. | Can the reviewer flag a failed row whose payment appears in the batch, then find the independent payroll instruction? The CSV check cannot inspect the payroll database or prevent webhook replay. |
| [Fiatsend, round 43, tranches 2 and 3](https://communityfund.stellar.org/submissions/recZ23IC37puouoSd) · 26 April 2026 deadline | Show a business the status of each payout and reconcile Stellar or SDP references with those of the local settlement provider. | In the [mixed refund exercise](MARKET.md), retain 25 XLM of checked payments and ask the provider for evidence of the external 15. The comparison cannot verify a local currency settlement. |
| [PathPulse AI, round 44, deliverables 3 and 4](https://communityfund.stellar.org/submissions/recF5sl3yx3vT971T) · 14 June 2026 deadline | Verify batch payout reconciliation logs and connect off-ramp events with settlement batch IDs. | Can the reviewer separate a supported transfer from a missing provider trace? An on-chain transfer alone cannot verify the fiat payout. |

**The existing alternative matters.** [SDP's reporting change, opened 9 October 2026](https://github.com/stellar/stellar-disbursement-platform-backend/pull/1228), describes per-account statements and individual payment notices for audit and reconciliation. It uses the payment's historical sender even after account rotation. Include these reports where enabled in any comparison. A team may already resolve every exception in its own queue. That would weaken the case for another tool.

## What implementers encountered

Dates here refer to the public report or proposal opening. A report and its follow-up count as one example. Several sources share Stellar maintainers. The examples cannot estimate incident frequency, losses or the number of independent buyers.

| Evidence | Decision to check |
| --- | --- |
| [Horizon incident, 27 May 2020](https://github.com/stellar/go-stellar-sdk/issues/2628) · A [wallet developer monitoring an integration](https://stellar.stackexchange.com/questions/4093/which-horizon-post-transaction-responses-are-final-and-immutable#comment2609_4095) treated a timeout followed by a sequence error as failure, then found the transfer on the ledger. A [maintainer traced a later occurrence](https://github.com/stellar/go-stellar-sdk/issues/2628#issuecomment-666667522) and [expected a fix in Horizon 1.7.0](https://github.com/stellar/go-stellar-sdk/issues/2628#issuecomment-671881216). This is historical. | Obtain the submitted and confirmed references before acting on a failed status. A [later SDP reconciliation change, 13 October 2026](https://github.com/stellar/stellar-disbursement-platform-backend/pull/1234), shows why fee sponsorship can also complicate the lookup. [Recover the confirmed reference](FEE-BUMP.md) before comparing payments. |
| [SDP retry test, 23 May 2024](https://github.com/stellar/stellar-disbursement-platform-backend/pull/299) · A maintainer retried a failed USDC payment, added a missing trustline, then observed success. This was a test. | Count successful operations independently of attempt count. Similar instructions may be separate obligations. Obtain the allocation before classifying a duplicate. |
| [Wallet support account, 21 November 2019](https://groups.google.com/g/stellar-dev/c/tRwdEq4BDP8/m/MGcMyUGZBgAJ) · A wallet developer described memo issues as a leading support request. The team kept a list of accounts requiring memos. [Kraken added muxed addresses on 13 December 2022](https://support.kraken.com/articles/360000184543-memo-for-stellar-lumens-xlm-deposits). | Compare exact routing IDs. A shared base account is insufficient. The historical memo report motivates this check but gives no rate of muxed address errors. Mirage cannot confirm a custodian's internal credit or reconcile missing memos. |
| [Refund lookup question, 15 March 2018](https://stellar.stackexchange.com/questions/716/payment-refund-processing) · A developer asked whether the original transaction ID was enough to refund a payment. Respondents described inspecting individual operations. [Stellar protocol issue 1122, 10 February 2022](https://github.com/stellar/stellar-protocol/issues/1122), separately asks how a wallet can show the original withdrawal and the anchor's return. | Trace the return separately from the purchase. In the [Payments example](SDP.md), records 6 and 8 have only one compatible operation between them. Hold both pending allocation. |
| [Anchor Platform correction, 6 November 2026](https://github.com/stellar/anchor-platform/pull/2097) · An update to an existing refund ID could count the prior amount again when checking the cap. A [precision fix, 8 October 2026](https://github.com/stellar/anchor-platform/pull/2050), describes incorrect outcomes after rounding to four decimals. | Compare complete versions for the same order. Keep edits, additional payments and fees separate. A repeated ID inside one report remains ambiguous. |

## Reproduce the review

### A failed status with a compatible transfer

Open [Before you retry a payout](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/retry) and use **Sample CSV**. Count the header as record 1. The six [fictional instructions](../src/settlement/retryExample.ts) use a [captured Testnet transaction](../evidence/settlement/pooled.json) with three payments of 1 XLM each. No submission or wallet is needed.

For a manual check, take the sender from the approved distribution account. Filter the transaction's successful payments by that sender, asset including issuer, exact destination and amount. Compare the surviving operation IDs with the original assignments. Look for the same external case code elsewhere in the file. Keep alternate routes separate.

| Record | Observed offline result | What support should ask for |
| --- | --- | --- |
| 3 | Status conflict | The assignment for the transfer to routing ID 42 despite the failed status |
| 4 | Related payment | Whether record 2 already covered the same obligation |
| 5 | Route changed | The routing assignment for IDs 42 and 43 under the same case code |
| 6 | Same payment details | The allocation for the plain account payment, which could be unrelated |
| 7 | No match in scope | Additional history for the two-XLM request |

Record 2 is successful and provides context. A single operation may explain more than one warning. No result authorizes a retry. The check only sees referenced transactions and cannot rule out a payment missing from the file.

### A corrected report

Open [Scan a receipt](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/scan), expand **Compare two refund versions**, and use **Try a correction**. The fictional report changes from 20 to 25 XLM against one checked 25 XLM payment. The fee stays at 0.5 XLM. **Try a repeat** leaves the payment details unchanged.

The [upstream regression cases](https://github.com/stellar/anchor-platform/blob/9b2db40fb3305b00a4db0dfc6d4d03a10f0a825a/platform/src/test/kotlin/org/stellar/anchor/platform/rpc/RefundIdReplayTest.kt#L272-L333) supply amounts and update patterns independently of our demo. The local exercise converts each update into two full snapshots and uses external aliases with no linked payouts. It tests differences between provider statements. It does not run an anchor or verify payment.

| Upstream case | Earlier → later | Observed local comparison |
| --- | --- | --- |
| RR03 | A 50 → A 50 | Repeat, total stays 50 |
| RR04 | A 40 with fee 10 → same | Repeat, total stays 40 and fee stays 10 |
| RR06 | A 60 → A 70 | Amount changed, later total 70 |
| RR08 | A 60 → A 60 and B 40 | Reference added, later total 100 |
| [RR13](https://github.com/stellar/anchor-platform/blob/9b2db40fb3305b00a4db0dfc6d4d03a10f0a825a/platform/src/test/kotlin/org/stellar/anchor/platform/rpc/RefundIdReplayTest.kt#L377-L384) | A 12.3456788 → A 12.3456789 | Amount changed by one stroop |

Two boundaries matter. The anchor [includes fees in its internal total](https://github.com/stellar/anchor-platform/blob/9b2db40fb3305b00a4db0dfc6d4d03a10f0a825a/core/src/main/java/org/stellar/anchor/sep24/Sep24Refunds.java#L31-L38) and [reports amounts and fees separately](https://github.com/stellar/anchor-platform/blob/9b2db40fb3305b00a4db0dfc6d4d03a10f0a825a/core/src/main/java/org/stellar/anchor/sep24/Sep24Helper.java#L44-L76). Also, an anchor may correct its own stored records by ID. [SEP-24 allows nonunique payment IDs](https://github.com/stellar/stellar-protocol/blob/f38ffc7b92e67a8bfac74391f9a1a6d6ce8b6531/ecosystem/sep-0024.md#refund-payment-object-schema). When the earlier snapshot contains two A rows for 60 each, Mirage withholds comparison with a later A row for 70. Support needs a mapping from the provider.

### Repeat the eleven checks

After `npm ci`, run `npm run test:operator`. The [offline checks](../scripts/operator-check.ts) cover the five version pairs, duplicate-ID ambiguity and five decisions in the retry queue. The [Testnet measurement](RETRY.md#public-testnet-measurement) separates real operation fields from invented ticket statuses.

## What would change the decision?

Use the [controlled comparison](MERCHANT-RESEARCH.md#proposed-pilot-and-decision-rule) with operators who can access a historical sender and allocation records. Include their current reports and preparation time. Record whether each exception can already be settled without another lookup. Stop if a reviewer treats a missing match as permission to pay again. If teams lack the necessary references or already resolve the cases as safely and quickly, reconsider a standalone CSV tool. Evidence of a purchasing decision and repeat use is still missing.
