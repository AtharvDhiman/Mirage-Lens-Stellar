# How Mirage Lens checks a refund

A customer checks a merchant's promise against payments to the original wallet. A merchant can approve and pay in installments. A support agent can replay or recheck public evidence without a wallet. The static React app and [read-only CLI](../scripts/verify.ts) share the [ledger reader](../src/chain.ts) and [verifier](../src/verify.ts). There is no case database or application server.

```mermaid
sequenceDiagram
    participant B as Buyer
    participant M as Merchant
    participant L as Refund Lens
    participant S as Stellar Asset Contract
    participant V as Verifier
    participant R as Testnet RPC
    B->>L: Sign purchase
    L->>S: Transfer buyer to merchant
    M->>L: Approve once, without transferring funds
    loop Each authorized installment
        M->>L: Submit payout with unique ID
        L->>S: Transfer merchant to original buyer
        L->>L: Commit receipt, total and event atomically
    end
    V->>R: Check network, executable, order and receipts
    V->>R: Find events and fetch successful transactions
    V->>R: Read state again to detect changes
    V->>V: Match movements, deduplicate and reconcile
```

## What a result means

The result applies to one order through the configured [contract](CONTRACT.md). Compare the order ID and full buyer address with an independent purchase record before attributing it to yourself. The recipient check runs locally. A match cannot establish control of the wallet, delivery of goods or the absence of payments elsewhere. Approval reserves no money.

The reader pins the Testnet passphrase, RPC endpoint, contract ID and expected Wasm digest from code and [deployment metadata](../deployments/testnet.json). Deployment also checks the uploaded and retrieved code bytes. Live reads assume the published build, browser and RPC faithfully report ledger data. The verifier does not independently validate Stellar consensus.

| Risk | Response |
| --- | --- |
| Forged screenshot or copied transaction | Local claims never enter the sum. Recompute the transaction hash and check successful single-operation XDR, v4 metadata, invocation, contract event and stored receipt. |
| Wrong wallet, token or order | Match full parties, order, installment, amount, ledger and cumulative total. Require a unique same-operation SAC transfer with the native or exact Circle asset topic. Direct payments remain unlinked. |
| Duplicate or stale evidence | Deduplicate by network, hash, operation and event position, then by installment within the matched order. Recheck state. Conflicts withhold a conclusion. |
| Misleading signature request | The [wallet flow](WALLET.md) reviews intent, account, authorization tree and network. The contract fixes the refund recipient and caps payments. A compromised wallet or client remains a risk. |

Amounts use seven-decimal integer units. Fees stay separate. A definitive remainder requires a positive approved amount, matching purchase and approval receipts, and a complete installment history that sums to the contract's paid total.

## Retention and replay

Live discovery searches recorded ledgers, limited to five pages of 40 events per ledger and 48 distinct transaction references per lookup. RPC history can expire before persistent storage. Missing receipts leave contract-reported and independently checked amounts separate. Missing state, timeouts or a reset cannot establish zero paid. See [rent and recovery](CONTRACT.md#rent-archival-and-recovery).

If an installment entry is missing, the verifier preserves the contract totals and the independently checked prefix. It withholds a definitive returned or outstanding amount. Wallet actions still require complete storage records.

Replay uses four dated XLM snapshots and three Circle USDC snapshots across three orders. Browser JSON import accepts either published v1 capture, up to 1,500,000 bytes and 40 transactions. The parser checks deployment identity and a pinned SHA-256 over reserialized JSON. Replay recomputes from the matching bundled XDR. This detects changes relative to the trusted release. It cannot authenticate a compromised release or establish current state. Live reference exports are lookup aids, outside this import format.

## Privacy

[Receipt review](OCR.md) keeps images, crops and edits in memory until cleared or the view closes. Optional model downloads disclose network metadata to the asset host. Explicit verification sends public chain references to RPC. Wallet actions also send transaction data. On-chain addresses and amounts are public.

The [support pack](../src/pack.ts) includes shortened references and amounts. Disable browser print headers and footers to keep the page URL out of a PDF. Even masked amounts and times may identify a case. Full proof exports and receipt links allow public correlation. The app never sends a support message.

For XLM, the verifier also decodes the account balances immediately before and after the operation. Sender and recipient deltas must match the token transfer exactly. Network fees occur outside these deltas. For Circle USDC, the issuer, asset contract, operation transfer and both trustline balance changes must agree. The separate [Varial archive](../evidence/varial/) contains a fourth order and has its own signature and balance checker.

## Classic payout review

[Ticket review](../src/settlement/Settlement.tsx) and the [CLI](../scripts/settlement.ts) share a strict CSV reader and an integer-only review function. The independent ticket file supplies the expected accounts, issuer and amount. A separate payout manifest links a ticket to one or more operation IDs. Each full ID remains text, including in the optional history exclusions. The masked report refers back to physical CSV line numbers and preserves amounts.

On explicit lookup the [Horizon client](../src/settlement/rail.ts) checks the Testnet passphrase and retrieves the specified operations with their joined transactions. It recomputes the transaction hash from the envelope, maps the ID to an operation slot, and checks operation and result data. Horizon supplies the inclusion and execution information. This check cannot establish consensus independently, authenticate the manifest or show who owns an account. Unsupported or missing evidence leaves the ticket unresolved.

The batch check sends only operation IDs to Horizon. The optional discovery tool instead sends one transaction hash to enumerate candidate payments. Both disclose the requester’s IP to the service. Files are processed in memory. A repeated operation blocks all of its allocations in the supplied batch. Optional `PRIOR` rows reserve operations already claimed in an earlier batch without looking up those rows. There is no automatic assignment, persistence, signing, help desk mutation or credit toward a Mirage contract order.

## Reading payment exports without operation IDs

The [SDP pilot](SDP.md) is a separate path from ticket import. [CSV projection](../src/settlement/sdpInput.ts) drops optional personal fields. The app compares records against candidate operations by public transaction hash, independently supplied sender, full destination, asset with issuer and amount. [Cross-row checks](../src/settlement/sdp.ts) withhold ambiguous assignments and reject reused references. A shortfall or an extra candidate affects the whole group. A [fee sponsor](FEE-BUMP.md) cannot replace the source of the payment. A muxed recipient cannot be reduced to its base account.

The optional operator form uses a small set of predefined fields. The browser can export a response locally or prepare a public comment for inspection. There is no submission request. Summary counts are based on voluntary files, without identity verification.

## Additional cross-checks

- The [execution check](VERIFICATION.md) binds each successful host invocation to its ordered events and return value. The ledger reader checks installment IDs, ledgers and running totals before exposing an order to the wallet.
- [Local status review](STATUS-EVALUATION.md) uses an optional worker. The small classifier and VisionPsy2 have separate activation controls. No classification changes a payment. The scanner never looks up an OCR-derived hash on the network.
- The [merchant queue](WALLET.md) separates archived examples from session reads. It aggregates remaining approvals by asset for the selected rows. A masked CSV omits buyer addresses and installment IDs. Observation times and amounts remain linkable.
