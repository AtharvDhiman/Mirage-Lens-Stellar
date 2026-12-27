# Before you retry a payout

A support lead sees a failed status. The same transaction can include a transfer that matches the expected recipient and amount. [Open the six-record history](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/retry) and inspect records 3 and 5. The first points to a 1 XLM operation for routing ID 42. The second uses the same case code for routing ID 43 at the same wallet. Ask for the original allocation and the custodian's record before taking any action.

The [operator research](OPERATOR-EVIDENCE.md) covers a historical status incident, the limits of that example, upstream corrections and competing tools. The sample business records are fictional. Its [three Testnet payments](../evidence/settlement/pooled.json) were made in one sponsored transaction.

## Using a history

1. Work with one public Testnet distribution account and its historical sender. Use **Sample CSV** to see the format. In **Use your export**, select a sanitized [SDP Payments CSV](SDP.md) with prior and proposed rows together. The first row is the header. Keep one record per payment ID.
2. Remove all personal fields. Optionally supply `ExternalPaymentID` with a consistent alias per underlying case. Use 1 to 128 letters, digits, dots, underscores, hyphens or colons. Empty aliases never match. Aliases are case-sensitive, local hints only. The reader drops them after computing related record numbers.
3. Review the number of distinct hashes. Include at most 100 records, 256 KiB and 12 distinct hashes. Unlike the [completed payment review](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot), retry review checks hashes on valid rows of every status. A history without any usable hash cannot be checked.
4. **Check on Testnet** sends the public hashes to Horizon and Stellar RPC. The services can see your IP. The app does not upload the file or sign a payment. If either service is unavailable, disagrees or lacks evidence, the live result is withheld. **Masked review** exports record numbers, evidence source, counts, reasons and next steps without amounts, codes, payment identifiers or accounts.

### What each result means

The [matcher](../src/settlement/retry.ts) compares classic payments from the specified sender by full destination, asset code, issuer and exact amount in seven-decimal units. A fee sponsor does not replace the sender. Successfully reported rows supply context for the review. Use the completed payment review to check their allocations separately.

| Finding | Evidence | What to verify |
| --- | --- | --- |
| Status conflict | A non-success row points to a transaction with matching payment fields. | The exact operation and status history |
| Related payment | Another record with the same case code points to a compatible transfer. | Whether both records represent one obligation |
| Route changed | A related transfer matches the amount, asset and underlying wallet but uses a different destination. | The routing assignment in effect at the time |
| Same payment details | A payment in the supplied history fits the fields. | The operator's original instructions for potentially distinct payments |
| Reference repeated | The code recurs without enough evidence to link a payment. | Case code reuse and history |
| No match in scope | The selected history supplies no matching operation. | Other transactions or a separate off-chain payment |
| Check input | A field or identifier needs correction. | The source export |

A payment may trigger several warnings. An operation cannot establish the business purpose of a payment or an internal credit to a customer of a shared wallet. There is no automatic assignment, tally of money at risk or permission to retry. An incomplete file can hide a payment. The tool has no live SDP connection, external settlement verification or mainnet support.

## Use from a local queue

Run from the project directory after `npm ci`. Replace `G_ACCOUNT` with the public Testnet sender. The sample runs offline by default.

```sh
npm run --silent retry -- --sample
npm run --silent retry -- --sample --live
npm run --silent retry -- --check history.csv
npm run --silent retry -- --live history.csv G_ACCOUNT --fail-on-review
```

The [CLI](../scripts/retry.ts) writes masked CSV to standard output and diagnostics to standard error. Exit 0 means the command completed. Exit 1 withholds results after an evidence failure. Exit 2 indicates invalid input or arguments. With `--fail-on-review`, exit 3 means there are records for a person to review. The offline `--check` only validates the input. Never connect an exit code directly to a payment action.

## Public Testnet measurement

On 27 December 2026 the [bounded sampler](../scripts/compatibility.ts) examined 730 public feed records, including 150 direct payments across 122 transactions. It skipped the two example transactions. Of 137 supported payments, 27 used XLM and 110 used credit assets. The decoder held 7 self-payments and 6 issuer destinations. This coverage excludes unsupported operations. The [aggregate record](../evidence/settlement/retry-probe.json) contains no transaction or account identifiers.

Exactly 100 of the 150 direct payments belonged to transactions with only one operation. Of those, 89 decoded. Each of those 89 provided a complete transaction for four controlled checks. The payment details came from Testnet. The status, case link and altered inputs were generated for this experiment.

| Controlled check | Expected outcome | Observed |
| --- | --- | ---: |
| Mark a row failed and supply its transaction hash | Status conflict | 89 / 89 |
| Add an unsubmitted row with the same fields and alias | Related payment | 89 / 89 |
| Change the amount by one stroop | No exact candidate | 89 / 89 |
| Substitute a different sender | No payment linked | 89 / 89 |

These are paired checks on the same 89 operations. They cannot estimate how often a real team retries, how much money was saved, or how reliably real merchants assign case codes. Separately, an operations lookup on four sampled transactions agreed with all six observed payments there. These observations share Horizon as a source. The interactive demo additionally requires RPC agreement for live results.

```sh
npm run test:compatibility -- --cursor 27793416272216064
npm run test:operator
```

The cursor fixes the upper boundary at the start of ledger 6,471,159. Network history can expire. The operator checks use local fixtures.
