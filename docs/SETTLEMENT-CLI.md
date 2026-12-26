# Check a merchant payout file from the command line

A support lead can compare a ticket export with a payout manifest before closing a shift. This read-only tool checks **classic payment operations on Stellar Testnet**. It needs no wallet, secret, contract migration, server or customer data. It cannot authorize payments, update a help desk or establish that a refund was owed.

## Reproduce the example

Use Node 22.19 or newer. Run `npm ci` from the repository root once. Run either command below. The first decodes the [archived Horizon responses](../evidence/settlement/batch.json) offline. The second requests the same operations from Horizon Testnet and compares all six payments and the expected decisions. A reset or missing history can prevent the live check.

```sh
npm run --silent settlement -- --sample
npm run --silent settlement -- --sample --live
```

The [Testnet transaction](https://stellar.expert/explorer/testnet/tx/ebaf2fad6159d28b603e7327ab12ed4e56a5ee7a87012d44f6253595b7b7eb77) contains six XLM payments. The ticket assignments are fictitious. The expected output has two matched amounts and four exceptions.

| Ticket CSV line | Decision | Reason |
| --- | --- | --- |
| 2 | Amount matched | Two installments of 7 and 3 XLM equal 10. |
| 3 and 4 | Shared operation | The same operation is listed twice. Both claims need review. |
| 5 | Below expected | 7 of 9 XLM has supporting evidence. |
| 6 | Wrong recipient | The 2 XLM payment went to another account. |
| 7 | Amount matched | A separate operation covers 4 XLM. |

The same example is available as [tickets.csv](../evidence/settlement/tickets.csv) and [payouts.csv](../evidence/settlement/payouts.csv). Try them in the [local file reader](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/settlement/import). Click **Check live payments** to send the public operation IDs to Horizon. If you only have a transaction hash, use **Find operations**. It sends that hash and lists candidate payments. Use the original manifest to make the assignment.

## Integrate a shift export

Copy only the necessary columns to two local UTF-8 CSV files. Use synthetic ticket aliases. Keep addresses, amounts and review files outside version control. The following pair exercises one split payment against the public example.

`tickets.csv`

```csv
ticket,sender,recipient,asset,issuer,expected
R-101,GD2BEN6VYG4FICPHG5T52K3UVCHLIT4ZXLNHXMYTJ2IFSPWOMNE24JTY,GCMMZDCMC4ZQ57LUTF2K2Q5U742G4NDW2JYPREW7SYLYU5HSZCIYPL2S,XLM,,10
```

`payouts.csv`

```csv
ticket,transaction,operation
R-101,ebaf2fad6159d28b603e7327ab12ed4e56a5ee7a87012d44f6253595b7b7eb77,op_27725474184568833
R-101,ebaf2fad6159d28b603e7327ab12ed4e56a5ee7a87012d44f6253595b7b7eb77,op_27725474184568834
```

- Each file accepts up to 32 KiB and 100 data rows. Use the exact headers and order above. Avoid embedded commas, line breaks, notes and extra columns.
- Use one unique, case-sensitive alias per ticket. Start with an ASCII letter and use up to 24 letters, digits, underscores or hyphens. Supply a G sender and a G or M recipient with a different underlying account and a positive amount with up to seven decimal places. Leave the issuer blank for XLM. Supply the exact code and issuer for credit assets.
- Each payout row must reference an existing ticket. Include a 64-character lowercase transaction hash and the full decimal Horizon operation ID. Keep the `op_` prefix in spreadsheets to prevent rounding. An order number or operation index cannot replace that ID. A ticket with no reference stays open for review.
- Check a maximum of 30 distinct hash and operation pairs per run. Include potentially overlapping claims together. To exclude an earlier allocation, append a row with the reserved alias `PRIOR` to the payout file, for example `PRIOR,ebaf2fad6159d28b603e7327ab12ed4e56a5ee7a87012d44f6253595b7b7eb77,op_27725474184568833`. That example puts the split ticket above on hold. The list blocks reuse of the same operation ID even if a hash is mistyped. Prior entries alone never trigger a lookup. Only the supplied history is checked. This local exclusion list cannot authenticate the supplied history.

```sh
npm run --silent settlement -- --check tickets.csv payouts.csv
npm run --silent settlement -- --live tickets.csv payouts.csv --fail-on-review > decisions.csv
```

`--check` validates the two files offline, writes a status to stderr and leaves stdout empty. It makes no payment finding. `--live` checks the network and sends public operation IDs to Horizon Testnet. The service can see which operations were requested together and the requester's IP. The CLI keeps the ticket file, aliases and expected values local. It does not upload the supplied hashes. Horizon remains the source of inclusion and execution evidence. Use the confirmed outer hash for a [fee-bump payment](FEE-BUMP.md). A muxed recipient needs the full M address. Muxed senders and non-payment operations are outside this check.

## Route the result

Keep stdout and stderr separate. `--silent` keeps npm banners out of the CSV. Join each result to the original ticket by its 1-based line number including the header. Never reorder the input before joining. The output omits aliases, account IDs, asset codes, issuers, hashes and operation IDs. Amounts remain visible. Asset groups apply only to this run.

| Exit | Meaning | Handling |
| --- | --- | --- |
| 0 | Command completed | Check the selected mode. Without strict mode the report can contain exceptions. |
| 1 | Lookup interrupted, sample unavailable or sample mismatch | Discard any redirected output. Retry when evidence is available. |
| 2 | Invalid arguments or input | Fix the local files or flags. No CSV result. |
| 3 | Report completed with exceptions under `--fail-on-review` | Keep the CSV and route exceptions to a reviewer. |

An individual receipt can be unavailable during a successful run. The affected ticket may show **Unverified** with an unknown difference. An unknown difference cannot justify another payment. For a matched amount, confirm the original instruction and the operation allocation before closing the ticket. A valid transfer alone cannot establish its business purpose.
