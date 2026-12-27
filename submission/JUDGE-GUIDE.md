# Judge guide · Mirage Lens — Stellar Edition

[Open the partial case](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/partial) with no wallet or sign-in. **15 XLM is still outstanding.** The first screen replays dated Stellar Testnet evidence from 24 December 2026. No transaction is sent when you explore a case.

## The first 60 seconds

| Time | Action | What to check |
| --- | --- | --- |
| 0–10 s | Read **Review the figures** on the 100 XLM purchase. | The merchant approved 40 XLM. The buyer received 25 XLM. The remaining 15 XLM is the difference. |
| 10–20 s | Select **Refund installment**, then **Full transaction details**. | The included 25 XLM has a distinct installment ID and token movement at ledger 6414892. The network fee is separate. |
| 20–35 s | Select **Transfer to another wallet**. Compare **To** with **Expected buyer**. Then select **Repeated receipt**. | The separate 15 XLM transfer reached a different account. The repeated 25 XLM points to an event already counted. Returned stays at 25 XLM. |
| 35–45 s | Select **Screenshot claims 40 XLM** and **Refund initiated**. | The synthetic 40 XLM claim overstates the checked total by 15 XLM. An initiated claim has no second payment. |
| 45–60 s | Choose **Try the completed case**. Open **1. Approval**, **2. First payout** and **3. Final payout**. | This is a different order. Returned advances from 0 to 25 to 40 XLM. Remaining falls from 40 to 15 to 0. **Approved refund paid** means the buyer recovered the approved 40 XLM on a 100 XLM purchase. The net cost before fees is 60 XLM. |

Use **Dispute pack → Masked JSON** on the final step to inspect both installments without disclosing full references. **Print / PDF** and **Copy support message** use the masked report. **Share full public proof** exposes linkable public activity.

## Can matching totals disguise a routing problem?

Open [Where did the third XLM go?](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/balance). Both totals read 3 XLM. One sample instruction targets routing ID 43, while an actual 1 XLM operation targets ID 42. Select **Inspect record 3**. The unmatched operation is visible in the two-way check even though there is no row for it.

Choose **Require RPC agreement** before **Check on Testnet** for a stricter read. Both APIs must agree on each transaction, down to its position, envelope and result. History can expire. Refresh to return to the replay. [Reproduce the 64 routing scenarios](../docs/COVERAGE.md) · [Performance](../docs/PERFORMANCE.md) · [Blind wording results](../docs/BLIND33.md).

## A second minute for a support team

