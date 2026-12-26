# Wallet consent review · 26 December 2026

**Status** · Internal engineering review. An independent professional audit remains open. No external reviewer, certification, penetration test or production approval is claimed.

## What changed

| Boundary | Earlier behavior | Enforced behavior |
| --- | --- | --- |
| Form → transaction review | A review retained the caller's mutable intent. The UI disabled repeat clicks. | Snapshot the intent and its installment history before any asynchronous work. Keep the original unsigned envelope in memory. Consume the same review object once, even on cancellation or timeout. |
| Merchant queue → live order | Comparison checked totals, count, parties and asset. | Also compare purchase and approval ledgers and each ordered installment's ID, amount, running total and ledger. A mismatch requires a new review. |
| Balance response → preflight | Row selection depended on the returned lookup key. | Require the expected owner inside both decoded values and the exact Circle Testnet USDC asset inside the trustline. Reject repeated keys, unexpected rows and observations older than the prepared ledger. |
| Review → wallet → submit | Preflight checked spendable funds once. The wallet flow rechecked sequence, time, deployment and order. | Re-evaluate reserve, source funds, recipient room and needed trustlines before requesting approval and again after the signature returns. A newly present trustline blocks the reviewed open-line action. The signed transaction still has to match the original reviewed envelope. |
| Confirmation → active view | A lookup could finish after the view closed. | Discard the late response and keep the result unresolved. Never trigger a new send from polling. |

[Consent flow](../src/wallet/flow.ts) · [Account and trustline reads](../src/wallet/ledger.ts) · [Wallet UI](../src/wallet/Desk.tsx)

## Offline evidence

Run the following after installing locked dependencies.

```sh
npx vitest run tests/consent-review.test.ts tests/varial.test.ts --maxWorkers=1
```

The targeted run passed 17 checks. The 15 new tests use synthetic public account IDs, SDK ledger objects, an adapter that always declines requests and in-memory RPC responses. They assert zero fetches or submissions. The other two tests replay or reject previously archived [Varial evidence](../evidence/varial/README.md). No new signatures, account connections or transfers were made during this review. The broader [wallet tests](../tests/wallet.test.ts) also exercise approved transactions with local test keys.

## Remaining limits

The client trusts the installed extension, the fixed RPC service and the JavaScript running in the browser. Cross-account reads can span ledgers. A new balance check can require another review when a node lags, and state can still change between the last check and inclusion. The network and contract enforce settlement. A local review is scoped to one tab. Use the transaction hash to resolve a pending operation before starting another attempt.

## Handoff for an independent auditor

1. Record the exact Git revision, lockfiles, deployment manifest and executable digest. Rebuild in a separate clean workspace and compare the contract and static build outputs.
2. Review the [contract invariants](CONTRACT.md), [evidence verifier](ASSURANCE.md), wallet review, UI cancellation, submission recovery, dependency provenance and local receipt handling. Include the trust assumptions and a statement of reviewer independence.
3. Reproduce the offline suite. For a separate Testnet exercise, use reviewer-owned disposable accounts and verify the order, approval, each payout, its recipient and the net balances. Keep all signing secrets outside the repository.
4. Return the signed scope, findings, severity, affected revision, remedy, retest status and residual risks. Track the independent audit as open until the reviewer has actually delivered that report.
