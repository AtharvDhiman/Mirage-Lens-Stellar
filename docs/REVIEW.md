# Stellar Testnet refund review

An AI reviewer performed a second pass against commit `e278d69765ab75991242b57c34826a2996bf688d` on 24 December 2026. This was a scoped, offline correctness review. It carries no third-party audit or certification.

**Result.** All four archived orders matched their documented payment schedules. The review identified an ambiguous label for a settled approval. The follow-up change below addresses it.

## What the buyer received

| Archived case | Price | Approved | Payouts | Due on approval | Net cost before fees |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Partial XLM](../evidence/testnet/bundle.json) | 100 | 40 | 25 | 15 | 75 |
| [Completed XLM approval](../evidence/testnet/bundle.json) | 100 | 40 | 25 + 15 | 0 | 60 |
| [Circle USDC](../evidence/testnet/usdc.json) | 3 | 2 | 1 + 1 | 0 | 1 |
| [Varial XLM](../evidence/varial/archive.json) | 100 | 100 | 25 + 75 | 0 | 0 |

**Finding.** At the reviewed commit, the case heading displayed “Fully refunded” whenever the amount due on the approval reached zero. The detailed text explained the net cost, but the heading could imply a return of the entire purchase price.

**Resolution.** The [case view and mobile shortcut](../src/main.tsx) now show “Approved refund paid” for the two middle rows. Only the last row qualifies for “Fully refunded”. The [merchant queue](../src/wallet/Desk.tsx) distinguishes “Approval paid” from “Fully refunded” under the “Settled” filter. The underlying status and CSV value remain `Refunded` for compatibility. The [case](../tests/app.spec.ts) and [merchant](../tests/wallet.spec.ts) browser tests cover both outcomes. They are separate from the offline run reported below.

## Checks and evidence

- **Authorization.** The [contract](../contracts/refund-lens/src/lib.rs) requires the buyer on purchase and the recorded merchant on approval and each payout. It fixes the buyer and asset, caps a single approval at the purchase price, and caps cumulative payouts at the approval. The final allowed installment must settle the balance. The [new tests](../tests/review.test.ts) reconstruct the expected wallet intent before each of 15 archived actions. They check the source account, existing public signature and [authorization tree](../src/wallet/flow.ts). The four purchases and seven payouts each authorize a matching token transfer. The four approvals authorize none.
- **Amounts.** The [verifier](../src/verify.ts) compares recorded transfers with operation-level XLM balance changes or Circle USDC trustline changes. The tests compare returned and outstanding amounts with the schedules above. A separate 15 XLM direct transfer and a repeated receipt add nothing to the partial case. The [archival tests](../tests/archival.test.ts) exercise missing records with a local transport double. Incomplete evidence keeps the final totals unresolved.
- **Exports.** For each order the tests check amounts and truncated references in the [support JSON](../src/pack.ts) and [merchant CSV](../src/wallet/queue.ts). Neither output includes a full buyer or merchant address, order ID, installment ID or order transaction hash. Amounts and times can still identify a case. Full proof exports and receipt links are public. For PDF output, disable browser headers and footers to omit the page URL.
- **Receipt privacy.** Source inspection followed the [scanner](../src/scan/Scan.tsx), [local OCR worker](../src/scan/reader.ts), [model consent](../src/scan/Assist.tsx) and [model loader](../src/scan/vision.worker.ts). Receipt images and edits stay in component memory. The OCR worker uses local assets. Optional model requests use fixed asset URLs and disclose connection metadata to the host. The scanner compares references with already checked payouts. It does not submit OCR text for ledger lookup or add a claim to the total.

## Reproduce the offline checks

With the locked dependencies already installed, run from the repository root.

```sh
npm test -- --no-cache tests/review.test.ts tests/archival.test.ts tests/assurance.test.ts tests/ocr.test.ts tests/queue.test.ts tests/receipt-status.test.ts tests/verify.test.ts tests/vision.test.ts tests/usdc.test.ts
```

Node 22.19.0 and Vitest 5.1.2 passed **127 tests in nine files**, including eight new checks in `review.test.ts`. For just those eight, run `npm test -- tests/review.test.ts`.

This pass used the published captures and existing verification routines. It did not independently establish ledger inclusion, query current balances, rebuild the contract, sign transactions, run a browser or observe network traffic. Privacy conclusions describe the reviewed source paths. The [architecture](ARCHITECTURE.md) explains the trust assumptions and [release results](TEST-RESULTS.md) report separate browser and contract exercises.
