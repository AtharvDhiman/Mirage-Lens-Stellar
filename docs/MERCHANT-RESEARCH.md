# Can support safely close two refund tickets with the same transaction hash?

**First customer to test** — a wallet support lead who handles cancelled Stellar cash-outs and can obtain the payout manifest from operations. The immediate job is to decide which cases have payment evidence, which requests reuse it and which need a provider trace. The product hypothesis is that a read-only check can fit into the team's existing ticket review without changing how it sends money.

## Evidence for the workflow

| Existing workflow | What a reviewer still has to decide |
| --- | --- |
| [MoneyGram's Stellar integration](https://xramps.moneygram.com/ops/developer/guides/stellar) lets customers cancel a cash-out before pickup. [Its status guide](https://xramps.moneygram.com/ops/developer/reference/transaction-status-webhooks) distinguishes provider, external and on-chain references. | Which record represents the return against this case? The original transfer and the cash-out reference serve different purposes. |
| [SEP-24 refund records](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0024.md#refunds-object-schema) allow multiple payments, potentially repeated IDs, separate fees and external references. | Which entries can be checked on Stellar? Keep external repayments and fees separate. A repeated hash alone does not establish a duplicate payment. |
| The [Stellar Disbursement Platform](https://stellar.org/products-and-tools/disbursement-platform) provides CSV exports. [Horizon](https://developers.stellar.org/docs/data/apis/horizon/api-reference/retrieve-a-transactions-operations) lists the operations in a transaction. | Can a team connect its authorized payout rows to distinct operations and identify a conflicting allocation across tickets? |

These sources establish relevant workflows. No named provider has endorsed or tested this feature. The import requires two mapped, sanitized files. There is no direct provider integration or claim of full SEP-24 support.

## A measurable difference on Testnet

A [classic transaction](https://developers.stellar.org/docs/learn/fundamentals/transactions/operations-and-transactions) can contain up to 100 operations. The [captured transaction](../evidence/settlement/batch.json) at [ledger 6,455,340](https://stellar.expert/explorer/testnet/tx/ebaf2fad6159d28b603e7327ab12ed4e56a5ee7a87012d44f6253595b7b7eb77) paid two test accounts. Three payments were for 7 XLM. Two of those even shared the same recipient.

| Grouping key applied to six actual payments | Distinct groups |
| --- | ---: |
| Transaction hash | 1 |
| Hash and amount | 4 |
| Hash, sender, recipient, asset and amount | 5 |
| Hash and exact [operation ID](https://developers.stellar.org/docs/data/apis/horizon/api-reference/resources/operations/object) | 6 |

The last key identifies each payment. Only the operator's records can explain why it was sent. In particular, swapping the two identical payments between tickets would still pass the transfer checks. This example measures distinguishability on one deliberately constructed batch. It gives no estimate of customer error rates.

## Compare review methods

Run `npm run test:settlement` after `npm ci`. The [offline comparison](../scripts/settlement-bench.ts) pins the payment schedule and the expected ticket decisions. It checks the same 12 deliberately constructed batches with four decision rules. Each rule receives the same available payment evidence. Ten tickets have matching evidence and ten require review.

| Decision rule | Correct out of 20 | False matches | Unnecessary reviews |
| --- | ---: | ---: | ---: |
| Confirm the listed hashes have payment evidence | 12 | 8 | 0 |
| Find one payment with matching hash, accounts, asset and amount | 13 | 5 | 2 |
| Sum exact operations for each ticket in isolation | 18 | 2 | 0 |
| Apply exact checks and reserve each operation across the batch | 20 | 0 | 0 |

Two tickets each claim operation 27725474184568835. Both would look covered in isolation. The batch holds both and still accepts an unrelated payment under the same hash. Another scenario splits an expected total into two payments, which a single-amount rule misses. The script repeats each scenario with seven combinations of reversed ticket, allocation and evidence order. These 84 consistency checks do not increase the sample size.

The labels describe whether the supplied references support an amount. A false match means a rule accepted evidence that should have stayed under review. All cases reuse the same Testnet transaction. The rules are illustrative, with no measurements of competing products or human reviewers. No customer performance rate follows from this exercise.

## Trial without migrating payments

1. **Prepare.** On Testnet, put one approved amount per ticket in the first CSV and one allocation per row from the payout manifest in the second. Use opaque case codes. Derive expected accounts, asset including issuer, and amount from the approval record independently of the chain lookup. Exclude names, emails, memos, credentials and real customer data.
2. **Preserve references.** Obtain the operation ID from the sender's allocation records or a documented operation position in the transaction. Never guess between identical payouts. Keep IDs as text from the start. [Excel retains only 15 significant digits in numeric cells](https://support.microsoft.com/en-us/excel/format-numbers-as-text). Converting this batch's six 17-digit IDs to JavaScript numbers leaves only three distinct values. Recover rounded IDs from the source.
3. **Check together.** Include related open tickets in one batch. Review conflicts on every affected row before closing any case. Add rows labeled `PRIOR` to exclude operations from previously closed tickets. Only the supplied history is checked. Live reads disclose public reference lookups to Horizon. Keep missing evidence, ambiguous allocations and external transfers open for separate follow-up.
4. **Return to the ticket.** Review the masked export before attaching it to an internal case. A match establishes that the referenced classic payment agrees with the supplied fields. The support lead must separately confirm entitlement, beneficiary ownership and total obligations. This path needs no Mirage contract or wallet signature.

## Proposed pilot and decision rule

Invite two independent wallet support teams to compare their usual explorer and spreadsheet process with this check on matched Testnet batches. Alternate which workflow goes first, use different cases per arm and freeze the answer key before testing. Include valid shared hashes, repeated operations across cases, wrong recipients, wrong issuers and missing evidence.

Measure **false closures** over cases that must stay open, **unnecessary escalations** over supported cases, and **median minutes per batch** including CSV preparation. Count abandoned runs and operator assistance. Stop if a case closes on reused evidence. A proposed threshold for a second pilot is zero false closures, no increase in unnecessary escalations and at least 20% lower median time. Track whether a team independently uses the tool again. Report repeat use and willingness to pay separately. No pilot results are claimed here.
