# Receipt status evaluation · 24 December 2026

**Which printed status best describes this line?** The scanner keeps this question separate from how much arrived. Only contract records and checked transfers establish payments. No model signs, proposes a transfer or changes a report.

## Updated local classifier · 25 December 2026

**Check unclear wording** now uses a six-class linear softmax model trained deterministically in the disposable worker. It uses 510 synthetic examples, 85 per class. It learns weights from words, adjacent word pairs and three- to five-letter fragments. Questions and negations remain visible after normalization. Dates, amounts and account strings supply no financial evidence. The model reduces the Paid score and withholds the label even if it ranks first. It does not learn from uploads. See the [model](../src/scan/status-model.ts) and [regression checks](../tests/status-ml.test.ts).

On the reviewed 120-line text set the raw classifier improved from 94/120 to 107/120. False Paid predictions fell from six to two. The guarded parser with optional assistance matched 120/120, including 20 necessary abstentions. Raw results on the 113 lines whose normalized wording differs from the training examples were 100/113. Hyperparameters were assessed against known benchmarks.

### New synthetic challenge

A separate AI author wrote [72 additional examples](../fixtures/status/transfer72.json) after the model was frozen, without access to the application, existing examples or test scores. Each of the six labels has six XLM and six USDC examples. None of the 72 normalizes to an existing training line. The first pass used text directly, before the parser changes below.

| Method | First reading | After parser fixes | False Paid before → after |
| --- | ---: | ---: | ---: |
| Parser | 63/72 | 71/72 | 2 → 0 |
| Raw classifier | 63/72 | 63/72 | 0 → 0 |
| Parser with optional assistance | 66/72 | 72/72 | 2 → 0 |

The first reading missed credits that were later reclaimed or removed. We updated the parser for those reversals, explicit failed attempts, authorization for payouts and buyer-directed credits. The updated results are regression measurements. The original **66/72 (91.7%)** is the first-pass assisted result. Neither set estimates accuracy on customer screenshots.

Run `npm run test:status -- --transfer` for the newer text set. Use `npm run test:status:ocr -- --transfer` with a production preview for the rendered images. [Merchant screenshots](PLATFORMS.md) use a separate printed-stage task.

### New cases after debugging

A second AI author, also isolated from the code, the earlier examples and all scores, prepared a [new 96-line challenge](../fixtures/status/novel96.json) after the parser fixes. The set has 16 examples per class, eight per currency. No normalized training line overlaps. We kept the reader fixed for this test.

| First reading of new text | Exact | Extra review | Wrong definite class | False Paid |
| --- | ---: | ---: | ---: | ---: |
| Parser | 76/96 | 15 | 5 | 0 |
| Raw model | 80/96 | 11 | 5 | 0 |
| With optional assistance | 80/96 | 10 | 6 | 0 |

When rendered as PNG and JPEG lines, the 96 cases produced the same 80/96 assisted result on Chromium and WebKit. The reviewed 72 and 120 sets also retained their assisted scores of 72/72 and 120/120 in both browsers. These counts are per browser and do not double the number of examples.

The assisted result includes 65 correct definitive labels and 15 necessary reviews. The four extra exact results over the parser come with one additional wrong classification. It would be misleading to report 95% accuracy on unseen wording. Reproduce with `npm run test:status -- --fresh` or render the lines with `npm run test:status:ocr -- --fresh`. Only the [separate public record and merchant tests](PLATFORMS.md) use non-synthetic inputs.

## Previous status regression checks

The [retail scans and explorer screenshots](FIELD-VALIDATION.md) cover separate tasks. This page measures one printed English status line at a time on generated examples. No customer accuracy claim follows from these experiments.

We used an additional [72 examples](../fixtures/status/unseen.json) to check unfamiliar wording. Initial scores on this set were 58/72 for the parser and 60/72 after optional suggestions. We reviewed the failures and added language for refusals, reversals, recipient direction, balance changes and mixed statuses. The [local text model](../src/scan/status-model.ts) then used 438 training examples (73 per class). The older two 72-line sets each score 71/72 on text after these changes. The different-rail and refund-policy categories are scored as misses where the six-label task expects another category.

A separate author prepared [120 synthetic lines](../fixtures/status/locked120.json) without reading the implementation or prior sets, 20 per label. Seven lines normalize to existing training strings. We rendered 120 images with the same browser methodology described below. We used exactly the same images and references to diagnose failures and retest the repairs.

| Reading | Before reviewing the 120 | After fixes | False Paid before → after |
| --- | ---: | ---: | ---: |
| OCR and parser | 93/120 | 116/120 | 2 → 0 |
| Unguarded text model alone, never shown directly | 94/120 | 94/120 | 6 → 6 |
| Parser plus optional text suggestions on uncertain lines | 99/120 | 120/120 | 2 → 0 |

Chromium and WebKit matched these counts. Two phrases granting permission to release funds were initially read as payments. The parser now separates permission and consent from completed transfers, handles more descriptions of refunds reaching a balance, and checks for contradictory statuses. The post-fix result is a **regression check on reviewed examples**. It includes 100 definite results, 20 necessary reviews and zero false Paid outcomes under the assisted policy. The raw text model's payment predictions are always withheld. This benchmark simulates taking the optional suggestion for eligible unclear lines. It does not change the actual OCR line. The [field harness](../scripts/field.ts) also exercises the UI on eight synthetic fixtures.

