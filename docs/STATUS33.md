# Reviewing an external refund description

A currency mark can identify an external payment without naming the bank or card. A clear scan can still describe an unclear event. The reviewer keeps these decisions separate.

- A [claim](../src/scan/claims.ts) marked `Other rail` stays outside the Stellar payment comparison. The shared [external instrument check](../src/scan/external-stage.ts) recognizes named payment rails, 16 currency or asset codes and five symbols. Symbols do not establish a currency or exchange rate.
- The [external note](../src/scan/Scan.tsx) can now describe a refund or reimbursement even when only a currency is printed. A new [arrival check](../src/scan/external-credit.ts) requires a single positive amount and a complete clause describing receipt by a beneficiary. It rejects mixed first- and second-person wording, trailing qualifications and ambiguous recipients. Established bank and card rules retain their separate posting and direction checks.
- When no event is recognized, the user can request [local wording review](../src/scan/Wording.tsx) even at high OCR confidence. The new path skips conflicting events, mixed rails and provider holds. The worker may suggest Approved, Initiated, Failed or Reversed. It cannot suggest Paid. A suggestion leaves the original OCR, claim, and returned amount intact.
- A payment label beside a refund button could refer to the purchase. [Navigation controls](../src/scan/refund-controls.ts) now trigger review. This guard was added **after** a frozen evaluation exposed a false Paid result. See the [separate evaluation record](BLIND33.md) for those results. The original failure remains part of the record.
- The raw classifier has an additional veto for several conflicting or non-financial cues. Training examples and the confidence thresholds are unchanged.

## Reviewed synthetic text regressions

The [scorer](../scripts/status-score.ts) keeps the earlier comparisons and adds an explicit [assisted reading](../src/scan/assisted-status.ts). It assumes the user requests all eligible suggestions on uncertain lines. It measures printed meaning, including a separate external hint. “Paid” on that metric can mean a statement reports a credit. Only the ledger verifier establishes a Stellar payment.

| Reading on the 144 mixed messages | Exact | Extra review | Wrong label | False Paid |
| --- | ---: | ---: | ---: | ---: |
| Raw classifier | 138 | 5 | 1 | 1 |
| Strict opt-in comparison, excluding external notes | 87 | 8 | 49 | 0 |
| Including existing external notes | 122 | 21 | 1 | 0 |
| Including eligible external suggestions | 131 | 12 | 1 | 0 |

The new assisted reading matched 131/144 (90.97%), including 24 expected reviews. Excluding normalized matches with training leaves 130/143. Across the 13 [existing suites](../fixtures/status), the prior assisted reading including external notes matched 1,305/1,344 at [2c99484](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/tree/2c99484). The updated reading including eligible suggestions matched 1,315/1,344. Both had zero false Paid labels on these suites. Nine additional matches came from the mixed set and one from the channels set.

These fixtures contain reviewed and overlapping synthetic English text. Aggregate gaps informed development. The figures cannot establish generalization to new merchants, customer refund outcomes, OCR image quality, or actual reviewer behavior. A raw model error remains visible in the table because suppressing a suggestion does not fix its underlying classification. Unsupported languages, unknown currencies, complex layouts, partial postings and ambiguous chronology can all require manual review.

## Reproduce

After installing dependencies, run the focused tests and review each table. The `exact` count includes correctly requested reviews. The `unseen wording` rows remove normalized training matches only. They do not create an independent holdout.

```sh
npx vitest run tests/status33.test.ts tests/status-ml.test.ts tests/external-stage.test.ts tests/field32.test.ts
for suite in mixed channels statements notices varied december fresh transfer development validation previous challenge locked
do
  npm run test:status -- --"$suite"
done
```

For the historical comparison use the earlier checkout’s `incl. external wording` row. For the current assisted reading use `all eligible suggestions`.
