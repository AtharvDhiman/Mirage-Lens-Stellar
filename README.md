# Mirage Lens · Stellar Edition

**“The store says it refunded 40 XLM. How much reached my wallet?”**

[Explore the homepage](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/mirage) · [Open the no-wallet replay](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/partial) · [Completed order](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/complete) · [Verify on Testnet](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/verify)

The first order shows **25 XLM returned and 15 outstanding**. Open the included installment, then the unrelated 15 XLM transfer. **Check on Testnet** reads the current order and checks each movement. A merchant's approval moves no money. A screenshot can flag a discrepancy without changing a payment.

[Scan a sample receipt](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/scan) with **Try sample receipt** to compare a 40 XLM claim with the 25 XLM returned. In the [merchant queue](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/merchant), choose **1 unpaid · View** to isolate the open order and export a masked CSV.

**[Should support retry a failed payout?](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/retry)** Record 3 says failed. The referenced transaction includes a matching 1 XLM transfer to routing ID 42. Record 5 uses the same case code but now names ID 43. Inspect both before asking the operator for the original assignment. Choose **Check on Testnet** for a live comparison across Horizon and RPC or run `npm run --silent retry -- --sample` offline. [Why this matters to payout teams](docs/OPERATOR-EVIDENCE.md) · [CSV, CLI and evidence](docs/RETRY.md).

**Was the refund corrected or paid twice?** In [Scan](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/scan), expand **Compare two refund versions** and choose **Try a correction**. The report changes from 20 to 25 XLM against one checked payout. **Try a repeat** shows why a second notification adds no credit. [Examples and limits](docs/REVISIONS.md).

**[All 3 XLM arrived. Which customer is missing a payment?](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/balance)** In this Testnet exercise, three instructions and three transfers point to the same pooled wallet. Compare routing IDs 42 and 43. The two-way check catches both sides of the mismatch even though the totals balance. Select **Require RPC agreement** before the live check to compare Horizon and Stellar RPC. [Method, evidence and limitations](docs/COVERAGE.md) · [Judge guide](submission/JUDGE-GUIDE.md).

**Have a Stellar Disbursement Platform export?** [Try the merchant pilot](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot) before changing your payout process. Load a sanitized Payments CSV and supply the expected sender. See how two claims can compete for one transfer, even when the export says SUCCESS. The checker compares candidates and waits for evidence from the operator. It never initiates a payment.

[Try three 1 XLM transfers to one pooled wallet](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/pooled) · [How to import and review](docs/SDP.md) · [Testnet compatibility](docs/COMPATIBILITY.md) · [Receipt wording safeguards](docs/FIELD32.md)

![Three supported routes and one unassigned claim in the sponsored sample](submission/screenshots/pooled.png)