Use `npm run test:status` or `npm run test:status:ocr` with a running preview. Add `-- --challenge` for the second 72-line set or `-- --previous` for the first. The earlier experiments below describe [the previous release](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/tree/e278d69765ab75991242b57c34826a2996bf688d). Their examples have since become development data.

## Earlier release

- The [parser](../src/scan/claims.ts) checks the direction of returns, negation, failures, competing labels and signs of a pending payment. It normalizes a few common OCR substitutions in non-payment words. It never repairs amounts, transaction hashes or account IDs this way.
- **Check unclear wording** runs a small [text classifier](../src/scan/status-model.ts) inside a disposable browser worker on request. It learns inverse document frequencies from [378 labelled synthetic phrases](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/e278d69765ab75991242b57c34826a2996bf688d/src/scan/status-examples.json), 63 per category. After stripping currency and amount tokens, it measures cosine similarity over word, word-pair and character features. The five closest examples vote with weights proportional to the fourth power of similarity. The model abstains on weak or competing evidence. It never presents a prediction of Paid, even on a clear payment. The UI preserves the original OCR reading for comparison.
- [VisionPsy2](OCR.md#paired-status-check) uses a separate image and text model after explicit consent. Its ten-line experiment measures a different task and sample. Combining the two studies into a single accuracy figure would be misleading.
- The [payout comparison](../src/scan/payout-match.ts) compares full transaction hashes or installment IDs against verified receipts for this order. Repeated amounts stay ambiguous. A full reference match also requires the correct amount, currency, recipient and order. Even a matching receipt is only a comparison with an existing payment.

### Original synthetic test

A separate author wrote [72 final lines](../fixtures/status/final.json) without access to the classifier, training examples or other authors' fixtures. There are twelve examples per class. The six expected statuses are Paid, Approved, Initiated, Failed, Reversed and Unclear. The expected labels and final configuration were fixed before scoring. The input lines represent short English notifications. These are synthetic cases, with no field data or independent human adjudication.

| Method on identical final text | Correct definite | Correct review | Extra review | Wrong definite | False Paid within wrong | Exact including Unclear |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Previous rules](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/197e0e5b81e2643735fbfcc558d63b06d7d559f6/src/scan/claims.ts) | 35 | 5 | 21 | 11 | 1 | 40/72 |
| Updated rules alone | 53 | 10 | 5 | 4 | 0 | 63/72 |
| Raw text classifier before presentation safeguards | 54 | 4 | 1 | 13 | 0 | 58/72 |
| Updated rules with optional text suggestions for uncertain lines | 54 | 10 | 3 | 5 | 0 | 64/72 |

The last row models a reviewer taking the optional suggestion whenever the rules say Unclear. In the actual product no suggestion is applied automatically. This policy resolved one additional line correctly and introduced one additional wrong definitive label. **Keep manual confirmation enabled.** An appropriate review counts as exact label agreement only for a genuinely unclear example. It never counts as a correct definitive status. Zero false Paid readings in this sample do not establish a general error rate of zero.

One final example had the same normalized wording as a training example after stripping amounts, currency and common words. Excluding it, the raw classifier agreed on 57/71 and the assisted policy on 63/71. Similar wording can still occur in other examples.

## Image check

The [browser benchmark](../scripts/wording-bench.ts) draws the same 72 lines as 1,200 × 142 pixel images with two type treatments, two backgrounds, PNG and JPEG encoding. Each batch uses 12 images, then clears the browser review. It checks the original OCR result, overflow, same-origin requests and absence of automatic AI workers. It scores the captured text locally using the exact application code. This does not invoke the large vision model.

| Windows preview | OCR batch time | Rules | Raw text model | Assisted policy | Failed reads |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chromium 161.0.8219.4, 1440 × 900 | 24.184 s | 63/72 | 58/72 | 64/72 | 0 |
| WebKit 27.2, 390 × 900 emulation | 31.869 s | 63/72 | 58/72 | 64/72 | 0 |

Both engines yielded a single line per image and the same aggregate status scorecard. These timings include image generation, file loading, OCR and UI checks. They exclude optional vision inference. A separate [browser test](../tests/receipt.spec.ts) clicks the real text-model button and verifies the original line and the checked totals remain unchanged.

## Iteration and reproduction

The [48-line development set](../fixtures/status/holdout.json) exposed return-direction and status conflicts. A [60-line validation set](../fixtures/status/blind.json) was initially withheld. An early text model incorrectly predicted Paid on seven of those lines, all withheld by the UI. The author then reviewed the errors, expanded the training phrases and updated text normalization and rules. These two files became development data. The 72-line set above was reserved for the final comparison.

To reproduce the historical numbers, check out the earlier release and run `npm ci` and `npm run test:status`. Use `-- --development` or `-- --validation` for the two earlier sets. To exercise the image path, install both browsers with `npx playwright install chromium webkit`, run `npm run demo` and use `npm run test:status:ocr` in another terminal. Set `LENS_URL` to a deployed base URL ending with a slash for the live site. Rendering can vary by installed fonts. For image-model details and download consent see [OCR and VisionPsy2](OCR.md).
