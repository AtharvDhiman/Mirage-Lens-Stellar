# Retail keyword cross-validation · 26 December 2026

## Task

The [reader](../src/scan/context-features.ts) uses a short policy phrase near a damaged refund word, or a same-line decimal amount near a damaged change label, to recover a single misread character. It excludes common lookalikes such as charge and chance. Recovered spellings feed only keyword features. The original OCR still supplies the claim parser. Neither a recovered keyword nor PAID wording verifies a customer credit.

## Results on real retail OCR

We compared [the previous features](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/d8bd470/src/scan/context-features.ts) with this revision. Both models used identical training procedures on the [SROIE extension](https://huggingface.co/datasets/jsdnrs/ICDAR2019-SROIE/tree/bffe40c26759f3376ec2b3ae9031dbba54cd587c) and the same saved first-pass OCR. We used the 626 **training** receipts, which include 618 distinct OCR strings. These results are internal development measurements. We inspected aggregate training errors during feature design.

| Held-out training fold | Rows | All three labels correct before | All three correct after |
| --- | ---: | ---: | ---: |
| 0 | 134 | 126 | 127 |
| 1 | 110 | 104 | 103 |
| 2 | 136 | 120 | 120 |
| 3 | 137 | 124 | 129 |
| 4 | 109 | 99 | 98 |
| Total | 626 | 573 (91.53%) | 577 (92.17%) |

| Keyword | Reference positives | Hits before | Hits after | False alarms before / after |
| --- | ---: | ---: | ---: | ---: |
| Refund | 145 | 131 | 135 | 0 / 0 |
| Change | 442 | 407 | 406 | 5 / 5 |
| Paid | 25 | 23 | 23 | 0 / 0 |

Refund keyword recall rose from 90.34% to 93.10%. Change lost one hit and two folds lost one exact match each. The small aggregate gain does not establish performance on other merchants or images. The [full browser benchmark](FIELD-VALIDATION.md) uses 361 different evaluation records and can include a second OCR pass. Keep those results separate.

## Reproduce

Prepare the data and training OCR using the [benchmark instructions](FIELD-VALIDATION.md#reproduce-the-public-scan-benchmark). Each validation job partitions the training rows by the first byte of the SHA-256 digest of the unmodified UTF-8 OCR string modulo five. Identical OCR strings stay together, although different strings from the same retailer may cross folds. Both manual and OCR features of reserved rows are excluded during fitting. Only the OCR of a reserved row is used to predict its three flags. The reference is the existing word-presence rule on the human transcription. Each row receives one prediction across the five jobs.

```sh
npx tsx scripts/train-context.ts --validate=0
npx tsx scripts/train-context.ts --validate=1
npx tsx scripts/train-context.ts --validate=2
npx tsx scripts/train-context.ts --validate=3
npx tsx scripts/train-context.ts --validate=4
npx tsx scripts/train-context.ts
```

For the comparison, repeat the validation jobs in a separate working copy using the previous feature file linked above with the current validation script. Validation prints only aggregates and cannot write weights. The last command checks the deployed coefficients by fitting all 626 training rows. The trainer never reads the official test split. [Dataset attribution and terms](../NOTICES.md).

## Separate retail test split

On 361 standardized test scans the revised reader matched all three keyword labels on 343 (95.01%), the same total as the [earlier reader](FIELD-VALIDATION.md#real-retail-scans). The scanner processed the image in the browser without access to its transcript. One unreadable example counted against every score. This is a repeat on the same benchmark. It does not establish receipt-level settlement accuracy.

| Keyword | True positives | True negatives | False positives | False negatives | Unreadable |
| --- | ---: | ---: | ---: | ---: | ---: |
| Refund | 69 | 286 | 0 | 5 | 1 |
| Paid | 17 | 338 | 1 | 4 | 1 |
| Change | 243 | 103 | 0 | 14 | 1 |

Change detection had one fewer false positive and one fewer true positive. The gain in training cross-validation did not raise the test split total. The open-source retail scans measure the presence of wording including refund policies, change and payment notices.
