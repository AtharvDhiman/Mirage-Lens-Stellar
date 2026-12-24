# Public Testnet evidence · 24 December 2026

Network `Test SDF Network ; September 2015`. [Contract CAS35GAJGNVMCLHMC6VJJRQ6L2YSKT54WQGCJDLRCITVYBLVSQ3RX63B](https://stellar.expert/explorer/testnet/contract/CAS35GAJGNVMCLHMC6VJJRQ6L2YSKT54WQGCJDLRCITVYBLVSQ3RX63B).

The optimized Wasm SHA-256 is `9e7b9aedbb1b982891b74216c9f717080e88f112cd96f2e8c1dea3fba1fe556f`. The instance executable and downloaded code bytes matched at 2026-12-24T07:40:42.353Z. The [source change](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/commit/0118a6591682f8544e5eaf21a1ddd215901dac1b) and [build commit](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/commit/387b356553299362202b8be5ca7ed3b3e362dc49) are distinct. [Deployment metadata](../../deployments/testnet.json) includes the locked SDK, CLI and compiler versions.

| Action | Ledger | UTC | Transaction |
| --- | ---: | --- | --- |
| Upload Wasm | 6414875 | 07:40:34 | [808897c2ece0072c113efae48696e4623bac69f0652d9da2a4c0d4bf9305676a](https://stellar.expert/explorer/testnet/tx/808897c2ece0072c113efae48696e4623bac69f0652d9da2a4c0d4bf9305676a) |
| Instantiate | 6414876 | 07:40:39 | [2832b3a9b95b5c7bd7bd77514fcd73725f6d54d8ef1a7c9e5f8f345b4dbf2ffb](https://stellar.expert/explorer/testnet/tx/2832b3a9b95b5c7bd7bd77514fcd73725f6d54d8ef1a7c9e5f8f345b4dbf2ffb) |
| Partial · buy 100 | 6414883 | 07:41:14 | [7d0d78861b053cfc3ece192c8074bf638ce52d688dbfeee15b13c4c45877ca97](https://stellar.expert/explorer/testnet/tx/7d0d78861b053cfc3ece192c8074bf638ce52d688dbfeee15b13c4c45877ca97) |
| Partial · approve 40 | 6414891 | 07:41:54 | [98dea62cf57ce3705206908083c5d9e2344c8374948a0c32790f4f80eed9a00b](https://stellar.expert/explorer/testnet/tx/98dea62cf57ce3705206908083c5d9e2344c8374948a0c32790f4f80eed9a00b) |
| Partial · pay 25 | 6414892 | 07:41:59 | [3d672fd7584b101edf0bd86bd5c312aa594acc8e49ce960f1307fc4cf94cb409](https://stellar.expert/explorer/testnet/tx/3d672fd7584b101edf0bd86bd5c312aa594acc8e49ce960f1307fc4cf94cb409) |
| Unrelated · 15 to another wallet | 6414895 | 07:42:14 | [ea3b2a050256a0d99199f1381f20b46905034ffa1b7f28edbfb76fbaf295d03d](https://stellar.expert/explorer/testnet/tx/ea3b2a050256a0d99199f1381f20b46905034ffa1b7f28edbfb76fbaf295d03d) |
| Complete · buy 100 | 6414897 | 07:42:24 | [b3f0b298aca9a86603f641c2b8dbb4c241db146be45c2eb141dd3a8ac5eebae1](https://stellar.expert/explorer/testnet/tx/b3f0b298aca9a86603f641c2b8dbb4c241db146be45c2eb141dd3a8ac5eebae1) |
| Complete · approve 40 | 6414898 | 07:42:29 | [163df842dc9b11486eed8db2d27e65e706bc44c0f788cc09735172bc39383da6](https://stellar.expert/explorer/testnet/tx/163df842dc9b11486eed8db2d27e65e706bc44c0f788cc09735172bc39383da6) |
| Complete · pay 25 | 6414899 | 07:42:34 | [13b67074d82a374a1646b932f550a11af36e44666a05efa7f5a822075d078601](https://stellar.expert/explorer/testnet/tx/13b67074d82a374a1646b932f550a11af36e44666a05efa7f5a822075d078601) |
| Complete · pay 15 | 6414900 | 07:42:39 | [e13f486cc9fce399d1e4e75f316f819ce610a36f6a2c2323abde127d7a68dd1e](https://stellar.expert/explorer/testnet/tx/e13f486cc9fce399d1e4e75f316f819ce610a36f6a2c2323abde127d7a68dd1e) |
| Buyer USDC trustline | 6414755 | 07:30:34 | [78c3481b6ae8523b375e95a3725d0a10b26e2253f61a37a175812e1722803bd4](https://stellar.expert/explorer/testnet/tx/78c3481b6ae8523b375e95a3725d0a10b26e2253f61a37a175812e1722803bd4) |
| Merchant USDC trustline | 6414756 | 07:30:39 | [8e4fa6c33eca9b57110ab5fd8b08e0e533868cb8f7df552d1954b85a3b4d672a](https://stellar.expert/explorer/testnet/tx/8e4fa6c33eca9b57110ab5fd8b08e0e533868cb8f7df552d1954b85a3b4d672a) |

## Reproduce

Install with `npm ci`. Run `npm run verify:testnet` for live, read-only verification. Use `npm run verify:testnet -- --replay` to recompute all four captures without RPC. For a single order, supply its ID followed by optional transaction hashes. A single transaction can also identify the order.

```sh
npm run verify:testnet -- 7578e84eaf0984e6085752908195fec4fdb62c0ed9208d41088199e104316bea ea3b2a050256a0d99199f1381f20b46905034ffa1b7f28edbfb76fbaf295d03d
npm run verify:testnet -- 1a1f762d771d5a76d2e565aeae5d55de2c014984f62adc47f071004aeac2618a
npm run verify:testnet -- --hash 3d672fd7584b101edf0bd86bd5c312aa594acc8e49ce960f1307fc4cf94cb409
```

The independent run observed the partial order at ledger 6414903 and the completed order at 6414904 on 24 December 2026, 07:42:59–07:43:04 UTC. The first buyer paid 100 and received 25, for a net change of −75 XLM before fees. The second purchase of 100 received 25 and 15, net −60. The unrelated 15 did not go to the buyer. Each purchase used a different nonce. The merchant authorized each outgoing payment. A second view of the first receipt contributes nothing. Simulations for duplicate ID and overpayment returned errors 8 and 9 at ledger 6414895. State stayed at 25. These rejections have no submitted hash.

| Order state snapshot | Observation UTC | Ledger | Returned | Remaining |
| --- | --- | ---: | ---: | ---: |
| Partial | 2026-12-24T07:42:01.165Z | 6414892 | 25 | 15 |
| Second · approval | 2026-12-24T07:42:30.301Z | 6414898 | 0 | 40 |
| Second · first part | 2026-12-24T07:42:36.277Z | 6414899 | 25 | 15 |
| Second · final | 2026-12-24T07:42:42.288Z | 6414900 | 40 | 0 |

The partial snapshot predates the separate wrong-wallet transfer. It is attached as supplemental evidence. The initiated and 40 XLM claims are synthetic. Both USDC trustlines were created, but no USDC purchase is claimed.

[Transaction index](manifest.json) · [Sanitized replay](bundle.json) · [Deployment XDR](deployment.json) · [Trustline XDR](trustlines.json). The bundle digest is SHA-256 over UTF-8 JSON.stringify of the parsed object, using published property order. The app accepts only the published version and digest. This guards against changes relative to the trusted build. Captured XDR is a record of a past observation. The RPC is the live trust boundary. History may expire before persistent entries. Missing history, reset or archival is inconclusive. CLI statuses are 0 for success, 1 for invalid data or lookup error, and 2 for incomplete results. See [recovery](../../docs/RELEASE.md).
