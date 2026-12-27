# Reading refund updates with more than one clause

Consider the message “Your refund was authorized. We will send funds on Friday.” The first sentence reports a decision. The second gives the planned dispatch date. The reader should report approval and withhold any claim that the money arrived.

The [shared reader](../src/scan/refund-events.ts) works on a single English OCR line of up to 500 characters. It looks for the refund event and the roles of the parties involved. It can read a posting to a recipient, a change in their balance or a refund collected by the buyer. A bank receiving a transfer for processing gives different evidence from a customer's account receiving a credit. The reader also recognizes decisions, dispatches, failures and clawbacks. A separate instruction about timing can follow a definite decision.

## Where the reading goes

- The [claim parser](../src/scan/claims.ts) uses the event on ordinary refund lines. It keeps the original text for exact asset, amount and reference extraction. The temporary markers used to read a sentence never enter a payment comparison.
- A bank, card or [external currency](../src/scan/external-credit.ts) still gives an `Other rail` claim. The [separate wording note](../src/scan/external-stage.ts) can describe a credit or a non-credit provider status. There is no currency conversion or external payout match.
- The [local classifier](../src/scan/status-model.ts) learns the weight of the clause reading alongside its word, character and role features. The bundled examples, fitting procedure and confidence thresholds are unchanged. No evaluation lines or uploaded receipts enter training. The classifier has additional vetoes for conflicting language and unsafe credit directions. The optional wording worker can still suggest only Approved, Initiated, Failed or Reversed.
- A printed `Paid` label describes wording. Only independent payment evidence can establish what happened on Stellar.

The [focused tests](../tests/wording-next.test.ts) cover recipient direction, timing after a decision, incomplete questions, conditional statements, seller and processor receipts, unrelated transfers, debits, malformed or mixed amounts, and preservation of exact Stellar values.

## First blind test and subsequent regression

The [December 27 exercise](../scripts/heldout.ts) used 96 new synthetic messages, with 16 in each class and no normalized training matches. Its printed column includes the external note before optional suggestions. The assisted column requests every eligible local suggestion. Its target label `Review` corresponds to `Unclear` in the app.

| Reader on the same 96 messages | Printed | Assisted | Raw classifier | Assisted credits found | Assisted false credits |
| --- | ---: | ---: | ---: | ---: | ---: |
| First frozen reader, before disclosure | 56 | 58 | 67 | 6 of 16 | 3 of 80 |
| Revised reader, after disclosure | 88 | 90 | 78 | 15 of 16 | 0 of 80 |

The first assisted run treated three messages as buyer credits in error. One described funds in transit, another reported a debit undoing a refund and the third concerned a personal transfer. The first raw classifier also made two false credit calls.

After the cases were opened for diagnosis, the second reader added checks for unfinished transfers, seller returns, debits, unrelated income and personal transactions. It distinguishes an explicitly superseded delay from a current pending state and a cancelled service from a cancelled refund. The revised printed and raw readings also gave zero false credits on the disclosed set. The six remaining assisted misses include a return with no explicit refund wording and specialist labels such as `Other rail` and `Balance` that fall outside the six benchmark classes.

The first run is the only blind result on these messages. The revision used the disclosed errors for engineering. Its score on the same file measures regression performance. The application and local classifier never train on that file.

## Second blind test and final evaluation

Three separate AI agents produced balanced synthetic English sets without seeing the reader or its examples. Each had a brief describing the six labels. These are internally generated tests, with no independent human adjudication. Seals were recorded on 27 December 2026 at 13:43:12, 13:52:42 and 14:03:10 UTC, respectively. The first file's terminal CRLF was converted to LF before scoring. The [aggregate results](../evidence/reader/dec27.json) include the SHA-256 hashes scored. All sets had zero normalized training matches. The reference version is [bf58d35](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/commit/bf58d355c4363a89385aa79387d5d5d87d40eda4) using the same scorer.

