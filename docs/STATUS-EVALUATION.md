# Receipt status evaluation · 24 December 2026

**Which printed status best describes this line?** The scanner keeps this question separate from how much arrived. Only contract records and checked transfers establish payments. No model signs, proposes a transfer or changes a report.

## What changed

- The [parser](../src/scan/claims.ts) checks the direction of returns, negation, failures, competing labels and signs of a pending payment. It normalizes a few common OCR substitutions in non-payment words. It never repairs amounts, transaction hashes or account IDs this way.
- **Check unclear wording** runs a small [text classifier](../src/scan/status-model.ts) inside a disposable browser worker on request. It learns inverse document frequencies from [378 labelled synthetic phrases](../src/scan/status-examples.json), 63 per category. After stripping currency and amount tokens, it measures cosine similarity over word, word-pair and character features. The five closest examples vote with weights proportional to the fourth power of similarity. The model abstains on weak or competing evidence. It never presents a prediction of Paid, even on a clear payment. The UI preserves the original OCR reading for comparison.
- [VisionPsy2](OCR.md#paired-status-check) uses a separate image and text model after explicit consent. Its ten-line experiment measures a different task and sample. Combining the two studies into a single accuracy figure would be misleading.
- The [payout comparison](../src/scan/payout-match.ts) compares full transaction hashes or installment IDs against verified receipts for this order. Repeated amounts stay ambiguous. A full reference match also requires the correct amount, currency, recipient and order. Even a matching receipt is only a comparison with an existing payment.

## Independent synthetic test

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

After installing dependencies with `npm ci`, run `npm run test:status`. Use `-- --development` or `-- --validation` for the two earlier sets. To exercise the image path, install both browsers with `npx playwright install chromium webkit`, run `npm run demo` and use `npm run test:status:ocr` in another terminal. Set `LENS_URL` to a deployed base URL ending with a slash for the live site. Rendering can vary by installed fonts. For image-model details and download consent see [OCR and VisionPsy2](OCR.md).
