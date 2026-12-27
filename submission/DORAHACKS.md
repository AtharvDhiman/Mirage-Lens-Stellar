# Mirage Lens — Stellar Edition

**Trace a split refund from the merchant’s approval to the buyer’s wallet.**

[Try the no-wallet demo](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/partial) · [Explore the source](https://github.com/AtharvDhiman/Mirage-Lens-Stellar) · [Follow the 60-second guide](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/main/submission/JUDGE-GUIDE.md)

## Summary

“The store says it refunded 40 XLM. How much actually reached my wallet?”

Mirage Lens connects a Stellar purchase to a merchant’s refund approval and each payment back to the original buyer. Customers can compare a receipt with the transfers, inspect why a payment was excluded and take a masked evidence report to support. The walkthrough needs no account, wallet or model download.

[Try the equal-total case](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/balance). Three XLM arrive at a shared wallet. One expected customer route is missing and a different route received a payment. Mirage compares both sides of the export, preserves Stellar routing IDs and lets the reviewer cross-check Horizon against Stellar RPC without connecting a wallet.

## Who needs it

A buyer sees “refunded” on an order but receives several smaller payments. A merchant needs to know how much is safe to send next. A support agent has a screenshot, a transaction link and no reliable way to tell whether they describe the same payment. A wallet balance alone cannot resolve which purchase a transfer belongs to.

## A pilot without a checkout migration

[Check one transaction with six payouts](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/settlement). A wallet support lead can bring two sanitized CSVs from existing ticket and payout systems. The read-only checker compares each classic Stellar operation with the expected sender, recipient, asset and amount. It identifies two claims on the same payment even when either ticket alone looks correct. The CLI can route exceptions back to a queue by line number. Confirm the entitlement and original allocation separately.

Two [real Testnet transfers](https://stellar.expert/explorer/testnet/tx/ebaf2fad6159d28b603e7327ab12ed4e56a5ee7a87012d44f6253595b7b7eb77) in this batch have identical amounts, senders and recipients. The operation IDs distinguish them. The example ticket assignments are fictional. The [controlled comparison and pilot design](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/main/docs/MERCHANT-RESEARCH.md) describe what is measured and what requires independent users.

The [SDP pilot](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot) also accepts the Payments export without a separate allocation file. It flags ambiguous assignments for a reviewer. A [second Testnet case](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/pooled) distinguishes two customer routing IDs and a plain wallet payment even though the same underlying account received all three transfers. A sponsor paid the network fee. The transactions are real Testnet records and the export rows are fictional. The [public feed check](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/main/docs/COMPATIBILITY.md) measures technical coverage. Independent operator validation remains open.

## One support ticket

In the [partial Testnet example](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/partial), a customer pays 100 XLM and the merchant approves 40 XLM. The merchant sends [25 XLM to the buyer](https://stellar.expert/explorer/testnet/tx/3d672fd7584b101edf0bd86bd5c312aa594acc8e49ce960f1307fc4cf94cb409). Another [15 XLM transfer](https://stellar.expert/explorer/testnet/tx/ea3b2a050256a0d99199f1381f20b46905034ffa1b7f28edbfb76fbaf295d03d) succeeds, but it goes to a different account. A repeated receipt describes the same 25 XLM, and an initiated refund has no matching payout.

**The buyer can substantiate 25 XLM. That leaves 15 XLM of the approval unpaid.** The support message asks for the missing installment or its transaction reference. A [second, independent order](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/complete) shows both installments reaching the right buyer and the outstanding amount falling to zero.

## How it works

- **Customer** — A wallet-signed purchase produces an opaque order ID. The customer can check it against the original receipt, confirm the intended recipient and review a screenshot locally.
- **Merchant** — The [refund queue](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/merchant) highlights unpaid cases, groups balances by asset and exports a masked list for follow-up. The merchant records one approval up to the purchase price and pays in installments. Each payout uses the original buyer and asset. Reusing an installment ID or exceeding the approval fails.
- **Payout operations** — [Check a retry](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/retry) against referenced Testnet payments before acting on a failure label. In the demo, the related instructions point to two different routing IDs at one wallet. [Compare two refund versions](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/main/docs/REVISIONS.md) to spot a revised amount or repeated notification. [Public operator research](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/main/docs/OPERATOR-EVIDENCE.md) documents why these cases arise. Pilot demand is unconfirmed.
- **Support** — The timeline explains every inclusion and exclusion. A printable report, masked JSON and a copyable message omit receipt images, raw OCR text and full identifiers. Full public proof requires a separate export.

## What is new and why Stellar matters

The same successful Soroban operation must produce both the order’s refund event and a matching Stellar Asset Contract transfer. The verifier also checks the stored installment, asset, parties, ledger and amount. An explorer link or screenshot can point to evidence, but neither can increase the total. Two equal payments with different valid installment IDs can count separately.

Stellar makes this check possible at the point of payment. Contract authorization binds the payer, the asset transfer and the order update in one atomic transaction. Funds move directly between accounts. Approval reserves no money and cannot force the merchant to pay. The browser and command line use the same verifier to reconstruct what happened from public ledger records.

## Built for this edition

A previous Mirage Lens project inspired the receipt review workflow. This independent repository adds a Rust Soroban contract, Stellar event and transaction decoding, customer and merchant tools, a local receipt reader and new Testnet evidence. Codex assisted development and testing. See the [source history and attribution](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/main/PROVENANCE.md).

The static client uses React, TypeScript, Vite, the Stellar JavaScript SDK, Varial and Tesseract.js. Optional QVAC VisionPsy2 review runs locally after consent. Rust host tests, Vitest and Playwright exercise the contract, reconciliation and browser flows.

## Evidence and limits

- [Deployed Testnet contract](https://stellar.expert/explorer/testnet/contract/CAS35GAJGNVMCLHMC6VJJRQ6L2YSKT54WQGCJDLRCITVYBLVSQ3RX63B) · [Recorded transactions and replay data](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/tree/main/evidence/testnet) · [Test results](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/main/docs/TEST-RESULTS.md)
- In the [Circle Testnet USDC replay](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/usdc), a buyer paid 3 USDC. Both 1 USDC installments count toward the 2 USDC approval. The verifier checks both trustlines and the issuer for each transfer.
- A [desktop Varial extension test](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/tree/main/evidence/varial) covered four signatures with disposable Testnet accounts. The buyer recovered the full 100 XLM purchase price in two payments of 25 and 75 XLM.
- [Automated checks on one Android phone](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/main/docs/PHONE.md#android-evidence) covered portrait and fullscreen landscape, touch input, local sample OCR and reopening the saved test file. Chrome rechecked four existing Testnet orders, including Circle USDC and Varial. The sample receipt exceeded the returned amount by 15 XLM, which the app flagged.
- [Try the fictional receipt](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/scan) with one click. The app compares transaction references against individual payouts and warns when two amounts are identical. Optional language and vision tools can misread a receipt. The [real scan measurements](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/main/docs/FIELD-VALIDATION.md) cover 361 retail receipts and 21 public Testnet transaction screenshots. The [synthetic status evaluation](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/main/docs/STATUS-EVALUATION.md) records both correct readings and mistakes. Only verified transfers contribute to the total.
- Only payments routed through this contract can be attributed to its orders. A public link cannot prove wallet ownership. When Testnet history expires, the dated replay remains available and current receipt verification may require review.

## Next steps

Use the [opt-in volunteer study](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/study) and [facilitator guide](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/main/submission/USABILITY.md) to test receipt review on physical phones and observe a support agent resolving a split refund using only the masked report. Measure time to identify the missing installment and whether the merchant can reproduce the result independently.
