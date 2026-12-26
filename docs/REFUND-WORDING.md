# Refund wording across payment methods

## What the release measures

Three separate AI agents each wrote a synthetic set without reading the implementation, training text or other sets. The status classes are Paid, Approved, Initiated, Failed, Reversed and Unclear. Each set is balanced over those six classes. All scores include appropriate Unclear answers. Extra reviews count as misses. Only the last set was held out from error analysis for this release. Examples are short, clear English notices with one amount, far simpler than real customer statements.

The [prior reader](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/tree/0957b79/src/scan) and updated reader used the same input lines. Both use the same bundled training sentences. The local classifier now learns weights for cues about filing, authorization, payment direction, cancellation, rejection and conditional language. The line reader separates sender dispatch from recipient credit and distinguishes document delivery from money movement.

- **Raw ML** uses the classifier alone. Its Paid prediction is suppressed by the wording review tool.
- **Assisted** retains the existing strict score. This uses rules first and the optional local non-payment suggestion only for eligible unclear lines. Labels specific to a payment method or a policy count as misses against the six classes.
- **Including external wording** uses the new contextual reading of a bank or card line when the original category is Other rail. “Credit reported” maps to the Paid wording class in this metric only. This separate, rule-based result has no effect on the ledger. The earlier reader did not expose this field.

## Evaluation history

| Inputs | Raw ML before → release | Assisted before → release | Including external wording |
| --- | ---: | ---: | ---: |
| [120 reviewed notices](../fixtures/status/notices120.json) | 108 → 116 | 108 → 119 | 119 |
| [120 reviewed statements](../fixtures/status/statements120.json) | 113 → 119 | 94 → 103 | 118 |
| [180 reviewed bank and wallet messages](../fixtures/status/channels180.json) | 164 → 176 | 99 → 113 | 171 |
| [144 held-out messages](../fixtures/status/mixed144.json) | 134 → 138 | 83 → 87 | 122 |

On the first reading of the 120 statements, the candidate achieved 112 raw and 94 assisted with one false Paid in each. Some scenarios mixed bank references with token denominations. One seller dispatch sounded like payment to the buyer. After review we kept the payment methods separate and added a check for dispatch without receipt. On the first reading of the 180 messages the candidate reached 161 raw, 99 assisted and 140 including external wording. Raw accuracy at that point fell below the earlier release. We reviewed both sets to improve handling of explicit deposits, onset of processing, reversal, permission and unclear requests. These two rows are regression results. No claim of independent testing applies to them.

## Final held-out set

Each payment method contributed eight examples of each class. The raw classifier made one false Paid prediction among 120 non-Paid lines, down from three in the earlier release. It found 21 of 24 Paid lines. The combined display with optional assistance found 16 of 24 Paid lines with zero false Paid calls. It matched 98 definitive labels and 24 required reviews. There were 21 unnecessary reviews and one other miss. These figures describe extracted text and its interpretation. A payment result always requires the order evidence.

| Payment wording | Raw model | Assisted including external wording |
| --- | ---: | ---: |
| Bank or card, USD | 47/48 | 35/48 |
| XLM wallet | 45/48 | 43/48 |
| USDC wallet | 46/48 | 44/48 |
| Total | 138/144 (95.83%) | 122/144 (84.72%) |
| Excluding one normalized training match | 137/143 (95.80%) | 121/143 (84.62%) |

Illustrative 95% Wilson intervals are 91.21–98.08% for the raw model and 77.95–89.69% for the combined reading. These intervals assume independent observations. Similar templates and synthetic authorship limit that assumption. A 95% performance floor on real refund receipts remains unproven.

The production browser check rendered these 144 messages as mixed PNG and JPEG images. Chromium and WebKit each returned the same aggregate counts with zero wrapped lines. The harness compares each selected line's parser status with the bundled UI, checks the external note when present and scores the OCR text locally. It does not simulate 144 people clicking the optional button. A post-evaluation change to detect a document title separated from “sent” by an amount preserved the totals.

Run `npm run test:status -- --mixed`. For the image check, run `npm run build` and `npm run preview`, then `npm run test:status:ocr -- --mixed` in another terminal. Substitute `--notices`, `--statements` or `--channels` to reproduce a reviewed row. For a different port set LENS_URL to the complete preview base with its trailing slash. Future tuning on the final set retires its holdout status. Use the [private field protocol](FIELD-VALIDATION.md) for independently labeled customer receipts. The [public activity study](ACTIVITY-EVALUATION.md) measures a different task.
