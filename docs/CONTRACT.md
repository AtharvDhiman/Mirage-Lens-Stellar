# Refund Lens v1 on Stellar Testnet

The contract routes a purchase and each payout directly through a Stellar Asset Contract (SAC). It has no administrator, upgrade function, escrow, withdrawal or arbitrary call route. Approval records a merchant's promise. A later payment still needs a merchant signature, spendable funds and a valid receiving account.

## Rebuild and inspect

Install a C linker, Rustup, Node.js, npm and [Stellar CLI 30.1.0](https://github.com/stellar/stellar-cli/releases/tag/v30.1.0) from its official release. Run from the repository root.

```sh
npm run build:contract
npm run test:contracts
```

The wrapper runs `stellar contract build --locked`, prints SHA-256 of `target/wasm32v1-none/release/refund_lens.wasm` and, in test mode, checks Rust formatting and runs `cargo test --workspace --locked`. Build before invoking Cargo tests directly. The tests load those release bytes into an isolated host. Rust 1.100.1, Soroban SDK 30.1.0 and both manifests are pinned. The CLI optimizes the wasm32v1-none release by default. A direct Cargo-only build is unsupported. Deploy these exact bytes without a further optimization pass. On Windows, either use a native Rust toolchain with MSVC or run the commands inside a Linux checkout on WSL. For a private local Ubuntu compiler cache, the wrapper also recognizes an ignored `.local/rust-location` containing the absolute path of a user-owned, mode 700 `mktemp -d /var/tmp/lens-rust.XXXXXXXX` directory with the CLI binary in `.local/cargo/bin` and isolated Rustup and Cargo homes in its `.local` subdirectory. This optional path is unnecessary for CI or native builds.

Check the contract's instance ledger entry and require its Wasm executable to match this digest. Hash the downloaded contract code bytes too. Inspect the deployment transaction for a direct Wasm executable and match the instance ID. Review the source and compiler inputs before trusting a deployment. A matching current executable alone cannot establish every historical state transition. See [Stellar's deployment verification guide](https://developers.stellar.org/docs/build/guides/conventions/verify-deployed-contract).

## Invocation interface

All IDs are fixed 32-byte values. Use 64 hex digits for human display and `ScVal` bytes for transport. Values are signed `i128` in atomic units, with 10,000,000 per asset. The allowed positive range ends at 9,223,372,036,854,775,807 atomic units for classic accounts. Decimals must be converted exactly. The client's transaction source pays fees separately.

| Method | Signer | Effect |
| --- | --- | --- |
| `buy(buyer: Address, merchant: Address, nonce: BytesN<32>, asset: Address, amount: i128) -> BytesN<32>` | Buyer | Sends the purchase to the merchant. Returns the order ID. |
| `approve_refund(id: BytesN<32>, total: i128)` | Stored merchant | Records a positive amount up to the purchase price once. Moves no funds. |
| `pay_part(id: BytesN<32>, part: BytesN<32>, amount: i128)` | Stored merchant | Returns exactly this amount to the stored buyer via the stored asset. |
| `get_order(id: BytesN<32>) -> Order` | Public read | Returns current terms and cumulative totals. |
| `get_installment(id: BytesN<32>, index: u32) -> Installment` | Public read | Returns one receipt by zero-based index. |
| `maintain(id: BytesN<32>, index: u32)` | Any fee payer | Renews an order, instance, code and a single installment with its duplicate guard. |

The code checks the SHA-256 network ID of `Test SDF Network ; September 2015`. The buyer and merchant must be distinct ordinary, existing G accounts. It excludes the Circle Testnet issuer as a party. The only allowed assets are the Testnet SACs below.

| Asset | Identity | Contract |
| --- | --- | --- |
| XLM | Native | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |
| USDC | `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |

Generate a random, nonzero nonce before purchase and a random, nonzero part ID before each new payout. Keep the same ID on retries. The SHA-256 order key uses the canonical XDR serialization of an `ScVal` vector containing the symbol `lens_v1`, buyer address, merchant address and nonce bytes, in that order. Changing the purchase amount or asset cannot open another purchase under that key. One part ID may be used on a separate order. The contract checks the latest paid total on every invocation. Installment 32 must finish the refund. A failed transfer aborts the Soroban invocation and never consumes a successful installment slot.

## Public persistent ledger data

The contract stores no receipt pixels, OCR text, contact details or invoice numbers. Addresses, amounts, nonce, payment references and transaction history are public. Avoid encoding personal information in opaque IDs.

| Key encoded as an XDR vector | Value |
| --- | --- |
| `[Symbol("Order"), id]` | Map of `buyer, merchant, asset` addresses, `amount, approved, paid` i128, `count, ledger, approval_ledger` u32. Zero approval and approval ledger indicate no promise yet. |
| `[Symbol("Part"), id, index]` | Map of `id` installment bytes, `amount, paid` i128 and `ledger` u32. Here paid is the cumulative total immediately after this payment. |
| `[Symbol("Used"), id, part]` | Original u32 index, including zero for the first receipt. |

### Contract events

Each successful money-path call emits one typed application event. Topics are the lower-case symbol `purchase`, `approval` or `refund`, followed by order bytes. The data is a map keyed by symbols. It includes `buyer`, `merchant`, `asset`, action `amount`, cumulative `approved`, cumulative `paid` and `part` bytes. The part is 32 zero bytes for a purchase or approval. An approval has no transfer. To verify a purchase or refund match the corresponding SAC transfer within the same successful invocation, then compare the stored receipt. The network supplies the transaction hash and ledger. The contract never accepts a claimed hash or an uploaded receipt.

### Failure codes

| Code | Reason | Code | Reason |
| --- | --- | --- | --- |
| 1 | Invalid party | 8 | Duplicate installment |
| 2 | Asset outside allowlist | 9 | Payment would exceed approval |
| 3 | Invalid amount | 10 | Already complete |
| 4 | Duplicate order | 11 | All-zero ID |
| 5 | Order unavailable | 12 | Final slot must close |
| 6 | Already approved | 13 | Missing receipt or guard |
| 7 | No approval | 14 | Wrong network |

Host authorization, resource and SAC failures are separate. Inspect their diagnostic origin before interpreting a numeric code.

## Rent, archival and recovery

Writes extend the order, contract instance and code when their remaining lifetime is below 300,000 ledgers, targeting 1,000,000 ledgers subject to the network cap. A successful payout extends the new receipt and guard as well. Earlier receipts keep their own expiration. Public reads do not renew rent.

Monitor the live-until sequence of the instance, code, order, receipts and guards. Before expiry, explicitly simulate, review, sign and submit `maintain` for each index from 0 through count minus one. Use index 0 for an order without payouts. This is a bounded fee-paying action. It cannot alter balances or reset approval. No unattended keeper is provided.

After archival, simulate maintenance on the original instance. Current Soroban simulation can include persistent-entry restoration in the transaction footprint. Inspect the restoration fees. If a separate restore is required, submit the returned restore footprint first, wait for confirmation and resimulate. Recheck the original deployment hash, ledger entries, count, installment IDs, cumulative totals and guards before retrying a payment. A failed lookup is inconclusive. The host restores persistent entries or aborts access, preserving replay protection. If Testnet resets and the deployment disappears, label the old evidence historical and publish a new deployment and separate sample manifest. Never carry a paid balance into a new contract or treat an unavailable order as a zero-paid order.

The host tests advance the ledger across renewal and archival boundaries. Local synthetic trustlines use the protocol SAC implementation, including its authorization and balance checks. The [funded Circle USDC order](../evidence/testnet/README.md#circle-testnet-usdc) was checked separately on Testnet. Restoration was exercised in the host tests only.

See [Stellar authorization](https://developers.stellar.org/docs/learn/fundamentals/contract-development/authorization) and [keeping data alive](https://developers.stellar.org/docs/build/guides/archival/keep-data-alive).
