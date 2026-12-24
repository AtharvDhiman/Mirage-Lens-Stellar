# Varial extension run · 24 December 2026

A buyer paid **100 test XLM** through the [deployed contract](https://stellar.expert/explorer/testnet/contract/CAS35GAJGNVMCLHMC6VJJRQ6L2YSKT54WQGCJDLRCITVYBLVSQ3RX63B). The merchant approved 100 XLM and returned **25 + 75 XLM** to the same buyer, leaving **0 XLM outstanding**. This separate order used the Varial desktop extension. The [two seeded examples](../testnet/) each have a 40 XLM approval.

[Open this order in Mirage Lens](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/verify/4819d36447ca632de6fbaa312c14a7e2ebbe8b1893f68f1bdc4a96447bc4d18c) and select **Check on Testnet**. Its public order ID is `4819d36447ca632de6fbaa312c14a7e2ebbe8b1893f68f1bdc4a96447bc4d18c`.

| UTC | Action and transaction | Ledger | Returned so far | Fee paid in XLM |
| --- | --- | ---: | ---: | ---: |
| 15:45:14 | [Buyer purchased for 100 XLM](https://stellar.expert/explorer/testnet/tx/ed694104af457c87e5f393b273e8cf4e640a41dea97c64ac6619b2472fc0b989) | 6420691 | 0 XLM | 0.0410857 |
| 15:45:49 | [Merchant approved 100 XLM](https://stellar.expert/explorer/testnet/tx/5771e00fcaa3c73306a85ad73e9e177d683bdabd8a4472533d25da558dd85e70) | 6420698 | 0 XLM | 0.000492 |
| 15:46:19 | [First payout of 25 XLM](https://stellar.expert/explorer/testnet/tx/dfed193b6ea2c37a169126efbf916a4035cdcf01f65580043d9df20cad1af158) | 6420704 | 25 XLM | 0.037963 |
| 15:46:59 | [Closing payout of 75 XLM](https://stellar.expert/explorer/testnet/tx/e3e62fa15ed6fcf15ae008f9257a08ec1ca60041a90bd46ac52ed9fa325f0713) | 6420712 | 100 XLM | 0.037963 |

Approval moved no funds. The four transactions cost 0.1175037 XLM in network fees, excluded from the refund. Across the four transactions, the buyer’s net balance change was −0.0410857 XLM and the merchant’s was −0.076418 XLM.

## Reproduce the check

From the repository root after `npm ci`, run the first command for an offline replay. The second requests fresh public Testnet data. Neither command signs or submits a transaction.

```sh
npx tsx scripts/verify-varial.ts
npx tsx scripts/verify-varial.ts --live
```

The original read-back at 15:47:19 UTC observed ledger 6420714. The [archive](archive.json) was captured separately at 16:24:15 UTC with order state at ledger 6421158. It contains a contract instance, three public ledger entries and four signed transaction envelopes with results and operation metadata. The [manifest](manifest.json) records the expected public parties, hashes, amounts, installment IDs and SHA-256 of the parsed archive serialized with `JSON.stringify`.

The [verifier](../../scripts/verify-varial.ts) checks signatures, transaction hashes, the configured Wasm identity, order records, invocation arguments, events, native asset movement and account balance changes. Live mode discovers the transactions through contract events. It exits unsuccessfully on missing or inconsistent history. After an RPC retention cutoff or Testnet reset, the archive can still reproduce the historical calculation. Its digest detects changes relative to this repository. It cannot establish current chain state.

Signatures establish account authorization. The extension used is a test observation and cannot be inferred from ledger data alone. No private keys, browser profiles or wallet logs are included.
