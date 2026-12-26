# Initial route cost

The application now opens one workspace at a time. The Verify form loads the Stellar SDK only on submission or proof import. Study and Device use the lightweight shell. Replays still verify every transaction in the selected archive before showing amounts. The merchant workspace needs examples from both archives. A failed route import leaves navigation and an explicit reload option available. Reloading drops temporary work and never resubmits a transaction.

## Local comparison

Same machine, Chromium 161.0.8219.4, production builds of `2c99484` and the working tree with split routes and pilot updates. Each pair is baseline → candidate. Bytes include all JavaScript requested through first panel display. Gzip is a per-file estimate.

| Initial route | JS requests | JS bytes | Gzip bytes | Median first panel (ms) |
| --- | ---: | ---: | ---: | ---: |
| Verify | 2 → 5 | 869,912 → 245,311 | 198,286 → 79,054 | 154 → 81 |
| Study | 3 → 5 | 885,957 → 255,800 | 204,114 → 82,215 | 456 → 94 |
| Device | 4 → 6 | 921,937 → 291,780 | 216,640 → 94,734 | 457 → 84 |
| Pilot | 5 → 9 | 937,129 → 764,310 | 220,236 → 191,146 | 458 → 137 |
| Merchant | 4 → 13 | 1,037,964 → 1,011,328 | 238,990 → 231,855 | 442 → 187 |
| XLM partial replay | 2 → 11 | 869,912 → 822,282 | 198,286 → 193,210 | 143 → 157 |
| USDC replay | 2 → 11 | 869,912 → 792,257 | 198,286 → 191,230 | 158 → 164 |

Verify needed 60% fewer estimated compressed JS bytes. The two proof replays took slightly longer in this sample and required more requests. Slow connections may amplify this cost. The first verification on demand also has to fetch its tools.

## Reproduce

Install with `npm ci`, install Chromium via `npx playwright install chromium`, then run `npm run build` and `node scripts/measure-startup.mjs`. To compare two existing build directories side by side, pass their paths as arguments in baseline and candidate order. Each route prints one array per build in table column order.

The script intercepts requests in Playwright, serves local files and rejects unexpected URLs. It alternates builds, discards a warmup per route and takes the median of five fresh browser contexts. A DOM observer measures navigation to insertion of the route's result or control. The timing includes test overhead and excludes real network latency. It does not measure paint, user task completion, blockchain response time or production device performance. CSS, images and fonts are excluded from byte counts.
