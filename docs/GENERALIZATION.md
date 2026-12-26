# Reading who sent and received a refund

The scanner compares words in an English receipt with a selected order. The text model can help identify the stage of the process. Only checked Stellar records determine the amounts in the order timeline.

## Changes

- The [local classifier](../src/scan/status-model.ts) adds features for sender and recipient terms, destination phrases, incoming funds and conditional wording. It still withholds Paid as a model suggestion.
- The [training set](../src/scan/status-examples.json) now contains 618 synthetic examples, 103 in each class. The 108 additions include filing, authorization, refusal, withdrawal, credit and uncertainty. They add no new exact matches to any of the seven reviewed suites after normalization.
- The [parser](../src/scan/claims.ts) separates a merchant receiving an application from a buyer receiving funds. It also checks who sent a transfer that bounced back, distinguishes permission from settlement and defers conflicting payment language to review. Amounts and transaction identifiers come from the source line.
- [Tests](../tests/generalization.test.ts) cover recipient direction, negatives, contradictions, numeric precision and overlap with reviewed examples.

## Reviewed synthetic text

The baseline is [468b2c9](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/tree/468b2c9). We inspected errors, revised the reader and tested again. Each cell shows exact labels before and after the update, including necessary reviews. The assisted column uses optional suggestions only on eligible uncertain lines.

| Suite | Parser | Raw model | Assisted |
| --- | ---: | ---: | ---: |
| [96 lines](../fixtures/status/novel96.json) | 76 → 92 | 80 → 89 | 80 → 95 |
| [72 lines](../fixtures/status/transfer72.json) | 71 → 72 | 63 → 66 | 72 → 72 |
| [120 lines](../fixtures/status/locked120.json) | 116 → 116 | 107 → 112 | 120 → 120 |

On the 96-line set, 80 definitive labels and 15 required reviews matched. One retail policy had an explicit policy label where the six-class benchmark expected Unclear. It counts as a miss. The model alone matched 89/96. Raw false Paid counts on the 120-line set fell from two to zero. The other four reviewed suites had assisted results of 58/60, 71/72, 48/48 and 71/72 in validation, previous, development and challenge order. There were zero false Paid labels across these seven reviewed text suites after the update.

Run `npm run test:status -- --fresh`, `npm run test:status -- --transfer` and `npm run test:status`. The CLI suite name and the lack of exact training overlap do not imply statistical independence. All three sets above are now development data. The original first readings are preserved in the [status evaluation](STATUS-EVALUATION.md).

These numbers describe synthetic text. They cannot establish accuracy on full customer screenshots, authenticate refunds, or replace independent outcome labels. See the [public image evaluation](PLATFORMS.md) for a separate task.

## First run on a new challenge · 26 December 2026

The updated model and parser were frozen before a separate AI agent wrote [120 short synthetic lines](../fixtures/status/frozen-dec26.json) without reading the implementation or its examples. Each of six classes has 20 entries, split equally between XLM and USDC. These are authored English sentences. Their labels describe wording, with Unclear as an explicit sixth outcome. A human did not independently adjudicate receipt or bank outcomes.

For a paired comparison we ran the same new text scorer and inputs against the parser, examples and classifier from [468b2c9](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/tree/468b2c9/src/scan) and the updated reader. Exact includes appropriate Unclear answers. The opt-in path uses the model only for eligible uncertain lines.

| Input and scoring path | Previous text | Updated text | Updated Chromium OCR | Updated WebKit OCR |
| --- | ---: | ---: | ---: | ---: |
| All 120 · rules | 98 | 104 | 104 | 104 |
| All 120 · model alone | 106 | 112 | 112 | 112 |
| All 120 · opt-in assistance | 106 | 114 | 114 | 114 |
| 115 with no normalized training match · model alone | 101 | 107 | 107 | 107 |
| 115 with no normalized training match · opt-in assistance | 101 | 109 | 109 | 109 |

The 114 matches (95.00%) include 95 definitive labels and 19 correct calls for review. Five extra reviews and one wrong label counted as misses. Five of the 120 authored lines normalized to training wording. Excluding those five gives **109/115 (94.78%)** assisted, including 18 required reviews. The updated assisted path produced zero false Paid decisions here. The two browsers saw the same rendered lines, so these are repeated measurements of one challenge. No claim about 95% real customer performance follows.

Run `npm run test:status -- --december`. With a production preview open, run `npm run test:status:ocr -- --december`. The [image benchmark](../scripts/wording-bench.ts) mixes JPEG and PNG with two printed styles. Future tuning on these cases must be reported as regression work.

## Activity reader follow-up · 26 December 2026

Two new sets add 240 examples to the test fixtures. They use short, AI-authored messages with one amount, evenly split across six labels and two currencies. Each set was written by a separate agent without access to the code or earlier messages. Amounts, references and identity details are excluded from model training features.

We compared the same inputs with [d8bd470](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/tree/d8bd470/src/scan) using the same scorer. A required Unclear response counts as a correct classification. An unnecessary review is a miss. The assisted reader can suggest a non-payment status on an uncertain line. A Paid label must come from the parser.

| Text set | Earlier raw model | Revised raw model | Earlier assisted | Revised assisted | Revised assisted, no normalized match |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Varied messages](../fixtures/status/varied120.json), reviewed | 101/120 | 111/120 | 101/120 | 118/120 | 114/116 |
| [Payment notifications](../fixtures/status/notices120.json), first evaluation | 106/120 | 108/120 | 105/120 | 108/120 | 98/110 |

The varied messages initially scored 101/120 with one false Paid. A merchant sign-off was mistaken for a receipt of funds. We inspected mistakes, added explicit [payment direction checks](../src/scan/movement-wording.ts) and added ten new training examples per category, screening them for normalized text collisions with the available fixtures. The revised assisted result had zero false Paid labels, one unnecessary review and one incorrect category. This set became development data.

The final notification set was generated after those revisions. First-pass assisted accuracy was **90.00%** (91 definitive matches and 17 appropriate reviews). It produced six extra reviews and six wrong labels. None of the wrong labels was Paid. Ten lines normalized to training examples. Excluding them, the earlier assisted reader matched 95/110 and the revised reader matched **98/110 (89.09%)**. Both Chromium and WebKit matched the same assisted counts when scanning rendered JPG and PNG inputs. A later change for word order around an amount in a request did not change the text totals. These findings limit confidence in broad claims about unfamiliar refund wording.

Use `npm run test:status -- --varied` and `npm run test:status -- --notices` for the text results. Substitute `test:status:ocr` with the production preview running to exercise OCR. The [cropped transaction-list test](ACTIVITY-EVALUATION.md) measures a different task using public screenshots.
