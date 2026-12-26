# Reading a refund list without its order header

## What the scanner can see

A user may share only the rows on a payment screen. Earlier builds required a contribution header. The [activity reader](../src/scan/activity.ts) now accepts a cropped list when it has two or more separate payment-direction lines and supporting structure such as a fee heading, a refund caption or repeated dated roles. It excludes bare single transfers, sales invoice cues and references to Stellar assets from this fallback. A caption cannot borrow a payment direction from a later fee or refund row. The scanner treats a pending or rejected refund caption as a reason for review.

Open **Inspect activity lines** to jump between the original text and pixels of a fee, payment direction or refund heading. A header warning prompts the reviewer to find the original order. An image cannot establish settlement, add money to a Stellar payout or close an order. Multiple screenshots remain separate.

The earlier [US-hosted evaluation](PUBLIC-RECORDS.md) included one missed refund. Its redacted screenshot showed a canceled contribution and visible payment rows without a legible refund caption. We retained that miss. Treating a subscription cancellation as a refund would be unsafe.

## Different fiscal host, same platform

We used the public [Open Collective API](https://developers.opencollective.com/access) and public [Open Collective Europe](https://opencollective.com/europe) pages on 26 December 2026. The earlier evaluation used the open-source fiscal host. Both the reference labels and webpage are supplied by Open Collective. They test whether a screenshot reports a refund, independent of any later bank credit.

1. Select unique orders and recipient organizations within the new set. Use the first four 100-row pages of refund contribution debits for the Europe host. Require a linked original credit marked refunded within the same order and a refund reason of REFUND. Exclude orders with a different contribution reversal kind.
2. For controls, use contribution credits at offsets 2,000 and 5,000, skipping orders with either reversal flag or a refund counterpart. Pair the first 20 eligible controls with the 20 eligible positives. Freeze the 40 labels before capture. No capture matched a previous test image byte for byte.
3. Capture the English desktop view with names, references, dates, amounts, links, images and custom wording masked before capture. Keep only the 1,584 × 1,206 pixel activity area. Preserve the original typesetting. Retry missing pages once under the same criteria. Seven refund pages remained unavailable. This unequal missingness can bias the result. Exclude none of the successful captures.
4. Compare the same 33 images with and without their upper 45%. The second view is a controlled crop of a real screenshot. It models a missing header and has no physical phone provenance. There were 33 distinct images in each view. The full and cropped tests share the same records.

## Browser results

| Chromium view | Previous exact | Updated exact | Updated refund hits | False positives | Unresolved | Correct / selected |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Full activity area | 32/33 | 32/33 | 13/13 | 0/20 | 1 | 32/40 |
| Lower 55% | 0/33 | 32/33 | 13/13 | 0/20 | 1 | 32/40 |

The [previous release](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/tree/d8bd470) abstained on all cropped views. The updated result is **96.97%** of available records or **80%** counting every unavailable page as a miss. One control remained unresolved in each view. Among the 20 selected refund records, only 13 could be confirmed from the screenshots. This result cannot establish general refund status accuracy across payment providers.

## Reproduction

Prepare local masked records as in the [record manifest instructions](PUBLIC-RECORDS.md#run-an-independent-comparison). Use a fresh build and run `npm run test:records`, then `npm run test:records -- --detail`. Add `--webkit` to use the second engine. Detail mode takes the lower part starting at the floor of 0.45 times the image height. The original file remains unchanged. The benchmark checks the full image dimensions before decoding and scores each case independently. It does not collect participant data.

The labels, account routing data and source pixels are excluded from publication. The following are local checksums over compact JSON arrays of label and PNG digest pairs in selection order, with null for each missing image. They identify the test inputs and cannot establish label quality.

- Full view · `ed2b0969fcd9be0c70886e7ec127124bb5cc6c752d3d4ace0e4d53a43fb95b83`
- Detail · `6aee79945216fccc6a29653e8086d348ab741c89e02e3e8b67c3fc233953acf0`

## Scroll boundary follow-up

A later Chromium regression run on the [earlier public sample](PUBLIC-RECORDS.md) returned 114 of 116 instead of 115. One additional record went to review. The capture ended immediately after a refund caption, following multiple complete refund rows. Requiring a direction after every caption hid the complete earlier rows.

The reader now preserves the earlier evidence and warns about the cutoff. A trailing caption alone still requires review. A failed, disputed or conflicting row cannot use the cutoff rule. The [browser check](../tests/activity.spec.ts) verifies the warning, source navigation and unchanged Stellar amount. The [unit checks](../tests/payment-language.test.ts) cover a lone cutoff, an unfinished middle row and a failed caption. The known example passed with its earlier entries and the new warning. It is now a regression case.

## Faint list follow-up

The original evaluation left one control unreadable. A second OCR pass with local contrast correction at the original dimensions recovered both direction labels and the fee heading. The update accepts a complete alternative reading with its source boxes only when the original is weak and the new list meets strict context and confidence checks. A visible refund or dispute cue blocks this fallback. See the [reader](../src/scan/reader.ts) and [negative controls](../tests/segmentation.test.ts).

On the same Europe images, the updated Chromium activity check matched **33/33** full views and **33/33** cropped views. Each included 13 positives and 20 controls. Seven unavailable pages keep coverage at **33/40 (82.5%)**. These are reviewed regression cases, with one newly recovered control. They do not add independent records. The American host rerun retained **115/116** (115/120 selected, 57/58 positives, no false positives). The missed positive remains unresolved.