**Support teams can start with their own payment process.** [Check six payouts in one transaction](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/settlement) or [import two sanitized CSV files](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/settlement/import). A wallet support lead can use this read-only Testnet check without changing checkout, connecting a wallet or routing funds through Mirage. Two tickets share one operation, a third falls 2 XLM short and a fourth points to a different recipient. The example combines real [classic Stellar payments](https://stellar.expert/explorer/testnet/tx/ebaf2fad6159d28b603e7327ab12ed4e56a5ee7a87012d44f6253595b7b7eb77) with fictional tickets.

| If you have | Start here | What it can establish |
| --- | --- | --- |
| A refund approval and a buyer’s receipt | [Order timeline](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/partial) | The amount credited through the order contract and the outstanding approval. |
| A ticket export and a payout manifest | [Batch review](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/settlement) · [CLI](docs/SETTLEMENT-CLI.md) | Which payment references support each expected amount and where one operation was claimed twice. |
| Only a transaction hash | [Find operation IDs](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/settlement/import) | Which classic payments are candidates. Request the allocation record before assigning them to cases. |

**Why operation IDs matter.** Even after comparing sender, recipient, asset and amount, two payments in our six-operation batch look identical. [Compare the grouping keys](docs/MERCHANT-RESEARCH.md) or run `npm run test:settlement` after installation. Across 20 deliberately constructed ticket decisions, isolated operation checks matched 18 labels. Batch review matched 20 because it withheld both conflicting allocations. This measures behavior on controlled cases. No adoption, customer accuracy or time savings are inferred.

**Trace a receipt total.** In the [completed XLM order](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/complete), expand **Which payouts add up to my receipt?** below the timeline. Enter 40 and compare all payouts, then stop at payout 1. In the [USDC order](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/usdc), enter 1 to see why an amount alone cannot identify a transfer. [Method and limits](docs/VERIFICATION.md#trace-a-combined-refund) · [Volunteer task](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/study/trace).

**Try a duplicate refund case.** Open [the scanner](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/scan) and select **Try 3 receipts**. Review the approval, a payment claim and a second copy. Receipt trail pairs each image with at most one checked payout and flags incomplete references. Download a masked comparison for support.

**How well does the receipt reader generalize?** On [120 new synthetic English messages](docs/READER-NEXT.md#second-blind-test-and-final-evaluation), assisted status agreement rose from 66/120 to 83/120 (69.17%). The reader found 10 of the 20 credit descriptions and made zero false credit calls among 100 other examples. The two [earlier sets](docs/BLIND33.md) now score 90/96 and 71/72 after review. See the [published measurements](evidence/reader/dec27.json) and separate [screenshot checks](docs/TEST-RESULTS.md). Real customer accuracy remains unknown. Only payment evidence can confirm a Stellar refund.

**Inspect a payment list.** The scanner can identify directions, fees and refund rows even if the heading is missing. Select **Inspect activity lines** to check a line against the image. In the [Europe screenshot evaluation](docs/ACTIVITY-EVALUATION.md), the reader improved from 32 to 33 matches on 33 available cropped lists after a contrast retry. Seven additional pages were unavailable. [Real retail scans](docs/RETAIL-CHECK.md) · [File checks](docs/IMAGE-HANDLING.md) · [Concurrent history replay](docs/REPLAY-LOAD.md).

**Try a provider report.** Open [the scanner](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/scan), expand **Compare an anchor refund report** and choose **Try a mixed refund**. Compare Stellar and external references, fees and missing payouts without uploading the report. [Supported SEP-24 subset and related products](docs/MARKET.md).

[Check this phone](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/device) · [Volunteer exercise](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/study/anchor) · [1,024 local orders](docs/SCALE.md) · [Wallet safeguards](docs/INTERNAL-REVIEW.md) · [Independent review scope](docs/EXTERNAL-REVIEW.md)

[Contract](https://stellar.expert/explorer/testnet/contract/CAS35GAJGNVMCLHMC6VJJRQ6L2YSKT54WQGCJDLRCITVYBLVSQ3RX63B) · [25 XLM payout](https://stellar.expert/explorer/testnet/tx/3d672fd7584b101edf0bd86bd5c312aa594acc8e49ce960f1307fc4cf94cb409) · [Final 15 on the second order](https://stellar.expert/explorer/testnet/tx/e13f486cc9fce399d1e4e75f316f819ce610a36f6a2c2323abde127d7a68dd1e) · [All hashes and ledgers](evidence/testnet/README.md)

| Additional Testnet order | Purchase | Approved | Paid back | Outstanding |
| --- | ---: | ---: | ---: | ---: |
| [Circle USDC replay](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/usdc) · [Verify](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/verify/6f7afd08061bd98c920a147755354ffd22f4244a4440815edf5b0c2ce4ecb18d) | 3 USDC | 2 USDC | 1 + 1 USDC | 0 USDC |
| [Varial extension run](evidence/varial/README.md) · [Verify](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/verify/4819d36447ca632de6fbaa312c14a7e2ebbe8b1893f68f1bdc4a96447bc4d18c) | 100 XLM | 100 XLM | 25 + 75 XLM | 0 XLM |

The USDC order settled its approved amount. The net purchase cost was 1 USDC. The Varial order refunded the entire purchase price. Network fees are separate.

The [public refund test](docs/PUBLIC-RECORDS.md) matched 115 of 116 captured contribution histories across both Chromium and WebKit. Four other selected pages were unavailable. A separate reimbursement check matched 58 of 58 captured status labels. These measurements cover one platform. To confirm a customer payment, verify the order on Testnet.

On a cropped screenshot, open **Check a transaction link** and paste a public Stellar Expert Testnet link or a full transaction hash from the wallet. The app compares it to the displayed evidence locally. An explicit lookup checks the transaction on Testnet. A matching amount alone never adds a payout.

## How to run

Use Node 22.19 or newer with npm. No environment file, wallet, Rust installation or AI download is required for the examples.

```sh
npm ci
npm run demo
```

Visit [the local app](http://127.0.0.1:4173/Mirage-Lens-Stellar/). If port 4173 is in use, run `npm run build` and `npx vite preview --port 4174`. Keep the project subpath. Use `npm run doctor` to check tools and the network. After install and build, the replay and local OCR work without RPC. For an outage, keep the dated replay separate from current state.

| Task | Command |
| --- | --- |
| Check the two XLM examples and Circle USDC without signing | `npm run verify:testnet` |
| Replay the captured XDR locally | `npm run verify:testnet -- --replay` |
| Check Varial signatures and balances | `npm run verify:varial` offline or `npm run verify:varial -- --live` |
| Strict typecheck, lint, formatting, unit tests and static build | `npm run check` |
| Browser tests after build | `npx playwright install chromium webkit` then `npm run test:e2e` |
| Nine real OCR comparisons while the preview runs | `npm run test:ocr` |
| Score 120 synthetic regression cases as text or as images | `npm run test:status` or `npm run test:status:ocr` with a preview |
| [Merchant wording from permitted local excerpts](docs/PLATFORMS.md) | `npm run test:platforms` or `npm run test:platforms -- --webkit` |
| [Independent replay of public transaction evidence](docs/ASSURANCE.md) | `npx vitest run tests/independent-evidence.test.ts tests/receipt-envelope.test.ts` |
| [Phone layout and touch checks](docs/PHONE.md) | `npx playwright test tests/phone.spec.ts` |
| [Public refund entries and reimbursement status](docs/PUBLIC-RECORDS.md) | `npm run test:records` after preparing a separate redacted set |
| [Real scan and field evaluation](docs/FIELD-VALIDATION.md) | `npm run test:receipts` after data preparation or `npm run test:field -- --self-test` after build |
| [Volunteer tasks](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/study) and [offline summary](submission/USABILITY.md) | `npm run study:summary` with permissioned responses only |
| Optional paired AI benchmark with a 358 MB download | `npm run test:ai -- --allow-download` |
| Rebuild and exercise the contract | `npm run test:contracts` |
| Combined check including live reads | `npm run check:release` |

Contract developers need Rustup with a native linker, the pinned Rust 1.100.1 toolchain, wasm32v1-none and Stellar CLI 30.1.0. Use Linux, WSL or native Windows with build tools. [Contract and storage](docs/CONTRACT.md) · [Deployment and recovery](docs/RELEASE.md) · [Wallet guide](docs/WALLET.md).

## What the evidence means

This edition tracks purchases, one capped approval and multiple authorized payouts through a noncustodial Soroban contract. The browser checks the configured executable, ledger entries, transaction invocation, successful result, contract event and matching Stellar Asset Contract movement. Confirm the order and buyer against a separate purchase record. A link alone cannot establish ownership. Unrelated transfers are outside this protocol. Missing history or conflicting evidence requires review. No escrow or guaranteed payout.

The verifier checks XLM account balances and Circle Testnet USDC trustline changes with seven-place arithmetic. It checks the issuer and both parties against the payment evidence. Testnet resets can erase history. Screenshots stay local. A small classifier flags refund, change and paid wording on retail scans. A separate reader distinguishes explorer purchase, approval and installment calls. A successful transaction alone cannot establish repayment. [Real scans, Testnet screenshots and limitations](docs/FIELD-VALIDATION.md) · [Review findings](docs/REVIEW.md). Optional wording review uses a small local classifier. VisionPsy2 downloads model assets only on request. Both can misread documents. [Status evaluation](docs/STATUS-EVALUATION.md) · [Balance and event checks](docs/VERIFICATION.md). The scanner, contract, proof verifier, wallet flows and UI are new. The earlier Mirage Lens row-review workflow inspired this work.

[Judge guide](submission/JUDGE-GUIDE.md) · [Screenshots](submission/screenshots) · [Architecture and privacy](docs/ARCHITECTURE.md) · [OCR](docs/OCR.md) · [Test results](docs/TEST-RESULTS.md) · [Source boundary](PROVENANCE.md) · [License](LICENSE)
