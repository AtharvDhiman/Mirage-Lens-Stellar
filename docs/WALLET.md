# Paying and refunding on Stellar Testnet

The examples, proof lookup and merchant order inspection require no wallet. Use a dedicated **Testnet** account and the desktop Varial extension (formerly Freighter) to create transactions. Never enter a secret in this app. The [Stellar integration guide](https://developers.stellar.org/docs/build/guides/freighter/integrate-freighter-react) describes the extension. This client uses the [Varial SDK](https://www.npmjs.com/package/@stellar/varial-sdk) pinned in the lockfile.

## Customer

1. Under **Customer**, enter the merchant’s entire G address, a positive amount with up to seven decimal places and the asset. Use two distinct funded G accounts. The client generates a 32-byte purchase nonce.
2. Connect Varial and choose **Review purchase**. Verify the full merchant address independently. Compare asset, issuer, amount, contract, order ID, maximum fee and network before requesting the signature.
3. Sign only if Varial shows the intended Testnet action. Save the resulting order link and transaction hash. Anyone with the link can look up amounts and parties. It contains only the public order ID.

## Merchant

Use **Load order** with a 64-digit hexadecimal ID or **Find recent** to page through this deployment’s contract events. Searches use 8,000-ledger windows and 12 events per page. Connected searches filter for the wallet’s merchant address. Each distinct ID requires a separate current order read. **More events** follows a cursor or moves into an older retained window. A missing event may have aged out. After the first successful read, switch between **This tab** and **Examples**. Each order appears once per view. The tab keeps the latest read in memory and can include multiple merchants. A reload clears the session.

**Unpaid** shows approved refunds with a positive remainder. **Due** is the approved total minus payouts recorded by the contract, in the original asset. It excludes unapproved purchases. Inconsistent records appear first under **Needs review** and are excluded from totals. These figures cover the current filter only. They can go stale and do not measure wallet balances. Check the observation time, refresh the order and inspect its transfer proof before following up.

**Settled** lists orders where the merchant has paid the approved amount. **Approval paid** means the approval covered part of the purchase price, such as 2 of 3 USDC. **Fully refunded** means the buyer recovered the entire purchase price, such as 100 of 100 XLM in the Varial example. The masked CSV keeps the existing `Refunded` status for both. Compare **Purchased** and **Contract paid** to distinguish them.

The four archived orders include the Varial run and the Circle USDC purchase. Their totals are 180 XLM approved, 165 XLM paid and 15 XLM due, plus 2 USDC approved and paid. **Masked CSV** exports the displayed rows locally with UTC observation times, truncated order IDs and merchant addresses. It omits buyers and installment IDs and leaves the due field empty for unapproved purchases. It is unavailable while inconsistent records are in view. Treat the file as sensitive because amounts and timestamps can still identify public orders.

Refresh a replay before reviewing any payment. Only the recorded merchant can approve a refund once, up to the original price. Approval records a promise and transfers nothing. For a payout, check the original buyer, token and approved remainder. Choose **Fill remaining** to close a refund. The final allowed slot, installment 32, must close the order. The contract chooses the destination and asset.

## Reserves and USDC

The fixed RPC supplies the latest ledger header, account state and Circle trustlines. The client computes the XLM reserve from the live base reserve, subentries, sponsorships and sponsored entries. It subtracts selling liabilities and checks the recipient’s buying liabilities. For USDC, both parties need an authorized trustline and the recipient needs room below its limit. Network fees remain in XLM. See [Stellar account balances and liabilities](https://developers.stellar.org/docs/learn/fundamentals/stellar-data-structures/accounts).

If a line is absent, **Review trustline** proposes a separate classic change-trust transaction for Circle Testnet USDC up to the classic account limit. It needs a separate signature, one additional base reserve and a network fee. It cannot credit funds, authorize a restricted line or change an existing line. Only the issuer in `src/chain.ts` is accepted. There is no ticker-based fallback.

## Signing and recovery

Both wallet and RPC passphrases must match Stellar Testnet. The application rechecks the account and sequence before and after signing, verifies the configured contract, compares the source-account authorization tree including any token movement, and accepts one Ed25519 signature over exactly the reviewed transaction. Contract actions are simulated. The classic trustline action has a separate reserve preflight. Transaction review expires after three minutes. A changed sequence or order requires a new review.

A submission acknowledgement is provisional. The client tracks the locally computed transaction hash, polls for its result and requests fresh state after confirmation. A timeout keeps the operation unresolved. Keep the tab open, preserve the order, installment and hash, and recheck the same transaction before another attempt. A duplicate installment ID cannot pay twice. On reload, in-memory order lists and retry keys are lost. Check the saved hash and order independently before starting any new payment. Avoid concurrent submissions from other tabs. No signer, password, private key or account log is stored.

## Validation scope

`npx vitest run tests/wallet.test.ts` uses isolated account pairs, SDK-generated transaction envelopes and RPC test doubles. `npx playwright test tests/wallet.spec.ts` runs the actual browser wallet library with simulated extension messages. These tests do not exercise an installed extension or send transactions. The separate Testnet deployment and evidence commands use dedicated throwaway accounts independently of this UI.

### Signed desktop extension exercise

On 24 December 2026 two isolated Testnet profiles used Varial 5.55.0 in Chromium. The buyer signed a 100 XLM purchase. The merchant signed the 100 XLM approval and payouts of 25 and 75 XLM. Four confirmed transactions left zero due. The disposable profiles were removed. The [public evidence](../evidence/varial/README.md) includes transaction links and reproducible account-signature checks. Signatures show which accounts authorized the transactions. Extension use was observed during the test.

Run `npm run verify:varial` offline or `npm run verify:varial -- --live` to query Testnet. The separate [Circle Testnet USDC settlement](../evidence/testnet/README.md#circle-testnet-usdc) used the SDK with dedicated project accounts.

### Unsigned live exercise

Run `npx tsx tests/wallet-live.ts` after a locked install. This uses the seeded public account identities with a wallet test double and the real Testnet RPC. It checks the deployed Wasm identity, latest reserve and fee, account balances and liabilities, simulated authorization tree and the derived order ID. The adapter throws if asked to connect or sign. The script has no submission step.

On 24 December 2026 UTC, the purchase preparation succeeded at ledger 6414909 with a fee ceiling of 0.0475901 XLM. The closing payout preparation succeeded at ledger 6414910 with a ceiling of 0.0439547 XLM. These were unsigned simulations. The partial order remained open. Fees vary with network and storage conditions.
