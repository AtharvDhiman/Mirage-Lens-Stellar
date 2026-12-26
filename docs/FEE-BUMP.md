# Reviewing fee-sponsored payments

A support team may see a payment made by one account and a fee paid by another. Stellar's [fee-bump guide](https://developers.stellar.org/docs/build/guides/transactions/fee-bump-transactions) explains how a sponsor wraps a signed transaction. Two wrappers for one inner transaction can have different hashes. The [Stellar Disbursement Platform reconciliation change](https://github.com/stellar/stellar-disbursement-platform-backend/pull/1234) illustrates why a payout system may need to recover the final on-ledger reference.

## Get the right reference

Use the **confirmed outer transaction hash** and exact operation ID on Stellar Testnet. If your records only contain the original inner hash, first use [Horizon transaction lookup](https://developers.stellar.org/docs/data/apis/horizon/api-reference/retrieve-a-transaction) to locate the confirmed wrapper. Compare the returned inner hash with your original reference, then obtain the landed outer hash and the operation ID assigned by your payout team. Both Mirage discovery and batch import require the landed hash. A missing result is a reason to investigate. It cannot justify resending funds.

Use the actual payment source in the ticket file. An explicit operation source takes precedence over the inner transaction source. The sponsor's network fee is separate from the payout amount. A matching transfer cannot establish which ticket was authorized.

## How a payment qualifies

The [Testnet payment reader](../src/settlement/rail.ts) checks the signed envelope's Testnet hash against Horizon's transaction ID, hash and fee-bump hash. It compares the fee source with the reported fee account. The decoded inner transaction must agree with the reported inner hash and maximum fee. The outer result must report inner success, contain the same inner hash and carry a successful inner result. The selected payment must have a successful result at its exact operation slot. Standard source, recipient, asset, amount and ledger checks still apply.

If otherwise valid rows in one batch show the same inner transaction under different wrappers or positions, all conflicting wrappers are excluded. Distinct operations within one confirmed wrapper can still support different tickets. The reader relies on Horizon for inclusion and execution records. It does not validate consensus, independently authenticate signatures, or find unlisted transfers. A [muxed destination](https://developers.stellar.org/docs/build/guides/transactions/pooled-accounts-muxed-accounts-memos) requires the exact M address, base account and routing ID to agree. A plain G address cannot stand in for it. Muxed sources and path payments remain outside this workflow.

The [sponsored replay](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/pilot/pooled) uses [three 1 XLM transfers](https://stellar.expert/explorer/testnet/tx/96993c5721065099e1ddfd1e36793c865d2713a45a9e4578c50bd3dee2b8e81e) at ledger 6,455,924. A separate disposable Testnet sponsor paid 400 stroops for the transaction. The recipient account received 3 XLM. Records 2 and 3 designate routing IDs 41 and 42. Record 4 designates the plain account. The extra claim for ID 43 in the fictional [export](../evidence/settlement/sdp-pooled.csv) has no matching payment. [Public Horizon capture](../evidence/settlement/pooled.json).

Run `npx vitest run tests/rail.test.ts`. The fee-bump cases use synthetic envelopes and result records built locally around the public sample. No fee sponsorship or real payment is requested.
