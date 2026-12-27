# Test results

## 27 December 2026 · Payout retries, corrections and receipt language

- The [operator exercise](OPERATOR-EVIDENCE.md) passed five retry decisions, five refund version pairs and a duplicate-ID ambiguity check. The [Testnet probe](RETRY.md#public-testnet-measurement) supported 137 of 150 observed payments. Each of four controlled variations matched expectations for all 89 supported single-operation examples. The statuses and case codes were invented. No merchant outcomes are inferred.
- The [frozen reader comparison](READER-NEXT.md#second-blind-test-and-final-evaluation) improved assisted agreement from 66 to 83 of 120 new synthetic messages. Ten of 20 credit labels were recognized. No assisted false credit was observed. The [results](../evidence/reader/dec27.json) also include the raw classifier and two earlier sets disclosed during development.
- Offline Chromium rechecked previously evaluated, masked Open Collective screenshots during development. The [expense badges](PUBLIC-RECORDS.md) matched 58 of 58 available images from 60 selected. [Contribution histories](PUBLIC-RECORDS.md) matched 115 of 116 available from 120 selected, with one missed entry. The [Europe host](ACTIVITY-EVALUATION.md) matched 33 of 33 available from 40 selected, with seven positive examples unavailable. Neither history test produced a false refund entry. These separate tasks assess visible text. They cannot establish final payment status. The earlier seven-platform excerpts were unavailable for a new run.
- The local suite passed 806 unit tests, the ticket benchmark, type, lint and format checks, and production build inspection. The development preview passed 118 browser tests across Chromium and WebKit with live checks enabled. Two subsequent wording fixes were covered by unit and reader reruns. The phone results below predate these changes.


## 27 December 2026 · Phone verification

On one [physical Android phone](PHONE.md#android-evidence), two automated runs passed portrait and fullscreen landscape fit, sample OCR, touch input and reopening the saved sample file. The 26 December report marked landscape as “Not tried”. See the [27 December results](../evidence/android/2026-12-27.json) and the separate [browser emulation runs](PHONE.md#browser-emulation).

Chrome 159 on Android 15 rechecked four existing Testnet orders. The partial refund showed 15 XLM outstanding. The completed XLM, Circle USDC and desktop-signed Varial orders each showed zero remaining. The sample receipt comparison also flagged the 15 XLM difference. The phone signed no transactions.

Six separate [browser checks](../tests/app.spec.ts) passed on the public site in Chromium and WebKit. Each engine checked the XLM orders and transaction lookup, replayed USDC, and verified the Circle and Varial examples against Testnet. These runs did not use an Android handset.

## 26 December 2026 · Equal totals and recipient discrepancies

- [Payment coverage](COVERAGE.md) agreed with exhaustive assignment on 64 controlled routing lists. Both Chromium and WebKit reproduced the 3 XLM pooled case and the six-operation 30 XLM batch against live Horizon and RPC from a local build. Altering the simulated RPC transaction position withheld results.
- Type checking, lint, formatting, 696 unit checks across 45 files, the ticket benchmark, the production build and all 96 local browser tests passed. The [route check](PERFORMANCE.md) includes a compressed-size budget on Verify and recovers navigation after a missing USDC archive.
- All 14 default contract tests and the additional [1,024-order scale case](SCALE.md) passed locally. The Wasm hash remains unchanged. Seventeen prior Testnet references and the Varial purchase with 25 and 75 XLM refunds were rechecked.
- The [mixed regression](STATUS33.md) gained nine correct labels when all eligible suggestions were included. The [two new sets](BLIND33.md) were substantially harder. The final assisted readings matched 50/96 and 39/72 after a false credit on an order with a refund link was addressed. These post-diagnosis scores are regression checks only.

## 26 December 2026 · Merchant export pilot

- The [Payments CSV pilot](SDP.md) uses nine fictional records and six captured Testnet operations. The [pooled case](FEE-BUMP.md) separates two routing IDs from a base-account payout under a fee sponsor. The recipient's underlying balance grew by 3 XLM. A claim on a third routing ID remained unmatched.
- The [public feed check](COMPATIBILITY.md) decoded 142 of 150 direct payments. All 32 sponsored operations and seven muxed recipients passed in the bounded sample. The remaining eight were six self-payments and two returns to issuers. An alternate lookup reproduced four of four sampled transaction results. Neither feed activity nor project tests establish independent product usage.
- The [wording review](FIELD32.md) checked hold, failure, cancellation and reversal notices. Four selected contradictory messages now ask for review. The 144-message synthetic comparison still matched 138 raw and 122 with assisted interpretation including external wording.
- The release build passed type checking, lint, formatting, 643 unit tests across 43 files and the controlled ticket benchmark. An initial parallel browser run timed out in WebKit while the output folder was being rebuilt. The isolated case passed twice and all 92 browser tests passed on the stable local build. Live Horizon requests also reproduced both pilot examples in Chromium and WebKit. The standard contract run passed 14 cases. The optional scale test was not part of this run. The Wasm digest remained unchanged. XLM, USDC and Varial receipts were rechecked on Testnet.

## 26 December 2026 · Classic Stellar payment reconciliation

- On [ledger 6,455,340](https://stellar.expert/explorer/testnet/tx/ebaf2fad6159d28b603e7327ab12ed4e56a5ee7a87012d44f6253595b7b7eb77) six classic XLM payments transferred 30 Testnet XLM. The [captured payments](../evidence/settlement/batch.json) are real Testnet operations. The [tickets](../evidence/settlement/tickets.csv) and [allocations](../evidence/settlement/payouts.csv) are fictional.
- Both Chromium and WebKit loaded the replay and fetched the six operations from live Horizon. Each browser found four exceptions across six tickets after importing the sample, then downloaded the masked results. The [CLI](SETTLEMENT-CLI.md) reproduced the live results. [Automated browser tests](../tests/settlement.spec.ts) separately use controlled HTTP responses to exercise missing access, cancellation, privacy and narrow layouts.
- [Twelve controlled batches](MERCHANT-RESEARCH.md#compare-review-methods) supplied ten positive and ten negative decisions. The batch checker matched all 20 labels and passed 84 ordering checks. These are software checks. No real customer accuracy or pilot time savings are implied.
- The unit suite passed 551 tests across 38 files. All 82 browser checks passed locally across Chromium and WebKit. The default Rust suite passed 14 tests, and the optional [compiled scale check](SCALE.md) separately passed with 1,024 local orders and 10,240 attempted writes. Live rechecks confirmed the earlier XLM and USDC orders and the Varial full refund. The contract Wasm digest was unchanged.

## 26 December 2026 · Activity reader follow-up

- 423 unit tests across 30 files passed, including [file validation and cancellation](IMAGE-HANDLING.md), status direction checks and clipped payment lists.
- The [new public sample](ACTIVITY-EVALUATION.md) matched 32/33 available images in each view, or 32/40 selected pages. [Retail keyword matches](RETAIL-CHECK.md) stayed at 343/361. [New synthetic notifications](GENERALIZATION.md) improved from 105/120 to 108/120 assisted compared with d8bd470. Review the limitations with each result.
- [4,096 interleaved lookups](REPLAY-LOAD.md) matched expected totals, withheld results and cancellation using four archived orders. This measured offline verification.
- Read-only Testnet checks verified the 17 earlier transaction hashes at ledgers 6452949 through 6452951 and the four extension hashes at ledger 6452955. Both buy and installment simulations at ledger 6452957 were unsigned. The deployed contract code was unchanged.

## 26 December 2026 · Earlier run

- Build checks passed on Windows with 382 tests in 27 files. The static allowlist accepted 46 files. npm audit reported zero known issues at the time of the run. The [internal wallet review](INTERNAL-REVIEW.md) and [independent review handoff](EXTERNAL-REVIEW.md) describe the scope.
- [Compiled contract](SCALE.md) passed the 14 default tests and the separate 1,024-order exercise. Release Wasm and the public contract address were unchanged.
- The Testnet verifier checked 17 transaction hashes across three orders at ledgers 6452427 through 6452429. Live verification of four earlier extension transactions at ledger 6452433 confirmed the 100 XLM purchase, approval and two payouts of 25 and 75 XLM. New buy and installment simulations at 6452425 and 6452426 were unsigned.
- [Synthetic challenge](GENERALIZATION.md) matched 114/120 assisted, or 109/115 excluding training wording. The updated Chromium build also matched 115/116 masked [public histories](PUBLIC-RECORDS.md) with four additional pages unavailable. The latter check detects a refund entry in the displayed history. Neither benchmark verifies customer bank settlement.
- The initial browser run found that the new confirmation label also matched a paragraph selector used by the equal-USDC test. The test now reads the specifically labeled buyer address. Both engines passed the corrected case, the [mixed report](MARKET.md), [device self-check](PHONE.md) and provider study. Browser emulation does not establish physical phone performance. The local study summary had zero responses.

## 25 December 2026

The public orders are Testnet transactions. Synthetic mutations, browser adapter doubles and the Soroban SDK host have separate outcomes below. All transfers used disposable Testnet accounts. A separate [installed Varial extension run](../evidence/varial/) used isolated Chromium profiles. No personal wallet or Mainnet funds were used.

| Check | Observed result |
| --- | --- |
| `npm ci`, `npm run check` | Node 22.19.0 on Windows. 330 unit tests passed in 24 files. The [internal evidence review](ASSURANCE.md) uses a second implementation for archived transactions. Other checks cover the [wording review](REVIEW.md), merged keyword flags and uncertainty in field scores. TypeScript, ESLint, Prettier and production build passed. 43 emitted files passed the static allowlist. npm audit reported zero known vulnerabilities. |
| Contract | [13 passing Rust tests](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/actions/runs/51538293554). Authorization trees, two distinct parties, insufficient funds, rollback, replay protection, stale calls, cap and final-slot rules, storage, restoration, reset and compiled Wasm. Native and synthetic credit-asset tests used real SAC utilities. |
| Build identity | The optimized 9,881-byte Wasm from Linux CI and the independent WSL CLI build matched. The executable and fetched code were checked against the [deployment digest](../deployments/testnet.json). |
| Testnet reads | At ledgers 6438631, 6438632 and 6438633, the verifier confirmed 25/15 and 40/0 XLM and 2/0 USDC returned/remaining. It matched 17 transaction hashes. Net buyer transfers excluding fees were −75 XLM, −60 XLM and −1 USDC. Live Varial verification at ledger 6438636 confirmed another four hashes and 100/0 XLM. |
| Testnet simulation | Duplicate installment and overpayment returned contract errors 8 and 9. Read-back stayed at 25. These failures were simulated. [Captured observations](../evidence/testnet/bundle.json). |
| Release pipeline | [Check and publish](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/actions/workflows/release.yml) uses a clean checkout, locked install, web checks, browser tests and compiled contract tests before Pages deployment. |
| Browser suite | 58 deterministic tests plus six opt-in live checks passed on the production preview. Chromium 161.0.8219.4 and WebKit 27.2 ran in new contexts. Emulated widths included 320, 360, 390, 768, 860, 1024 and 1440 pixels. This run used emulation. See the [Android record](PHONE.md#android-evidence) for separate hardware coverage. |
| Public links | Stellar Expert rendered the expected Testnet contract and all 21 transaction summaries with successful status. The downloaded sample PNG matched the repository file byte for byte. Local OCR found its 40 XLM claim and a 15 XLM discrepancy. |

The [cross-platform check](PLATFORMS.md) covers provider messages, retail controls and separate email examples. The [receipt trail tests](../tests/trail.spec.ts) cover repeated images, equal payouts, user corrections, withheld references and masked exports. The [classifier evaluation](STATUS-EVALUATION.md) distinguishes reviewed examples from first readings of new synthetic cases.

The [phone review](PHONE.md) covers tap targets, keyboard focus, landscape scrolling and enlarged text. The [link comparison](FIELD-VALIDATION.md#checking-cropped-captures-with-a-reference) identifies four purchases when supplied with their public references. They remain four abstentions in the phone screenshot benchmark.

The [public record evaluation](PUBLIC-RECORDS.md) measures contribution refund entries and expense reimbursement badges separately. The [new UI tests](../tests/public-records.spec.ts) exercise a paid header with a later refund row and a deliberately unexpected label color. They check local processing, clearing the images and preserving the 25/15 XLM result. The scanner volunteer task uses only the included fictional receipt. We collected no human responses.

## Stellar interface update

The current preview covers keyboard zoom and dismissal, byte-for-byte PNG download, side-by-side review, mobile navigation, evidence inspection and report export. It checks that the USDC symbol fits on one line and that offline import restores the selected currency. The fictional receipt produced the expected 40 XLM claim in both browsers. The decorative stripe can introduce noise in raw OCR. Inspect the original image before relying on text recognition.

The previous nine-file benchmark matched 9/9 expectations per browser in 3.392 seconds on Chromium and 3.912 seconds on WebKit. Five archival tests cover missing or out-of-order entries. Incomplete receipts leave the independently checked amount visible and the final result unresolved.

## Receipt and merchant checks

[Real retail scans](FIELD-VALIDATION.md) produced correct decisions on all three keyword flags for 343/361 images (95.01%). Refund wording was found on 69/74 positive receipts. On the [120-image synthetic benchmark](STATUS-EVALUATION.md), the assisted policy initially matched 99/120 with two false Paid results. After reviewing the errors it matched all 120, including 20 unclear cases. This is a regression score. The independent ten-line VisionPsy2 test is documented in [OCR.md](OCR.md#paired-status-check). Neither benchmark measures human performance.

Browser tests exercise one-click receipt scanning, local wording review, masked export after edits and reference matching for equal USDC amounts. The merchant desk separates 15 XLM outstanding from 0 USDC due across four archived orders. Filtering to unpaid cases left one masked row. An [opt-in volunteer study](../submission/USABILITY.md) covers human review. Its automated tests simulate participation. No human responses were collected.

## Reconciliation scorecard

[28 labeled scenarios](../tests/verify.test.ts) modify or reorder public facts deterministically. The expected gap and disposition are defined separately from the reducer. Nine cases required a definitive amount and all nine were correct. Nineteen had incomplete or inconsistent evidence and all nineteen correctly required review. There were **zero wrong definitive results, zero extra reviews and zero failures**. A review is never scored as a correct definitive amount.

The experiments cover wrong network, contract, issuer, asset, parties, ledger, order, missing records, reordered events, out-of-protocol transfers and duplicate positions. A separate property test generates 300 pairs of equal-sized unique installments with three permutations each. The amount suite includes 1,001 fixed-point round trips. XDR failure, pending, forged flags, malformed imports and transport faults are tested without reporting extra live transactions.

## Browser and document checks

Run `npm run build`, `npx playwright install chromium webkit` and `npm run test:e2e`. See [the release guide](RELEASE.md) for live switches. Tests exercise deep links, history navigation, included and excluded rows, rechecks, hash lookup, file scan, correction, undo, reset, JSON masking and print-media visibility. The buyer and merchant tests use the official Varial SDK with a synthetic extension peer. They cover network mismatch, cancellation and account mismatch. The separate installed extension exercise below covered actual signing.

Run `node scripts/ocr-bench.mjs https://atharvdhiman.github.io/Mirage-Lens-Stellar/` for the nine-file OCR benchmark. Eight original receipts and one resized copy include a cropped reference, wrong address, JPEG noise, separate balance and different statuses. Each browser matched 9/9 independent expectations on the deployed application. Batch wall times were **5.939 seconds on Chromium** at 1440 × 870 and **5.956 seconds on WebKit** at 390 × 870. The integrated preview measured 7.680 and 7.251 seconds, respectively. No unexpected review, wrong comparison or benchmark failure occurred. A comparison never authorizes payment. The privacy check found no canary text in network requests or console logs and no request body. See [OCR notes](OCR.md) for limits, isolated measurements and model identity.

A real Chromium CPU worker returned Initiated for fixture B. The integrated consent flow was also exercised with an uncertain synthetic row. It made no model request before consent, then made only asset GETs. The model's response was outside the allowed labels and was rejected for manual review. This is a failed classification and a successful guard. In the original [four-case paired trial](OCR.md#paired-status-check), the model mislabeled a denial and an in-progress return as Paid. The new guard required manual inspection of all three positive suggestions. Both workflows left four cases unresolved with zero wrong definitive statuses displayed. The revised vision reader matched all ten targeted synthetic status labels before its guard. The revised rules also matched all ten. The experiment did not demonstrate superiority over rules alone or cross-device inference.

## Wallet and asset boundaries

`npx tsx tests/wallet-live.ts` prepared unsigned Testnet transactions using the seeded public identities. Purchase simulation at 6414909 gave a fee ceiling of 0.0475901 XLM and payout simulation at 6414910 gave 0.0439547 XLM. Both review screens also opened in Chromium with a simulated identity and were canceled before signing. Merchant event discovery found both orders. The seed script separately signed actual SDK transactions with isolated disposable accounts.

The [installed Varial run](../evidence/varial/README.md) used the extension for a 100 XLM purchase, 100 XLM approval and two payouts of 25 and 75 XLM. The verifier checks the four source signatures, envelope hashes, operation balances, events and order records. Fees were 0.1175037 XLM. The signed archive can be checked with `npm run verify:varial` or compared with current data using `npm run verify:varial -- --live`.

Initially the authorized buyer line held zero at ledger 6415039 and the live preflight correctly rejected insufficient funds. A later [direct Testnet exchange](../evidence/testnet/README.md#circle-testnet-usdc) acquired 3 USDC for 1.5287585 test XLM. The SDK purchase of 3 USDC, approval of 2 USDC and payouts of 1 USDC each succeeded. Verification compared the official asset, both parties and their trustline balance changes. Offline replay produced 0/2, 1/1 and 2/0 USDC. Funding was a separate self-payment and contributes nothing to the refund.

## Failures fixed during the run

A WebKit live hash lookup reported a dropped connection and withheld the refund result. The [transport](../src/chain.ts) now retries four named read methods once after 350 ms for a network failure or HTTP 502, 503 or 504 without a Retry-After header. Both attempts share the same 20-second deadline. Canceling stops the retry. The [transport tests](../tests/rpc-read.test.ts) also cover rate limits, malformed responses and explicit RPC failures. Simulation and transaction submission never use this automatic retry.

A direct Cargo build failed because this SDK requires Stellar CLI 30. The workflow now verifies the official CLI archive before building. A reset test passed an object handle across two Soroban hosts. It now recreates the same ID bytes in the new environment. A transient Windows journal rename failure was recovered by polling the existing transaction hash. A missing font entry point, a blocked embedded font and Playwright JSON loading were corrected before the passing release. No failed live check was replaced with simulated proof.
