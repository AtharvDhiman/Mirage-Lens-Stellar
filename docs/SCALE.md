# Local volume check for refund orders

The [Rust load test](../contracts/refund-lens/src/tests.rs) exercises the compiled release Wasm in the Soroban SDK host. It uses one host for native XLM and another for a synthetic USDC trustline setup. Both use the Stellar Asset Contract implementation. The test creates accounts and source-account authorizations locally. It submits no public transactions.

## Reproduce

Use the [pinned build tools](CONTRACT.md#rebuild-and-inspect) in the repository root. The standard suite and CI run a small version with four buyers and eight merchants per asset. This opens 64 orders and attempts 640 writes. The longer test is opt-in. On Linux or macOS, run the following command to build the contract, check Rust formatting, run the default suite and then run just the additional scale test.

```sh
npm run test:contracts -- --scale
```

In PowerShell on Windows with the isolated WSL build setup described in the contract guide, use the same option.

```powershell
npm.cmd run test:contracts -- --scale
```

The default test summary reports one ignored test. The next run must print `Reconciled 1,024 orders across two hosts, 10,240 attempted writes.` and a summary with one passing test. To run only that case after building the Wasm in a native Rust environment, use the exact test path.

```sh
cargo test --workspace --locked tests::scale::compiled_batches_reconcile_native_and_credit_orders -- --ignored --exact --nocapture
```

## Workload

Each host opens **512 orders** for the full matrix of 64 buyers and eight merchants. Every buyer purchases once from every merchant, reusing a nonce across different pairs. Each order has a distinct amount in integer atomic units. The test approves the orders in reverse order. It approves the full price for half, and 40% rounded down to atomic units for the rest. All orders receive a first installment before any receive a second. The two installment IDs repeat across all orders.

| Contract write requests | Per order | Across both assets |
| --- | ---: | ---: |
| Successful purchase, approval and two installments | 4 | 4,096 |
| Rejected purchase replay | 1 | 1,024 |
| Rejected approval from another merchant | 1 | 1,024 |
| Rejected approval replay | 1 | 1,024 |
| Rejected installment replays | 2 | 2,048 |
| Rejected overpayment by one atomic unit | 1 | 1,024 |
| **All write attempts** | **10** | **10,240** |

Balance checks and order and receipt reads are additional. Each successful purchase or installment moves funds, for 3,072 asset transfers. The test supplies the authorized transfer arguments as nested calls. It checks that another merchant cannot approve the order and that an overpayment leaves the first installment intact. A corrected second payment must then succeed with the same installment ID.

After each installment and its immediate replay attempt, the test compares the buyer and merchant balances with a separately calculated ledger. It verifies the stored parties, asset, amount, approval, paid total, installment count, ledger numbers and receipt. At each phase boundary it reconciles all 72 accounts and verifies conservation of the asset. After all payments it reads the first receipt and final total of every order again.

## Observed results

The local run on Windows with Ubuntu WSL used Soroban SDK 30.1.0 and Stellar CLI 30.1.0. The optimized 9,881-byte Wasm matched the [Testnet release digest](../deployments/testnet.json) `9e7b9aedbb1b982891b74216c9f717080e88f112cd96f2e8c1dea3fba1fe556f`. The 14 default tests completed in 1.58 seconds. The additional 1,024-order test passed in 65.24 seconds. Cargo reports these durations separately from compilation. They describe this local machine.

## Scope

The test runs sequentially with normal host budgets reset between cases and retained contract state within each asset run. It uses synthetic accounts and supplied authorization entries. It does not measure public Testnet throughput, wallet signatures, fee markets, inclusion latency, RPC limits or simultaneous submitted transactions. The [four public orders](../README.md) provide separate live evidence at a much smaller volume.
