# Merchant pilot · review a Stellar disbursement export

A support lead gets two tickets about the same payout. Both have the same recipient, asset, amount and transaction hash. The quickest way to see the problem is to [open the example](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot) and compare records 6 and 8. The header counts as record 1. Only one payment fits both claims. Hold both while the operator checks the original instructions.

To investigate a failed status or check a proposed retry against history, use the separate [retry queue](RETRY.md). That workflow can inspect referenced transactions across statuses and keeps the decision with the operator.

## Why this workflow exists

The [Stellar Disbursement Platform payments page](https://developers.stellar.org/docs/platforms/stellar-disbursement-platform/admin-guide/user-interface/payments) supports CSV exports. The [upstream export test](https://github.com/stellar/stellar-disbursement-platform-backend/blob/3388d1b50da7eb416e6f79e5d7d8bd432d641788/internal/serve/httphandler/export_handler_test.go) defines 20 Payments columns including a transaction reference and recipient address. It omits both the operation ID and the sending account. The upstream [reports service](https://github.com/stellar/stellar-disbursement-platform-backend/blob/3388d1b50da7eb416e6f79e5d7d8bd432d641788/internal/services/reports_service.go) can use operation IDs to look up individual payment records. This project works from the exported fields and the operator's independently supplied sender.

[Beans](https://www.beansapp.com/post/meet-the-stellar-disbursement-platform-sdp) and [Decaf](https://www.decaf.so/en/blog/transforming-ngo-global-payments-stellar-sdp-decaf-wallet) describe bulk disbursement workflows. Those descriptions establish relevant use cases only. No merchant endorsement, official integration or pilot result is claimed.

## Reproduce the checks

1. Open the [nine-record sample](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot) with no wallet. It uses a [fictional CSV](../evidence/settlement/sdp-payments.csv) in the Payments export format and one [captured Testnet transaction](../evidence/settlement/batch.json). Choose **Check on Testnet** to query Horizon again.
2. Records 2 and 5 both describe a 7 XLM payment to the same recipient. Two distinct payments fit. Row order cannot establish which is which. For the exercise, enter operation ID `27725474184568833` on both records. Both should show **Reference reused**. Replacing the second entry with `27725474184568836` distinguishes them. Only enter an ID from an independent payment record when investigating a real case.
3. Records 6 and 8 each claim 2 XLM. One operation exists. Neither claim can be assigned safely. Record 9 names another recipient and record 10 is pending. The masked CSV omits original IDs, asset amounts, hashes, recipient and contact fields.
4. In the [pooled account exercise](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/pooled), three payments have the same underlying recipient, amount and transaction. Two route to different customer IDs, one goes to the base account and none goes to ID 43. Check the [fee sponsor and recipient rules](FEE-BUMP.md).
5. To check another sample, save **Sample CSV**, expand **Sample source and distribution account**, copy the sender, choose **Use your export**, and select the file. Run the check. The app requires a separate sender to prevent the transaction itself defining who was expected to pay.

## Catch a payment missing from the export

Open the [equal-total example](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/balance) to check both sides of a transfer list. In any pilot, you can opt into an additional comparison with Stellar RPC. This sends the requested transaction hashes to a second API. All eligible transactions must agree or results are withheld. [Scope, privacy, controlled routing tests and command-line verification](COVERAGE.md).

## Import and interpretation

Only use sanitized Testnet records. Import a Payments export from the pinned schema or a CSV with at least the following header fields. Column order is flexible. UTF-8, quoted fields, escaped quotes, CRLF and embedded newlines in quoted cells are supported. Unknown columns, duplicate headers, malformed quotes and inconsistent widths stop parsing.

```csv
ID,Amount,StellarTransactionID,Status,Asset.Code,Asset.Issuer,ReceiverWallet.Address
```

- Use up to 100 records, 256 KiB and 12 distinct transaction hashes. Include all related records together. Check one distribution account at a time. If the sender has rotated, use the account that actually disbursed for that period.
- Each eligible row needs a unique payment ID, [SUCCESS status](https://github.com/stellar/stellar-disbursement-platform-backend/blob/3388d1b50da7eb416e6f79e5d7d8bd432d641788/internal/data/payments_state_machine.go), positive decimal amount with at most seven fractional digits, the confirmed outer transaction hash and exact recipient. Use XLM with no issuer, or supply both credit code and issuer. A G address cannot replace a muxed M destination.
- The [reader](../src/settlement/sdpInput.ts) drops contact fields before creating the local preview. A live check sends public transaction references to Horizon, which can see the client IP. No login, execution permission, provider token or direct SDP connection is needed. The application does not store the CSV.
- [Matching](../src/settlement/sdp.ts) preserves full addresses and operation IDs. It compares the demand for each combination of transaction, sender, receiver, amount and asset against distinct compatible payment operations. A shortage holds the entire group. Extra matching payments warrant investigation. An explicit operation reference is checked against the entire current export for reuse. The checker never assigns by amount alone.
- A candidate is evidence for review. It cannot authenticate the original instructions, private customer ledger, business purpose or recipient ownership. Missing evidence cannot justify paying again. This path covers classic payments. Use the [separate ticket workflow](SETTLEMENT-CLI.md) for installments across transactions and prior allocations.

## Collect voluntary feedback

The participant can stop without sharing anything. **Give feedback** accepts coded selections, including technical problems, no fit and no interest. The private file remains on the device unless the participant chooses a private channel. Preparing a public comment requires a separate opt-in. It previews text for manual posting to [the volunteer thread](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/issues/1). Posts and usernames are public. Keep attachments, identities, account data and transaction references out of that thread.

With permission, summarize private responses from explicit local paths outside the repository.

```sh
npm run pilot:summary -- /path/to/first.json /path/to/second.json
```

Deduplicate voluntarily returned responses with the facilitator first. Roles are self-reported. The tool separates practice, unrelated and return visits. A positive answer is interest only. To establish adoption, document an authorized second session with independent operators and their outcome. For a controlled comparison see [the pilot method](MERCHANT-RESEARCH.md#proposed-pilot-and-decision-rule).
