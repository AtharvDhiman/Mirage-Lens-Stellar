# Deployment and recovery

## Reviewer

Run `npm ci`, then `npm run demo`. No private inputs are used. The production preview is on port 4173 under /Mirage-Lens-Stellar/. For the network-free path, install the locked packages and build while online, then open **Lens** in the preview and select **Partial case** or **Completed case**. Do not open index.html with a file URL.

Use `npm run verify:testnet` for the public manifest. A missing receipt, unavailable address, changed ledger state or RPC timeout requires review. Check the dated snapshots and retain the order ID. Retry the same query later. Never infer that an absent receipt indicates a rejected transfer.

## Build and verify

Run `npm run doctor` to see the public settings and PATH tools. Rust is optional for reviewers. Install [Stellar CLI 30.1.0](https://github.com/stellar/stellar-cli/releases/tag/v30.1.0), Rustup, a C linker and the platform build tools before using `npm run build:contract` and `npm run test:contracts`. The CLI builds the pinned wasm32v1-none artifact. Compare its SHA-256 with deployments/testnet.json. The default release workflow checks this hash and runs the compiled module. The WSL cache route is explained in [CONTRACT.md](CONTRACT.md).

Run `npx playwright install chromium webkit` after npm ci. Linux runners also need `--with-deps`. Run `npm run check:release` with the preview port available. It runs web, contract, browser and read-only Testnet checks and records outcomes under .local. No deployment happens in this command. Use `npm run test:ocr` with a running preview for the extra benchmark. Set LENS_URL to the Pages base including the final slash and LENS_LIVE to 1 to run the live browser suite with `npm run test:e2e`. Use a new browser context. Never point this test suite at a personal browser profile.

## Explicit Testnet operations

Use only this edition's trusted source and reviewed build. Run one seed process at a time. With the published configuration, `npm run deploy:testnet` validates the existing instance and `npm run seed:testnet` leaves the published evidence intact. Both are safe to repeat. No command accepts an alternate RPC, passphrase or private key from a receipt. The browser never imports the deployment scripts.

- `npm run seed:testnet -- --fresh` makes two additional orders on this deployment, in evidence/testnet/example-ORDER.json. It does not replace the bundled release. Verify the new IDs individually via `npm run verify:testnet -- ORDER_ID`. Preserve the output before changing deployments. The browser intentionally accepts only the pinned public bundle.
- `npm run seed:usdc` sets up the two USDC trustlines and reports the public buyer when funding is needed. Use the [Circle faucet](https://faucet.circle.com/) on Stellar Testnet only. Retry with the same isolated key store after funding. The command buys 3, approves 2 and sends 1 test USDC. Verify the order by ID. Test doubles cannot satisfy the funding check.
- Signing commands create four throwaway keys only if their isolated key store does not exist. Windows uses current-user DPAPI, Unix uses a private file with mode 0600 in a dedicated directory. The .local directory never belongs in source, output bundles, CI or shared archives. It also contains recovery journals. Keep it private until the run finishes. Public replay and verification never require these keys.
- Each logical transfer has a stable ID. A journal records the hash before sending. Rerunning polls the same hash, including when a process was interrupted. A failure to reach consensus can leave an unresolved hash. Check its result, sequence and order before proceeding. If history expired, review live storage and archived receipts. Never clear a pending payment just to retry it. A failed simulation has no submitted transaction. A wallet user should retain their receipt link and hash before navigating away. Browser attempts are scoped to the tab.

## Reset and archival

For rent maintenance and restoration see [CONTRACT.md](CONTRACT.md#rent-archival-and-recovery). If the network resets, retain the current release for replay. Start in a new, clean checkout of this edition with no old signer store. Archive the previous deployment JSON and evidence directory together under a unique revision. Keep the archived files intact. In this new checkout only, use the following initial deployment configuration, retaining the reviewed executable digest.

```json
{"contract":"","wasm":"9e7b9aedbb1b982891b74216c9f717080e88f112cd96f2e8c1dea3fba1fe556f","partial":"","complete":"","checksum":""}
```

After confirming the reset, run `npm ci`, `npm run build:contract`, `npm run deploy:testnet`, then `npm run seed:testnet`. These commands send real Testnet transactions. The deployment compares both the executable reference and fetched Wasm bytes. Keep the new public metadata with its own bundle. Rebuild the transaction index, trustline record, receipt PNG, screenshots and proof links from the replacement run. Update verifier fixtures and manually review new hashes before publishing. Never mix records from different network histories. A missing or expired RPC transaction alone is insufficient reason for redeployment.

## Publish this edition

Use `node scripts/guard.mjs` with the authorized GitHub CLI account before pushing. Check staged contents, effective URLs, root commit, remote head and repository Pages URL. Only the independent main branch may be published. Use a normal fast-forward push. The pinned Actions workflow permits a Pages deployment on trusted main after the Rust and web jobs pass. Pull requests have read-only source access. The upload contains the checked dist directory only. No signing credentials or paid services are required.

The static host uses [GitHub Pages Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). A project site shares its origin with other owner sites. This release installs no service worker or persistent case store. For sensitive investigations use a clean local browser context. To recover from a bad site release, publish a reviewed corrective commit and rerun the same checks. Do not point Pages at a different project.
