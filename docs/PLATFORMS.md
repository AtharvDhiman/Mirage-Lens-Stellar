# Reading merchant refund messages

**What did the merchant say?** The scanner reads the visible stage of a return, request or refund in English. It keeps provider messages separate from Stellar payments. For a wallet check, use the order timeline, original buyer and transaction references.

[Try three fictional receipts](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/scan) with **Try 3 receipts**. The set shows approval for 40 XLM and two copies of a 25 XLM receipt. Neither copy has the references needed to identify a specific payout. The checked order still shows 25 XLM returned and 15 outstanding.

## What was measured

We compared **16 cropped sections from seven platforms** with the visible words in published customer journeys. Multiple views of a journey are correlated. The 16 sections represent nine orders or booking examples, including one policy control. We tested the actual image pixels through the production browser scanner. Chromium and WebKit each matched all 16 expected interpretations. This is a small, deliberately selected development set. We examined the screens and their wording during development. The measurements apply to these excerpts only.

| Published source | Sections matched per browser | What the sections establish |
| --- | ---: | --- |
| [Amazon iOS in Baymard's usability study](https://baymard.com/research-articles/current-state-accounts-selfservice) | 3/3 | One return started, two issued labels. The first pair shows two steps for the same item. |
| [Steam developer's purchase and return](https://www.gamedeveloper.com/business/steam-refund-friend-or-foe-) | 1/1 | Successful submission with a pending request. |
| [Target in the same study](https://baymard.com/research-articles/current-state-accounts-selfservice) | 1/1 | The policy excerpt gives no refund stage. |
| [Delta booking](https://travelwithgrant.boardingarea.com/2024/04/21/my-experience-cancelling-3-international-business-class-awards-delta-korean-air-air-france-klm/) | 2/2 | A confirmation heading and a refunded booking entry. |
| [Korean Air](https://travelwithgrant.boardingarea.com/2024/04/21/my-experience-cancelling-3-international-business-class-awards-delta-korean-air-air-france-klm/) | 3/3 | Receipt, mileage details and statement headings for one booking. |
| [KLM](https://travelwithgrant.boardingarea.com/2024/04/21/my-experience-cancelling-3-international-business-class-awards-delta-korean-air-air-france-klm/) | 2/2 | A submitted request followed by initiation of payment. |
| [Air Canada Aeroplan](https://travelwithgrant.boardingarea.com/2020/06/26/anatomy-and-timeline-of-2-cancelled-air-canada-aeroplan-award-tickets/) | 4/4 | Two document confirmations and two refunded fare sections across two tickets. |

Five sections showed an issued refund, six identified a document without establishing payment, four described an earlier stage and one was a policy control. The airline examples come from one author's posts. Miles, card refunds and Stellar transfers are distinct. We did not reconcile anyone's private bank statements. The set does not measure the accuracy of full-page OCR, six-way customer settlement, rejected claims or reversals.

## Other tests, kept separate

- [Antom](https://docs.antom.com/ac/merchant_service/transactions) provides three refund-receipt examples. All three matched the issued label in both browsers.
- [Omnisend's collection](https://www.omnisend.com/blog/refund-email/) credits Really Good Emails. The five published examples gave one issued label, one processing label and three without a definite stage. Both browsers matched 5/5. These examples have no customer outcome labels.
- [Sixteen retail sale excerpts](../fixtures/platforms.json) from Wikimedia Commons cover 14 named merchants and one anonymous restaurant. ARCO appears twice. No excerpt generated an issued-refund signal. Retail keyword checks count refund wording, paid wording and change separately. Two excerpts include refund terms, one has a paid label and six show change. Chromium initially matched 47/48 keyword decisions. Fragments of unrelated product names suggested cash change. We tightened the extra-contrast check to require a near match, four consecutive letters or checkout context. Both browsers then matched 48/48 on the same excerpts. These are reviewed examples.
- [Open Collective](PUBLIC-RECORDS.md) compares visible rows with structured activity on the same platform. The [SROIE benchmark](FIELD-VALIDATION.md) evaluates sales receipt keywords. Neither is pooled with the above screens.

## Reproduction and limitations

1. The [manifest](../fixtures/platforms.json) gives the expected label and SHA-256 of each tested section. The public sales entries also record the source, attribution, license, width, crop boundaries and strips covered for privacy. See [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) and [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Original media and OCR text stay outside the repository and site. The digests identify these exact PNGs. They cannot recover the images.
2. If you already have those exact permitted sections, put them in manifest order at `.local/platforms/1.png` through `40.png`. Run `npm run build`, `npm run test:platforms` and `npm run test:platforms -- --webkit`. The [harness](../scripts/platforms.ts) blocks external browser traffic, checks file digests and counts missing or unreadable sections. A fresh clone does not include these third-party screenshots. The [synthetic unit cases](../tests/printed-stage.test.ts) and [browser scenarios](../tests/trail.spec.ts) run without them.
3. The local OCR engine reads the image. The [stage rules](../src/scan/printed-stage.ts) interpret explicit merchant wording and withhold uncertain outcomes. They never change financial amounts. The optional [six-class text model](STATUS-EVALUATION.md) is evaluated separately. A commercial email example, an approval and a ledger credit answer different questions.

A representative test of customer refunds would need unseen, permissioned examples with complete histories and independently confirmed outcomes. No general 95% customer accuracy claim follows from these results.