Open [Reconcile payout tickets](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/settlement). This path works for ordinary classic payments outside the Mirage contract. The six tickets are fictional. All six payments came from [one real Testnet transaction](https://stellar.expert/explorer/testnet/tx/ebaf2fad6159d28b603e7327ab12ed4e56a5ee7a87012d44f6253595b7b7eb77).

1. Expand **Why one hash can hide six payments**. The same six payments form one group by hash, four by hash and amount, five after adding parties and asset, and six with operation IDs. Inspect the two 7 XLM payments to the same account.
2. Compare **R-102** and **R-103**. Both point to operation `27725474184568835`. Each shows an unknown difference. The evidence cannot be assigned twice. Compare **R-101** where two distinct payments total 10 XLM.
3. Select **Check live payments**. When Horizon history is available, expect six verified operations, two matched tickets and four exceptions. Open **R-104** for the 2 XLM shortfall and **R-105** for the wrong recipient. Export **Masked results**. Ticket file line numbers allow a local join.
4. For a fresh import use [these tickets](../evidence/settlement/tickets.csv) and [these allocations](../evidence/settlement/payouts.csv). Append `PRIOR` with the hash and operation ID from the first payout row in place of its ticket alias on a new row. Check again. The previous match on R-101 should be held as **Already allocated**.

[Browser screenshot](screenshots/settlement.png) · [Review method](../docs/MERCHANT-RESEARCH.md) · [Command-line check](../docs/SETTLEMENT-CLI.md) · [Optional first-attempt task](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/study/batch)

## See a case that a wallet balance cannot resolve

Open the [fee-sponsored example](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/pooled). One [Testnet transaction](https://stellar.expert/explorer/testnet/tx/96993c5721065099e1ddfd1e36793c865d2713a45a9e4578c50bd3dee2b8e81e) paid 1 XLM three times to the same underlying account. Two payments specify routing IDs 41 and 42. The third targets the base account. A fourth claim names ID 43.

1. Confirm that the first three records each have a candidate and record 5 has none. Check live to verify the same outcome while Horizon retains the transaction.
2. Select record 4, the base account. Try operation ID `27727982445473793` from routing ID 41. The reference differs. Try `27727982445473795` instead. That operation refers to the base account.
3. [Compare nine records](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot) exported in the SDP format. Two records need one shared payment. Two others have two possible 7 XLM transfers. The checker blocks shortages and refuses to decide ambiguous assignments by row order.
4. See the [technical compatibility check](../docs/COMPATIBILITY.md), [workflow limitations](../docs/SDP.md) and [provider receipt checks](../docs/FIELD32.md). Please use practice mode if exploring the feedback form. No feedback is needed to run any example.

## Check the public record

Open [Verify on Testnet](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/verify) and select **Recheck partial case**, then **Recheck completed case**. These actions read the network. Allow time for RPC responses. On an individual order link below, select **Check on Testnet** to start.

| Order and expected returned / remaining | Purchase and approval | Payout evidence |
| --- | --- | --- |
| [Partial · 25 / 15 XLM](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/verify/7578e84eaf0984e6085752908195fec4fdb62c0ed9208d41088199e104316bea) | [Purchase 100](https://stellar.expert/explorer/testnet/tx/7d0d78861b053cfc3ece192c8074bf638ce52d688dbfeee15b13c4c45877ca97) · [Approve 40](https://stellar.expert/explorer/testnet/tx/98dea62cf57ce3705206908083c5d9e2344c8374948a0c32790f4f80eed9a00b) | [25 to the buyer](https://stellar.expert/explorer/testnet/tx/3d672fd7584b101edf0bd86bd5c312aa594acc8e49ce960f1307fc4cf94cb409) |
| [Complete · 40 / 0 XLM](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/verify/1a1f762d771d5a76d2e565aeae5d55de2c014984f62adc47f071004aeac2618a) | [Purchase 100](https://stellar.expert/explorer/testnet/tx/b3f0b298aca9a86603f641c2b8dbb4c241db146be45c2eb141dd3a8ac5eebae1) · [Approve 40](https://stellar.expert/explorer/testnet/tx/163df842dc9b11486eed8db2d27e65e706bc44c0f788cc09735172bc39383da6) | [First 25](https://stellar.expert/explorer/testnet/tx/13b67074d82a374a1646b932f550a11af36e44666a05efa7f5a822075d078601) · [Final 15](https://stellar.expert/explorer/testnet/tx/e13f486cc9fce399d1e4e75f316f819ce610a36f6a2c2323abde127d7a68dd1e) |
| [Circle · 2 / 0 USDC](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/verify/6f7afd08061bd98c920a147755354ffd22f4244a4440815edf5b0c2ce4ecb18d) | [Purchase 3](https://stellar.expert/explorer/testnet/tx/75d7a1f0ccc6faa88f65cad30dddcab267f7740494dedd427d73950f8080242b) · [Approve 2](https://stellar.expert/explorer/testnet/tx/a0f7dc6dad6ca5db09bc793ed6a683764446355b72cdd5b92216bc9e589c0fee) | [First 1](https://stellar.expert/explorer/testnet/tx/f02ad47a11247a5bcf881d9e9b320bca30c849cb85bd742b743752c35b3d585e) · [Final 1](https://stellar.expert/explorer/testnet/tx/66523fa32294ddeaad974e45d24aeb32ce41a4ed46a1bf1f85803f36a388acbe) |
| [Varial · 100 / 0 XLM](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/verify/4819d36447ca632de6fbaa312c14a7e2ebbe8b1893f68f1bdc4a96447bc4d18c) | [Purchase 100](https://stellar.expert/explorer/testnet/tx/ed694104af457c87e5f393b273e8cf4e640a41dea97c64ac6619b2472fc0b989) · [Approve 100](https://stellar.expert/explorer/testnet/tx/5771e00fcaa3c73306a85ad73e9e177d683bdabd8a4472533d25da558dd85e70) | [First 25](https://stellar.expert/explorer/testnet/tx/dfed193b6ea2c37a169126efbf916a4035cdcf01f65580043d9df20cad1af158) · [Final 75](https://stellar.expert/explorer/testnet/tx/e3e62fa15ed6fcf15ae008f9257a08ec1ca60041a90bd46ac52ed9fa325f0713) |

Select **Circle USDC** or **Varial purchase** on the verification screen to check these two additional orders. In the [USDC replay](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/usdc-approved), step through both equal payouts. They count separately because their IDs and transfer events differ. The buyer paid 3 USDC and recovered the approved 2 USDC. The Varial order shows **Fully refunded** because the buyer recovered the entire 100 XLM purchase price.

The [contract](https://stellar.expert/explorer/testnet/contract/CAS35GAJGNVMCLHMC6VJJRQ6L2YSKT54WQGCJDLRCITVYBLVSQ3RX63B) was [created at ledger 6414876](https://stellar.expert/explorer/testnet/tx/2832b3a9b95b5c7bd7bd77514fcd73725f6d54d8ef1a7c9e5f8f345b4dbf2ffb). The partial order snapshot is from ledger 6414892. The [separate wrong-wallet payment](https://stellar.expert/explorer/testnet/tx/ea3b2a050256a0d99199f1381f20b46905034ffa1b7f28edbfb76fbaf295d03d) occurred later at ledger 6414895 and is included as an exclusion example. It never changed the order.

A lookup proves facts about the selected order. Before attributing a payout to yourself, expand **Confirm the recipient against my purchase receipt**, compare the order ID with an independent purchase reference and enter the expected customer’s full G address. Tick the checkbox only after checking the reference.

## Try three edge cases

1. **Duplicate or excessive payment.** In the [partial replay](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/partial), expand **What happens on a retry or overpayment?** Testnet simulation returned error 8 for the same installment ID and error 9 for 16 XLM with 15 remaining. Read-back still showed 25 XLM paid. Neither rejected call was submitted.
2. **Misleading screenshot.** Choose **Scan receipt → Try sample receipt** on the partial replay. The [synthetic receipt](https://atharvdhiman.github.io/Mirage-Lens-Stellar/receipt.png) is also available for download. Compare the 40 XLM line with 25 XLM returned. Open **Correct this line**, change the claim, select **Apply correction**, then **Undo edits**. The ledger stays at 25 XLM. Local OCR works without the optional model.
3. **Merchant follow-up.** Open [Merchant](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/merchant). Check the separate 15 XLM and 0 USDC balances due. Choose **1 unpaid · View**, then **Masked CSV**. The export should contain one data row. Select **Show all**, then filter by **Settled**. The 3 USDC order shows **Approval paid**. The Varial order shows **Fully refunded**. Open either order and expand its two installments to compare their IDs. **Find recent** requests contract events. **Connect Varial** is only needed for wallet activity. A new [customer purchase](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/customer) needs funded Testnet accounts.

## Reproduce from source or replay offline

Use Node.js 22.19 or newer with npm. From the repository root, install dependencies while online and start the local production build.

```sh
npm ci
npm run demo
```

Open [the local replay](http://127.0.0.1:4173/Mirage-Lens-Stellar/#/demo/partial). Once built, the local server can run offline with `npm run preview`. The [XLM](../evidence/testnet/bundle.json) and [USDC](../evidence/testnet/usdc.json) captures supply seven dated snapshots. A second terminal can replay them and check the [extension archive](../evidence/varial/) without RPC access.

```sh
npm run verify:testnet -- --replay
npm run verify:varial
```

Expect returned amounts of **25, 0, 25 and 40 XLM** followed by **0, 1 and 2 USDC**. The Varial command checks the separate **100 XLM** settlement. For live checks run `npm run verify:testnet` and `npm run verify:varial -- --live`. Both read public data and sign nothing. If RPC history has expired or Testnet has reset, **Needs review** means the evidence is incomplete. The archive records past observations and cannot establish current state.

## Two decisions to try in support

1. Open [Before you retry a payout](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/retry). Inspect record 3, then 5. The proposed routing ID is 43. The referenced operation used 42. Choose **Check on Testnet** for two-source verification. The history uses a real transaction and fictional business states. [Method and CLI](../docs/RETRY.md).
2. Open [Scan](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/scan) and expand **Compare two refund versions**. Try a correction and a repeat. Both examples retain the one 25 XLM credit. The [operator study](../docs/OPERATOR-EVIDENCE.md) maps these checks to public implementation issues and funded project plans. Operator adoption remains unverified.

## Judging criteria

| Criterion | Inspect in the product | Code or reproducible evidence |
| --- | --- | --- |
| Working product · 30 | Move from the missing 15 XLM to the matching transfer, then verify all four orders. | [Testnet evidence](../evidence/testnet/) · [Browser walkthrough](../tests/app.spec.ts) |
| Innovation · 25 | Trace a status conflict to the original route and distinguish a corrected report from another transfer. | [Retry review](../src/settlement/retry.ts) · [Version comparison](../docs/REVISIONS.md) · [XDR checks](../src/verify.ts) |
| Market fit · 25 | A customer checks a receipt, support receives a masked report and a merchant sees the unpaid balance. | [Local reader](../src/scan/Scan.tsx) · [Report](../src/pack.ts) · [Merchant desk](../src/wallet/Desk.tsx) · [Study protocol](USABILITY.md) |
| Code quality · 20 | Reproduce duplicate handling, wrong-issuer rejection, exact amounts and incomplete-history behavior. | [Balance and event checks](../docs/VERIFICATION.md) · [Verifier tests](../tests/verify.test.ts) · [Wallet tests](../tests/wallet.test.ts) · [Contract tests](../contracts/refund-lens/src/tests.rs) |

**Scope.** The Varial XLM order used a real desktop extension in isolated profiles. The other three orders used the SDK on Testnet. Error-path tests used simulated extension responses. [Automated tests on one Android phone](../docs/PHONE.md#android-evidence) covered both orientations, sample OCR and four read-only Testnet lookups. Independent usability testing remains open. See [test results](../docs/TEST-RESULTS.md) and [the local reader’s limitations](../docs/OCR.md).