| Messages and stage | Printed | Assisted | Raw classifier | Assisted credits found | Assisted false credits |
| --- | ---: | ---: | ---: | ---: | ---: |
| [First 96](../fixtures/dec27/cases.json), reference | 36 | 40 | 66 | 2 of 16 | 3 of 80 |
| [Second 72](../fixtures/dec27/transfer.json), reference | 35 | 37 | 57 | 4 of 12 | 4 of 60 |
| Second 72, before disclosure | 57 | 58 | 59 | 8 of 12 | 1 of 60 |
| Second 72, after disclosure | 58 | 59 | 59 | 8 of 12 | 0 of 60 |
| [Final 120](../fixtures/dec27/unseen.json), reference | 57 | 66 | 99 | 4 of 20 | 1 of 100 |
| **Final 120, blind** | **80** | **83** | **98** | **10 of 20** | **0 of 100** |

On the second set, the first assisted reading matched 80.56%. After disclosure we tightened reversal, consent and direction checks. The result on the same messages rose to 81.94%. An offline Chromium run rendered those 72 messages in two clean styles and submitted each image through the production scanner. It extracted text for 72, matched 58 printed labels and matched 59 with eligible suggestions. Neither produced a false credit. These generated images share the disclosed text and cannot measure performance on camera photos.

For the final 120, the reader was frozen before scoring. Assisted agreement rose from 55% to 69.17%. Of 37 misses, 14 were extra requests for review. Half of all credit descriptions were missed. The raw classifier fell from 82.50% to 81.67% and made four false credit calls, down from six. We retain the more conservative presentation rules. An error-free sample of 100 negative credit examples cannot establish a zero future error rate. Class proportions are artificial, and each set has different language. Do not pool them or infer a change across different sets.

Once published, all three sets are regression tests. The release check flags any new false credit, loss of correct credit labels, drop in total printed or assisted agreement, or exact training overlap on any individual set. Future blind estimates require new data.


## Reviewed synthetic regressions

The two sets from [BLIND33](BLIND33.md) informed development. These reruns measure regression performance. The earlier columns use the last published revision in that report. The primary metric includes external wording and eligible review of unclear ordinary claims. The assisted metric also requests every eligible external wording suggestion. Exact matches include correctly requested reviews. An unnecessary review counts as a miss.

| Set | Earlier primary | Current primary | Earlier assisted | Current assisted | Current raw classifier | Credits found by current primary | False credits by current primary |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 96 messages | 47 | 90 | 50 | 90 | 91 | 15 of 16 | 0 of 80 |
| 72 messages | 38 | 71 | 39 | 71 | 64 | 11 of 12 | 0 of 60 |

The current assisted and raw readings also made zero false credit calls on these two sets. On the 96 messages, the primary reader requested two extra reviews and gave four other answers outside the expected class. On the 72 messages, the only miss was an extra review. The 144-message [older mixed set](STATUS33.md) scored 140 with external wording and 142 with all eligible suggestions. The raw model scored 139. None of these three readings gave a false credit on that set.

## Limits

Some older labels count an invoice payment or dispatch to a wallet as a credit. The reader now treats an explicit paid invoice as a purchase and a refund sent to a wallet as in progress. It withholds a credit if the line crosses a line break or exceeds the input limit. The older compact Stellar parser still allows a directly named payee with a token amount, such as a seller saying they sent the customer a refund. That convention can overstate receipt. Check the original statement and the payment trail.

The reader can still misunderstand an unfamiliar account name, a conditional phrase, a cropped message, a new provider code or an update describing several transactions. A second amount can cause review even when it describes the new balance. The text comparisons use synthetic English. The rendered-image exercise uses only clean single-line typography. They do not estimate customer accuracy or guarantee a false-credit rate.

## Reproduce

After installing the pinned dependencies, run the scorers and focused tests. The image exercise needs a Chromium install and the production build.

```sh
node --import tsx scripts/blind33.ts
node --import tsx scripts/blind33.ts --transfer
npm run test:heldout
npm run test:heldout -- --transfer
npm run test:heldout -- --unseen
npm run test:reader
npm run build
npm run test:heldout:ocr
node --import tsx scripts/score-lines.ts --mixed
npx vitest run tests/wording-next.test.ts tests/status33.test.ts tests/status-ml.test.ts tests/external-stage.test.ts
```
