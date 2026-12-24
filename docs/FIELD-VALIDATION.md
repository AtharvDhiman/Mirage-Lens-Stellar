# What a receipt can tell us

A person asking “Did my money arrive?” needs the order timeline. A store's return policy, a sales receipt marked paid and a successful contract invocation are different observations. The scanner can highlight each. Only checked ledger records change the refund total.

## Real retail scans

We used the [ICDAR 2019 SROIE extension](https://huggingface.co/datasets/jsdnrs/ICDAR2019-SROIE/tree/bffe40c26759f3376ec2b3ae9031dbba54cd587c). The pinned Parquet files contain 626 training and 361 test records. These retail receipts and invoices have human transcriptions. They have no ground truth for money returning to a wallet. [Attribution, changes and CC BY 4.0 terms](../NOTICES.md).

The task is to flag the presence of three word forms across a whole receipt. The [label extractor](../scripts/sroie-data.py) checks the original transcriptions for a word starting with REFUND or a standalone PAID or CHANGE, ignoring case. This counts “non-refundable” and “no cash refund” as refund wording. CHANGE may occur outside a cash transaction. PAID can refer to the original purchase. These weak labels are independent of the OCR output. Errors in the human transcription still affect scores.

For the first pass we fit three logistic regressions to features from the 626 training transcripts. On all 361 test images the browser got refund wording right on 348, paid on 354 and change on 311. All three matched on 309 receipts. Four unreadable scans counted against every score.

The second pass added examples from OCR on those same **training** images, features for damaged and split letters, exclusions for words like “unpaid” and “exchange” and a second layout attempt on low-confidence portrait images. No test transcripts or images entered training. The first aggregate results informed these improvements, so the second pass reuses a known evaluation set. No external accuracy guarantee follows from it.

| Receipt clue | Reference positives | Hits | False alarms | Misses on readable scans | Correct negatives | Correct / 361 | Precision | Recall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Refund wording | 74 | 65 | 0 | 8 | 284 | 349 (96.68%) | 100% | 87.84% |
| Paid wording | 21 | 17 | 1 | 4 | 335 | 352 (97.51%) | 94.44% | 80.95% |
| Change | 258 | 229 | 1 | 25 | 102 | 331 (91.69%) | 99.57% | 88.76% |

**All three clues were correct on 327/361 scans (90.58%)**, up from 309. Four failures count against all three rows. Pooling the three yes/no decisions per image gives 1,032/1,083 (95.29%), including 721 correct negatives. These decisions share images and are correlated. In particular, always predicting no PAID would already get 340/361. Paid wording got two fewer decisions right than on the initial pass. Look at the 17/21 positives found before relying on the headline percentage. Neither score measures the words, amounts, transaction identities or refund status for an entire receipt.

The [benchmark](../scripts/sroie-bench.mjs) runs the production browser scanner in Chromium with loopback GETs, anonymous filenames, no manual corrections or vision downloads. It limits full-frame dimensions to 920 × 1920 while preserving aspect ratio. It scaled 176 of the 361 images. It stores only predictions and resizing flags for resume. All inputs count in the denominator, including unreadable scans. Precision counts correct hits among flagged receipts. Recall counts correct hits among all reference positives, including positives on unreadable scans.

### Reproduce the public scan benchmark

From a clean checkout use Node 22.19, Python 3.11 or later, pyarrow 21 and a free loopback port 4291. Allow several GB of local space. The two pinned downloads total about 510 MB. The scans and raw training text stay in ignored `.local/sroie/`. Keep that directory private. Only numeric coefficients are shipped.

```sh
npm ci
npx playwright install chromium
npm run build
python -m pip install pyarrow==21.0.0
node scripts/sroie-fetch.mjs
python scripts/sroie-data.py
npm run test:receipts
```

To audit training, run `node scripts/train-scans.mjs` and then `npx tsx scripts/train-context.ts`. This checks the weights. An explicit `--write` regenerates them. Run the formatter and rebuild after changing weights. Rendering and OCR can vary between platforms. To resume an interrupted evaluation of the same build, use `npm run test:receipts -- --resume`. Normal runs start fresh.

## Real Testnet transaction screenshots

[Seventeen SDK transactions](../evidence/testnet/README.md) and [four extension transactions](../evidence/varial/README.md) supplied the labels. Chromium captured the full visible Stellar Expert viewport at 1370 × 1170 CSS pixels and 1.5× scale after each hash and successful status appeared. The scanner saw only screenshot pixels. It used OCR plus parsing of the visible status and contract method. It received neither the URL nor the reference label.

The initial desktop pass recognized 20/21 operations. On the 390 × 844 touch emulation at 2× scale the reader initially abstained on every case because the logo produced punctuation between words. We examined the first purchase, approval, payout and unrelated transfer in the mobile layout. We then allowed punctuation in the header and distinguished a direct token transfer from a contract refund. The same 21 transactions were reused for the following regression check.

| Input | Purchases | Approvals | Installments | Other transactions | Overall |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop | 4/4 | 4/4 | 7/7 | 6/6 | 21/21 |
| Phone viewport | 0/4 | 4/4 | 7/7 | 6/6 | 17/21 |

The narrow captures clipped the purchase method. All four went to manual review. The reader requests a wider screenshot when the method cannot be determined. Neither run flagged a false installment. There are only 21 unique transactions and all were successful on Testnet. This measures recognition of a printed operation on one explorer. It does not measure settlement verification, exact hashes, real phone hardware, failed transactions or customer wallet screenshots.

With a running preview and public explorer access, run `node scripts/explorer-bench.mjs` or add `--mobile`. Set `LENS_URL` to the preview base including the trailing slash. The script's development flag marks the initial three calls, so the separate 18-row output still includes the direct transfer inspected during the mobile fix. No explorer screenshots are committed.

## Private evaluation of real refund statuses

No permissioned customer set with independently known refund statuses was available for this release. The 95% real-world status target is still unverified. [Synthetic status tests](STATUS-EVALUATION.md) and [volunteer task outcomes](../submission/USABILITY.md) answer separate questions.

1. Use English receipt images with a single target refund state. Obtain explicit permission for this evaluation. Redact personal data and metadata without hiding the printed status. Exclude training or tuning records, repeated transactions and near duplicates. Keep merchant, template and customer groups separate from development. Preserve low-quality examples. Have two reviewers label the printed state before model access and resolve disagreements from the originals. Settlement needs separate ledger verification.
2. In the ignored `.local/field/` directory use only `1.png`, `2.jpg`, etc., consecutively numbered, plus `labels.json`. Use still PNG/JPEG within 4 MiB and 8 MP. The following **format example** contains no results. Each flag must be true in fact.

```json
{"permission":true,"redacted":true,"independent":true,"labels":["Approved","Paid"]}
```

3. Labels are Paid, Approved, Initiated, Failed, Reversed and Unclear. Include every class and several issuers, devices and layouts. Record the sampling criteria and freeze the version before testing. The script checks the manifest, file set, size and byte duplicates. Human reviewers remain responsible for permission, representativeness and semantic duplicates.
4. Run `npm run build`, `npx playwright install chromium` and `npm run test:field`. The [harness](../scripts/field.ts) fulfils static requests directly from the build, blocks other requests, uses generic in-memory filenames and reads the initial auto-selected line. The assisted score uses the actual optional wording button when available on an unclear line. The command prints aggregate counts only. Do not publish the folder. Delete private copies according to the agreed retention period.
5. Count a required Unclear separately from extra reviews. Failures, unsupported readings, incorrect labels and extra reviews reduce exact accuracy. Report errors by class, especially false Paid calls, and uncertainty from sample size. A high overall number from mostly one class is inadequate. Any tuning on this evaluation retires it as a blind test.

`npm run test:field -- --self-test` checks the harness with eight synthetic repository fixtures. It does not access private samples. No model result authorizes a transaction.
