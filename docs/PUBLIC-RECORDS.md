# Refund entry and reimbursement tests

A contribution can say **Paid** at the top even when a later row shows a refund. A reimbursement has its own status. The scanner reads these two kinds of public records separately. Neither changes a Stellar balance.

## What the examples measure

- **Refund entry.** A photograph of a payment method, a paid subscription or a canceled subscription cannot establish a refund. For a contribution history we look for a refund heading with nearby payment activity. The UI says **No refund visible** when a recognizable list lacks a refund entry. This judgment applies only to the visible rows. An older entry can fall outside the crop. Ambiguous wording goes to review.
- **Reimbursement status.** A printed status such as **Approved** or **Pending** applies to the reimbursement shown. A small tinted rectangle suggests where to read text. The local English OCR engine reads the actual letters in a separate pass. The app accepts only a single exact label from its vocabulary above a confidence threshold. It retains the original crop and reads no amount or address from nearby lines into this label.

These are browser captures of real public records on one platform. They are not an independent six-state test of customer screenshots or proof that a particular customer received a bank or wallet credit. For the wider target see [field validation](FIELD-VALIDATION.md#private-evaluation-of-real-refund-statuses).

## Observed results

| Chromium sample | Selected | Unavailable | Correct / scanned | Agreement on scans | Correct / selected |
| --- | ---: | ---: | ---: | ---: | ---: |
| Contribution histories | 120 | 4 | 115 / 116 | 99.14% | 95.83% |
| Linked refund | 60 | 2 | 57 / 58 | 98.28% | 95.00% |
| No linked refund | 60 | 2 | 58 / 58 | 100% | 96.67% |

WebKit repeated the Chromium evaluation on the same PNGs and also matched 115/116. The repeated run checks browser behavior. It adds no new receipts. A refund was missed on one of the 58 positive captures. None of the 58 controls produced a refund alert. Precision was 57/57 and recall was 57/58. All 116 PNGs had distinct bytes. Even the stricter 115/120 score exceeds 95% on this sample. It is a point estimate. The set contains one provider, hand-selected classes and an English desktop layout. An accuracy guarantee for new providers or screenshots would require further evidence.

### Single-charge comparison

Chromium matched all 33 available single-charge refund images and all 34 available one-time controls. Three selected pages were unavailable. This produces 67/67 among captures and 67/70 (95.71%) over all selections. The missed case in the main test was outside this single-charge group. This comparison reuses the positive subset and includes 34 newly captured negative controls. It checks one potential source of bias in the primary control group.

### Reimbursement headers

| Printed status | Selected | Unavailable | Correct / scanned |
| --- | ---: | ---: | ---: |
| Paid | 15 | 0 | 15 / 15 |
| Approved | 15 | 1 | 14 / 14 |
| Pending | 15 | 1 | 14 / 14 |
| Rejected | 15 | 0 | 15 / 15 |
| All four | 60 | 2 | 58 / 58 |

Chromium and WebKit each matched 58/58 available images, or 58/60 (96.67%) counting unavailable pages as misses. Every capture had distinct bytes. These were small, consistently positioned status headers. The reference for each was the structured expense status. No bank verification was attempted. The contribution and reimbursement tests have different labels and denominators.

## Sampling on 25 December 2026

We used the public [Open Collective GraphQL API](https://developers.opencollective.com/access) and its public web views. No account access, test payments or private expense attachments were needed. The [ledger field definitions](https://documentation.opencollective.com/advanced/ledger/individual-transactions) distinguish refunds from other reversals. The [expense guide](https://documentation.opencollective.com/getting-started/tracking-an-expense) describes the reimbursement process. An example of the first layout is the [public NixCon contribution](https://opencollective.com/nixcon-2025/contributions/860152), excluded from scoring.

### Contribution history

We used the open source fiscal host with slug `opensource`. Positive cases had a CONTRIBUTION debit, `isRefund` true and `refundKind` equal to REFUND. Its counterpart had to be an original CONTRIBUTION credit marked `isRefunded`. Both transaction identifiers had to occur in the same order. The filter excluded cases with other kinds of contribution reversal, including rejected payments, edits and disputes. Other reversals can look similar on the website. The benchmark does not measure how well the scanner distinguishes their causes.

For controls, the source credit had no linked refund and the order had no marked reversal in the returned transaction list. The reference comes from the platform's data fields, independent of the text read by OCR. Both representations depend on the same platform. We did not inspect downstream settlement.

For reproducibility, the development sample used nine positive and nine control captures. Positive evaluation candidates came from the first seven 100-row pages of contribution debits flagged as refunds. We applied the link and reason checks before sampling. The control candidates came from 100-row API pages of non-refund contribution credits at offsets 25,000, 55,000, 95,000 and 135,000. These queries provided recent contribution examples from the same host. For the separate one-time controls, we used PAID orders at offsets 490 and 1,790 with one original credit and no reversal. The provider's data can shift between page requests. We rejected repeated orders and organizations during selection.

The primary sample used 60 positive and 60 control orders from 120 distinct organizations. We held out the organizations used in the 18 development captures. We selected in API order, skipping repeats. Among the positives, 35 orders showed one original contribution credit. The original negative group consisted of repeating contributions. To check whether the method worked for ordinary one-time charges too, we selected 35 additional paid one-time controls from other organizations before scoring. The single-charge comparison reuses those 35 positive orders. Never add the two sample sizes.

### Reimbursement status

We selected public expenses with type RECEIPT, stratified by the independent API status PAID, APPROVED, PENDING or REJECTED, one expense per organization. We reserved the first three in each class for development. The evaluation uses the next 15 per class. Some statuses may change between the API call and capture. The original labels stay frozen. Unavailable pages reduce coverage.

### Images and scoring

Chromium displayed the public English pages at 1280 × 1060 CSS pixels and 2× resolution. The contribution crop covered the summary and the start of activity at (99, 300), 792 × 603. The reimbursement crop covered the status header at (50, 270), 773 × 196. Before capture we masked names, dates, free text, amounts, images and identifiers in place, retaining generic headings, standard transaction prefixes, currencies and status labels. We did not render the reference labels into the images. Some headings may be obscured. These prepared crops are cleaner than many customer photos.

An example capture showed why context matters. The header referred to the original payment. Its refund appeared as a separate row. In a cropped history the newest rows may hide the refund. Redacting descriptions can also conceal which fees or payments were reversed. This task tests a refund entry anywhere in the visible activity and does not match its amount, cause or destination to a purchase.

The offline browser receives anonymous PNGs. It reads pixels with the shipped OCR model and uses the same contextual rules shown in the app. A wrong call, abstention or read failure counts as a miss on a captured page. The selected count also includes unavailable pages. We report both denominators. Repeated screenshots can result from masking. The second calculation detects exact PNG duplicates. Distinct files from the same page template are correlated.

### Frozen input checks

For an internal repeat, we hashed each anonymous PNG with SHA-256. The following digests cover the compact JSON array of ordered pairs of reference label and lowercase image digest, using null for an unavailable capture. They can reveal a changed input set on a local rerun. They cannot attest to correct labels or replace an independent replication.

| Input list | SHA-256 |
| --- | --- |
| Contribution histories | `e8f5cbd9ea39d8eb051a59a037e48ba0a4e7675fc5c28f42f659d3681aa0bbb8` |
| Single-charge comparison | `d1d2fecae4de6d88a05f9cc4264596f0becac80b85ff2807e6a03a777cece501` |
| Reimbursement headers | `37e94af5ad1aaa9830fd9dafdc70b44b0685bd940d645b9ed120e5dcde7719f8` |

## Run an independent comparison

Collect a different public sample you may evaluate, with personal details and metadata removed. Freeze the independent status list first. Keep each record in only one study. In the ignored folder `.local/records/`, use `1.png`, `2.png` and so on. Leave a missing number if a selected page is unavailable. Set `labels.json` to one of the following formats, with a label for every selected item.

```json
{"source":"public","redacted":true,"task":"history","labels":["Refund entry","No refund visible"]}
```

```json
{"source":"public","redacted":true,"task":"reimbursement","labels":["Paid","Approved","Pending","Rejected"]}
```

Run `npm ci`, `npx playwright install chromium`, `npm run build` and `npm run test:records`. For WebKit install its Playwright binary and add `-- --webkit` to the final command. The [runner](../scripts/records.ts) and [scorer](../scripts/record-score.ts) print aggregate metrics only. No public-record images, transaction lists or personal references from the sample are distributed. Live data changes, so another sample can produce different results.
