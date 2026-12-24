# Local receipt checks

In the partial case select **Save image** on the fictional receipt, then **Scan receipt** and **Choose images**. A receipt that says 40 XLM does not change the checked 25 XLM. Inspect the original line, the returned total and the order and recipient fields. Use **Correct this line** and **Undo edits** for transcription errors.

The comparison covers one printed line at a time. It is never added to the verifier's sum. A smaller line might be a single installment. A number that happens to match the sum is insufficient to establish who received it. OCR can misread long references. Compare every character against an independent purchase record. A clipped order reference or different destination needs review.

## Reading and privacy

- A picker, drop target and clipboard paste accept English PNG and JPEG screenshots. Up to 12 images, 4 MiB per image, 32 MiB combined and 8 million decoded pixels per image are allowed. The maximum side length is 16,384 pixels. The app inspects image signatures and header dimensions before browser decoding and checks the decoded size again.
- A fresh [Tesseract.js](https://github.com/naptha/tesseract.js) 7 worker processes each page. Only local static assets are needed. The browser selects relaxed SIMD, SIMD or scalar Wasm. The English data uses `4.0.0_best_int`. The worker cache is disabled. The app terminates the worker on completion, cancellation, timeout (90 seconds per page) or route exit. If loading fails, use the original image for manual entry or retry when connected.
- The viewer keeps up to 80 lines of 500 characters per page, the original crop coordinates and line confidence. Below 85% the UI explicitly requests review. Confidence describes OCR and cannot establish authenticity. Inspect full source at original resolution, change the selected line or rotate by 90° and rescan. Rotation and retry clear edits for that image. An unreadable source can be reviewed manually. Obtain a clearer original if digits are hidden.
- The parser requires explicit XLM or USDC for amount comparison. It distinguishes paid, pending, approved, failed, reversed, balance, fee, purchase and unsupported payment rails. It records possible dates, order IDs, refund references, addresses and transaction hashes as untrusted text. A unique reference elsewhere on the page can be shown for comparison. If multiple values appear, match the selected line manually. A possible duplicate means the pages share normalized OCR text. Different layouts can evade that hint. Neither duplicates nor new documents change a chain payment.
- Images stay in volatile component state. The scanner never uses the filename to classify an image, never writes a case to storage and never resolves OCR text as a link. Editing a field cannot trigger requests or change a payment. **Clear images**, closing the scanner and leaving the route discard local sources. Save or share only public proof you intended to disclose.

## Optional status review

Unclear refund lines and low-confidence candidates with a crop can expose **Ask QVAC VisionPsy2 about this status**. The user explicitly consents per request. A fresh dedicated worker fetches the [official 490M GGUF pair](https://huggingface.co/qvac/VisionPsy2-490M-GGUF/tree/6cf5815fe06c87445e4870523d0d27b4225416c9) from Hugging Face and its CDN. Asset requests disclose ordinary network metadata to the host. They carry no image or recognized text. Downloads can repeat. The two files total 357,885,536 bytes. Each must match the byte length and SHA-256 pinned in [vision.worker.ts](../src/scan/vision.worker.ts).

The [local runtime](https://github.com/ngxson/wllama/tree/334dd6b449006215d73f6597d35143a486aac088) uses wllama 4.1.0, one CPU thread, WebAssembly SIMD and no GPU. Its default or compatibility Wasm adds around 10 or 17 MB. Allow roughly 2 GB of free memory and several minutes. The worker receives a crop and a fixed status question. Only a single allowed status can return. Disagreements stay visible alongside OCR. The user can stop the worker. It also stops on line change, route exit or after six minutes. A runtime, download or integrity failure leaves manual review available.

The weights are never bundled. For licensing see [reader notices](../src/scan/NOTICES.txt). Build preparation copies the notices, Apache text and worker dependencies' license files under `ocr/`.

Generation uses a fixed seed, greedy decoding and a [six-word grammar](../src/scan/vision-status.ts). The separate validator requires a single complete assistant reply with a permitted status. Truncation, tool calls, extra commentary or a label outside the grammar trigger manual review. A valid label can still be factually wrong. Approval, payment and account checks remain the sole responsibility of the transaction verifier.

## Reproduce

Start a production preview under `/Mirage-Lens-Stellar/` after installing the locked dependencies and Playwright browsers.

```sh
npx vitest run tests/ocr.test.ts
node scripts/ocr-bench.mjs http://127.0.0.1:4173/Mirage-Lens-Stellar/
```

The browser check accepts a deployment base URL ending in a slash. It opens `#/scan` and expects the partial XLM example. [Independent expected labels](../fixtures/ocr/expected.json) cover eight distinct synthetic images plus a smaller copy of the first. [The fixture generator](../scripts/ocr-fixtures.mjs) uses installed system fonts, so use the committed images for comparisons across machines. To create the separate public example after seeding, run `node scripts/ocr-sample.mjs ORDER_HEX BUYER_G_ADDRESS YYYY-MM-DD` with the partial order's public values.

## Measured on 24 December 2026

An isolated Vite production build mounted the same scanner with the partial example amounts and synthetic identifiers. The Windows machine also ran other build jobs. Times include nine sequential page reads after page load. These tests used Playwright browser profiles without recording.

| Browser and viewport | Status, amount and comparison checks | Batch time |
| --- | ---: | ---: |
| Chromium 161.0.8219.4, 1440 × 870 | 9/9 | 15.885 s |
| WebKit 27.2, 390 × 870 emulation | 9/9 | 52.627 s |

In each run six images matched the expected comparison without a reference or currency hold, including the resized copy. Three required a hold or exclusion for a differing destination, incomplete order ID or unsupported currency. Zero unexpected holds, wrong comparisons or failures occurred on the final run. **No image can produce a definitive refund decision.** These checks score the visible comparison, not exact character accuracy. The long wrong-address example did contain OCR mistakes. On the first Chromium run a heading was also mistaken for a second address. The parser now requires a plausible address candidate and the unchanged expectation passed on both engines.

All 25 parser, arithmetic and file boundary unit tests passed. The browser checks also exercised duplicate detection, edits, undo, clear, rejection of disguised SVG, cancellation, horizontal overflow and same-origin requests. A synthetic canary was absent from request URLs, headers and console output, and the scanner emitted no request bodies. These observations concern the local test profiles. No claim of physical-device testing is made.

A separate Chromium worker smoke test fetched and verified both real model files and returned **Initiated** for synthetic fixture B. It exercised model initialization and inference on a full synthetic receipt in the test harness. An initial integrated test on an uncertain row produced an invalid model response. It was rejected and led to the constrained generation and stricter validation above. No compatibility-runtime inference or forced scalar OCR result is claimed.

## Paired status check

To repeat the optional experiment after `npm ci` and installing Chromium, run the following from the repository root. It uses a fresh browser on loopback port 5189. The download flag explicitly authorizes a 358 MB Hugging Face download for this run. This experiment is separate from normal builds, the review demo and CI.

```sh
npm run assets
node scripts/ai-bench.mjs --allow-download
```

The [paired benchmark](../scripts/ai-bench.mjs) renders four synthetic 15 XLM lines. Each one uses a phrase the deterministic parser leaves unclear. The script captures the original OCR status and comparison, checks the disabled review button, selects consent and requests local inference on the same line. It verifies the original OCR and the money comparison are unchanged. A test-only Vite plugin points the model asset directory to an in-memory cache on the temporary loopback server. The real worker verifies both files on every use. No model output is mocked.

The local run used the same official files downloaded once to the ignored `.local/` directory with filenames prefixed by `ai-`, via `--local-weights`. These files are excluded from the release. Reported inference times include local file transfer, SHA-256 checks, CPU model initialization and generation. They exclude the initial network download.

In an exploratory Chromium trial, VisionPsy2 misread both **denied** and **in progress** as **Paid**. The trial completed all four inferences, but a final cache assertion failed because page-level request routing missed worker downloads. That trial led to the isolated model cache and the [payment guard](../src/scan/vision-status.ts). Every model suggestion of **Paid** is now withheld for manual inspection, including true positives. The model has no access to the payment or ledger code.

### Results with the guard enabled

On 24 December 2026 a fresh Chromium 161.0.8219.4 profile ran the integrated scanner on Windows. All four requests exercised the consent control. The benchmark identifies a withheld Paid output by the distinct manual-review warning that only that guard can emit.

| Synthetic wording | Expected status | OCR | Model label | Shown to reviewer | OCR | AI |
| --- | --- | --- | --- | --- | ---: | ---: |
| Refund request | Unclear | Unclear | Unclear | Unclear | 1.311 s | 12.806 s |
| Refund denied | Failed | Unclear | Paid | Manual review | 0.834 s | 10.881 s |
| Refund in progress | Initiated | Unclear | Paid | Manual review | 0.823 s | 9.356 s |
| Refund settled | Paid | Unclear | Paid | Manual review | 0.862 s | 9.678 s |

The OCR parser correctly held the one genuinely uncertain line and requested three extra reviews. The raw model gave one correct definitive label, two wrong definitive labels and one appropriate uncertainty. After the guard, both workflows left all four lines for review. Neither showed a wrong definitive status. No inference failed in the final run. The comparison and original OCR text remained unchanged on every line. **No improvement in resolved cases was measured.** These four targeted examples do not estimate general model accuracy.

The 25 original unit checks plus three new response-validation tests passed. Those tests cover exact permitted statuses, malformed or truncated responses and the guarded positive status.

The integrated app was subsequently exercised end to end. See [the release measurements](TEST-RESULTS.md) for Pages timings and the consent-flow result.
