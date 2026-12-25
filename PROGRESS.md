## Progress

- 2026-12-24T12:51:08.0862722+05:30 Checked resolved standalone D: root, no parent git tree or redirection. Created fresh main and edition marker.
- 2026-12-24 07:38 UTC · Published isolated history and switched contract builds to required Stellar CLI 30.1.0 after Cargo-only rejection. CI 51538293554 passed all 13 Rust tests after correcting the reset fixture.
- 07:40–07:43 UTC · Wasm read-back matched. Two XLM examples, one unrelated transfer and two simulation failures captured. Independent verification found 25/15 and 40/0.
- 07:47 UTC · 84 unit tests, 16 local browser checks including live reads, and 9/9 OCR cases per browser passed. Both USDC trustlines opened. Circle faucet requested human verification.
- 07:51–07:53 UTC · Initial Pages deployment passed web, Rust and browser CI. A clean public clone built. Both browsers passed all 16 public checks and nine OCR comparisons each.
- 07:54–07:56 UTC · Added XLM balance checks, instance address and cursor safeguards. All 87 unit tests passed. Refetched all 12 hashes and confirmed 25/15 and 40/0.
- 12:35 UTC · Recreated the original investigator layout for Stellar, including mobile, receipt inspection, scanner and wallet views. The production preview passed 18 browser checks and all nine OCR samples on both engines. Rechecked 12 Testnet hashes and both order balances. No contract or signing changes.
- 15:45–15:47 UTC · Two isolated desktop Varial profiles signed a 100 XLM purchase, approval and payouts of 25 and 75 XLM. Rechecked the four signatures, order and account changes in a separate capture at 16:24 UTC.
- 16:25–16:26 UTC · A direct Testnet exchange funded 3 Circle USDC. Captured a purchase of 3, approval of 2 and two distinct 1 USDC payouts. Rechecked both trustline balances, the issuer and all 17 indexed transactions.
- 16:35 UTC · Added seven-snapshot replay, Varial lookup, archive handling and manual review of model payment suggestions. The paired four-case trial showed no improvement. The preview matched all nine OCR expectations per browser.
- 16:37 UTC · Full release checks passed, including 13 Rust tests, 22 browser checks and 17 Testnet transaction rechecks. The final build passed 104 unit tests including three added trustline, funding and recovery checks. A repeated USDC seed preserved the public evidence byte for byte.
- 17:06 UTC · Evaluated the new text reader on 72 previously unseen synthetic lines after two development sets. The parser matched 63/72 and the assisted policy matched 64/72. VisionPsy2 normalized statuses matched 10/10 in a separate targeted trial.
- 17:10 UTC · Confirmed 17 hashes and all three SDK orders after adding event and ledger consistency checks. Passed 140 unit, 13 Rust and 28 browser checks, including merchant filtering, local receipt matching and masked exports. No contract change.
- 17:50 UTC · Measured 361 retail scans after training on the separate 626-image split. All three keyword decisions matched on 327 images. Customer status accuracy still requires labelled real refund receipts.
- 17:57 UTC · Rechecked 21 live transaction hashes and four orders. The 38 browser cases passed across both engines. Updated the explorer reader for mobile headers, retested touch input, and passed 190 unit checks. All 21 desktop and 17 narrow explorer screenshots matched expected call categories. Four clipped purchases need manual review.

## 25 December 2026

- 12:47 UTC · Verified the four existing orders against live Testnet. Added stricter receipt checks and reconstructed all 21 signed transactions and eight snapshots with a separate [SDK checker](docs/ASSURANCE.md). The deployed contract is unchanged.
- 12:52 UTC · Local contrast correction increased agreement across all three keyword flags from 327 to 343 of 361 real retail receipts. The six-class field scorer now reports class coverage, Paid errors and sample uncertainty. [Evaluation details](docs/FIELD-VALIDATION.md).
- Improved [phone reflow and touch controls](docs/PHONE.md), cancellation of reference lookups and [volunteer practice](submission/USABILITY.md). Four cropped purchase screenshots remained unclear. Each was resolved separately using its public Testnet link.
- 13:04 UTC · After a WebKit network failure we added one bounded retry to four public read methods. The full 52-case preview suite passed across Chromium and WebKit. All 229 unit tests and 13 contract tests passed. Rechecked XLM, USDC and Varial order history on Testnet.
- 15:53 UTC · Confirmed four orders after hardening receipt hash and ledger consistency checks. All 258 unit, 60 preview browser and 13 contract tests passed. Added scanner practice, duplicate feedback protections and phone editing checks.
- 16:06 UTC · [Public records](docs/PUBLIC-RECORDS.md) matched in Chromium and WebKit. Of 120 contribution histories selected, 116 were accessible and 115 matched. Of 60 reimbursement headers selected, 58 were accessible and all 58 matched. No customer wallet accuracy claim follows from these results.
- 16:11 UTC · The separate single-charge check matched 67/67 accessible pages from 70 selected. It reuses positive records. Across all comparisons we evaluated 208 distinct screenshots from 215 selected records, excluding development images.
