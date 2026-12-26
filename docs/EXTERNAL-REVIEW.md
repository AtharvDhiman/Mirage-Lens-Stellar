# Independent security review

**Open.** The [internal consent review](INTERNAL-REVIEW.md) and [archived payment checks](ASSURANCE.md) provide starting evidence. An independent professional report is still pending.

## Reviewer handoff

1. Record reviewer identity, independence, scope, exclusions, Git revision, tool versions and both lockfile hashes. Work in a clean checkout of the Stellar edition. Follow the [build prerequisites](RELEASE.md#build-and-verify).
2. Rebuild and compare the contract digest with the [Testnet manifest](../deployments/testnet.json). Save the command outputs privately and distinguish failures from checks skipped for missing prerequisites.

```sh
npm ci
npm run check
npm run test:contracts
npm run build:contract
npm run verify:testnet -- --replay
npm run verify:varial
```

3. Trace [contract authorization and payout limits](CONTRACT.md), [wallet consent](../src/wallet/flow.ts), evidence verification and local receipt handling. Confirm each signature covers the reviewed network, parties, asset and amount. Check that cancellation stops submission and unresolved confirmations stay pending. Inspect browser requests and storage using synthetic receipts.
4. For a separately authorized live exercise, use reviewer-owned disposable Testnet accounts. Follow a purchase through approval, a partial payout and payment of the remaining approved balance. Reconcile events and recipient balance changes at each step, separating fees. Keep keys, signing prompts and customer data out of the report.
5. Return a signed report with evidence, impact, severity, affected revision, remediation owner, residual risks and any untested areas. Record fixes and independent retests against their exact revisions. Track unresolved findings separately from report delivery.

## Ombudsman cases for human review

For each case, identify what reached the buyer and what evidence remains missing. These published narratives contain no paired receipt images and bank records for evaluation. Exclude both from OCR and settlement accuracy scores.

| Source | Review question | Expected interpretation |
| --- | --- | --- |
| [New Zealand Banking Ombudsman, case 95574](https://www.bankomb.org.nz/guides-and-cases/case-notes/95574) | Did the merchant's agreement cover all seven payments in practice? | Of $8,200 disputed, $4,000 was credited through the card dispute and $4,200 remained unrecovered. Keep the bank's separate goodwill offer outside purchase recovery. |
| [Canada OBSI, missing delivery](https://www.obsi.ca/en/news/posts/missing-delivery-leads-to-credit-card-chargeback-dispute/) | Did the buyer ultimately receive payment for the headphones? | The temporary credit was reversed. Both parties accepted reimbursement plus interest, but the case gives no confirmation of a subsequent credit. Leave receipt unconfirmed. |
