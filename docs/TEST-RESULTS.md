# Test results · 24 December 2026

The public orders are Testnet transactions. Synthetic mutations, browser adapter doubles and the Soroban SDK host have separate outcomes below. No real funds, personal browser profile or installed wallet were used.

| Check | Observed result |
| --- | --- |
| `npm ci`, `npm run check` | Node 22.19.0 on Windows. 87 unit tests passed in three files, including 25 OCR and 19 wallet tests. TypeScript, ESLint, Prettier and production build passed. 40 emitted files passed the static allowlist. npm audit reported zero known vulnerabilities. |
| Contract | [13 passing Rust tests](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/actions/runs/51538293554). Authorization trees, two distinct parties, insufficient funds, rollback, replay protection, stale calls, cap and final-slot rules, storage, restoration, reset and compiled Wasm. Native and synthetic credit-asset tests used real SAC utilities. |
| Build identity | The optimized 9,881-byte Wasm from Linux CI and the independent WSL CLI build matched. The executable and fetched code were checked against the [deployment digest](../deployments/testnet.json). |
| Testnet reads | `npm run verify:testnet` confirmed all 12 indexed hashes. At ledgers 6415058 and 6415059 the verifier found 25/15 and 40/0 XLM returned/remaining. Operation-level account balance changes matched the SAC events, excluding network fees. Net buyer transfers were −75 and −60. |
| Testnet simulation | Duplicate installment and overpayment returned contract errors 8 and 9. Read-back stayed at 25. These failures were simulated. [Captured observations](../evidence/testnet/bundle.json). |
| Public release | [CI and Pages](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/actions/runs/51539392274) passed. Fresh public clone at 4496206 passed locked install, typecheck, lint, format, 84 tests and build. Three later regression tests cover balance changes, instance pinning and incomplete event pagination. |
| Initial browser suite | 14 deterministic tests plus two opt-in live checks passed on the nested preview and the Pages URL. Chromium 161.0.8219.4 and WebKit 27.2, new contexts, widths 360, 390, 768 and 1440. Viewports are emulated. No physical-device claim. |
| Public links | Stellar Expert rendered the expected Testnet contract and all 12 transaction summaries with successful status. The downloaded sample PNG matched the repository file byte for byte. Local OCR found its 40 XLM claim and a 15 XLM discrepancy. |

## Stellar interface update

The updated production preview passed all 18 browser tests, including two live RPC checks. Six viewport widths were tested in Chromium and WebKit at 360, 390, 768, 860, 1024 and 1440 pixels. New checks cover keyboard zoom and dismissal, byte-for-byte PNG download, the side-by-side review, the mobile result shortcut, evidence and report navigation, and all workspace links. The new fictional receipt produced the expected 40 XLM claim in both browsers. Its decorative stripe can introduce noise in raw OCR. Inspect the original image before relying on text recognition.

The separate nine-file benchmark passed 9/9 per browser in 5.554 seconds on Chromium and 7.342 seconds on WebKit in this preview. A fresh Testnet read at ledgers 6418386 and 6418387 confirmed the partial and complete amounts and all 12 transaction references. The contract and recorded orders are unchanged.

## Reconciliation scorecard

[28 labeled scenarios](../tests/verify.test.ts) modify or reorder public facts deterministically. The expected gap and disposition are defined separately from the reducer. Nine cases required a definitive amount and all nine were correct. Nineteen had incomplete or inconsistent evidence and all nineteen correctly required review. There were **zero wrong definitive results, zero extra reviews and zero failures**. A review is never scored as a correct definitive amount.

The experiments cover wrong network, contract, issuer, asset, parties, ledger, order, missing records, reordered events, out-of-protocol transfers and duplicate positions. A separate property test generates 300 pairs of equal-sized unique installments with three permutations each. The amount suite includes 1,001 fixed-point round trips. XDR failure, pending, forged flags, malformed imports and transport faults are tested without reporting extra live transactions.

## Browser and document checks

Run `npm run build`, `npx playwright install chromium webkit` and `npm run test:e2e`. See [the release guide](RELEASE.md) for live switches. Tests exercise deep links, history navigation, included and excluded rows, rechecks, hash lookup, file scan, correction, undo, reset, JSON masking and print-media visibility. The buyer and merchant tests use the official Varial SDK with a synthetic extension peer. They cover network mismatch, cancellation and account mismatch. An extension was never asked to sign.

Run `node scripts/ocr-bench.mjs https://atharvdhiman.github.io/Mirage-Lens-Stellar/` for the nine-file OCR benchmark. Eight original receipts and one resized copy include a cropped reference, wrong address, JPEG noise, separate balance and different statuses. Each browser matched 9/9 independent expectations on the deployed application. Batch wall times were **5.939 seconds on Chromium** at 1440 × 870 and **5.956 seconds on WebKit** at 390 × 870. The integrated preview measured 7.680 and 7.251 seconds, respectively. No unexpected review, wrong comparison or benchmark failure occurred. A comparison never authorizes payment. The privacy check found no canary text in network requests or console logs and no request body. See [OCR notes](OCR.md) for limits, isolated measurements and model identity.

A real Chromium CPU worker returned Initiated for fixture B. The integrated consent flow was also exercised with an uncertain synthetic row. It made no model request before consent, then made only asset GETs. The model's response was outside the allowed labels and was rejected for manual review. This is a failed classification and a successful guard. No accuracy gain, paired AI evaluation or cross-device inference is claimed.

## Wallet and asset boundaries

`npx tsx tests/wallet-live.ts` prepared unsigned Testnet transactions using the seeded public identities. Purchase simulation at 6414909 gave a fee ceiling of 0.0475901 XLM and payout simulation at 6414910 gave 0.0439547 XLM. Both review screens also opened in Chromium with a simulated identity and were canceled before signing. Merchant event discovery found both orders. The seed script separately signed actual SDK transactions with isolated disposable accounts.

Both Circle Testnet USDC trustlines were created. Circle's public faucet required a human check. At ledger 6415039 the authorized buyer line still held zero. The live preflight correctly rejected insufficient funds. The funded USDC path remains unverified. USDC host tests and issuer mutations use explicit test doubles.

## Failures fixed during the run

A direct Cargo build failed because this SDK requires Stellar CLI 30. The workflow now verifies the official CLI archive before building. A reset test passed an object handle across two Soroban hosts. It now recreates the same ID bytes in the new environment. A transient Windows journal rename failure was recovered by polling the existing transaction hash. A missing font entry point, a blocked embedded font and Playwright JSON loading were corrected before the passing release. No failed live check was replaced with simulated proof.
