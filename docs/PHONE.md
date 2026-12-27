# Phone testing

## Android evidence

On 27 December 2026 we ran the [published app](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/mirage) on one physical Android 15 phone using Chrome 159 over USB. The [run record](../evidence/android/2026-12-27.json) identifies the tested [build 6ea670e](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/commit/6ea670edb32a72e67a1532019537f60fbc53da01). This was an automated hardware check. Independent usability testing remains open.

| Device check | Portrait | Landscape | Sample OCR | Input | File round trip |
| --- | --- | --- | --- | --- | --- |
| 27 Dec · two matching runs on hardware | Passed | Passed | Passed | Touch | Passed |
| 26 Dec · earlier saved report | Passed | Not tried | Passed | Touch | Passed |

Both runs of the [device check](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/device) went from 392 × 760 CSS pixels to 832 × 392 in fullscreen landscape and back. The document fit the viewport and the device panel controls met its 44 × 44 CSS pixel minimum. The test sent touch events to Chrome and used the Screen Orientation API in fullscreen mode. The test reopened the previously saved `mirage-check.json` through the file input. A fresh download and the native file picker were outside this run.

The 26 December date comes from the earlier report file. We reviewed that `mirage-device-v1` report on 27 December and confirmed that its accompanying sample matched the [device check](../src/study/Device.tsx) byte for byte. The earlier report has no build identifier or refund results. Its `Not tried` value applies only to that session.

### Refund checks on the phone

The four example buttons on [Check my refund](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/verify) returned these figures from Stellar Testnet. Each lookup was read-only. The [Varial order](../evidence/varial) was originally signed on desktop.

| Testnet order | Asset | Approved | Returned | Remaining |
| --- | --- | ---: | ---: | ---: |
| Recheck partial case | XLM | 40 | 25 | 15 |
| Recheck completed case | XLM | 40 | 40 | 0 |
| Circle USDC | USDC | 2 | 2 | 0 |
| Varial purchase | XLM | 100 | 100 | 0 |

The archived [partial XLM](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/partial) and [USDC](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/usdc) replays matched the corresponding live results. On the partial case, **Scan receipt → Try sample receipt** read the fictional 40 XLM Paid claim and flagged it as 15 XLM above the 25 XLM returned.

Starting from **Open app** on the homepage, **Check on Testnet** refreshed the partial order at ledger 6,470,720. The three amounts stayed at 40, 25 and 15 XLM through fullscreen landscape and back to portrait. The homepage, customer, merchant, settlement and pilot balance pages also loaded without horizontal document overflow at 392 CSS pixels. The checks on those five pages covered layout only, apart from opening the partial order from the homepage.

## Browser emulation

On 27 December 2026, all ten checks passed on the published site at `30dcaf6` and again at `6ea670e`. Chromium and WebKit each ran the four [phone tests](../tests/phone.spec.ts) and the [device self-check](../tests/validation.spec.ts). These checks used simulated touch input and viewport changes.

On 25 December 2026, Playwright ran eight checks on the local production preview with Chromium and WebKit. That run used emulated touch input.

### What changed

At 320 × 640 CSS pixels, the first Chromium pass measured the following target sizes on the XLM replay. The second pass used the same viewport and the [mobile styles](../src/mobile.css).

| Tap target | Earlier build bb32768 | Current build |
| --- | ---: | ---: |
| Mirage logo | 26 × 20 | 44 × 44 |
| Lens tab | 24 × 61 | 44 × 44 |
| Full transaction details | 250 × 22 | 250 × 44 |
| Volunteer study | 97 × 20 | 97 × 44 |

Sizes are rounded to the nearest CSS pixel. A separate 24px minimum text simulation on the USDC replay produced a 523px document in a 320px viewport before the layout change. The revised page fits 320px. Navigation wraps, the decorative artwork yields space, and narrow ledger rows place the label above the amount and currency.

### Inspecting a scan after rotation

On the earlier build `9592a69`, the full source pane measured 400 CSS pixels high including borders in a 640 × 320 viewport. A user panning the image could lose the top and bottom edges of the pane. The source and text panes now use at most 60% of the small viewport height. At that orientation the image pane fits within 192 pixels. The original pixels remain available by scrolling inside the pane.

In the 320px portrait view, the corrected example amount `12345.1234567 XLM` split across two lines. Long amounts can now move below their labels. This example fits on one line at both default and 24px text sizes. Larger values can still wrap. On a wide landscape phone, the amount input and line selector now use 16px text.

### Repeat the browser checks

With dependencies and Playwright browsers installed, run `npm run build` followed by `npx playwright test tests/phone.spec.ts`. Add `tests/validation.spec.ts -g "device self-check"` in a separate Playwright run to check the device report in both engines. The [phone tests](../tests/phone.spec.ts) cover the following tasks.

- Tap the 15 XLM result and select the excluded transfer. Check focus and the selected action after rotating to 640 × 320. Read the full reference, return to portrait and open the dispute pack. The verified figures stay at 40 approved, 25 returned and 15 remaining.
- Enlarge the example receipt. The test programmatically scrolls the image inside the viewer, checks that Close remains on screen in both orientations and taps it. The document stays within the viewport.
- Increase small text to 24 CSS pixels in the replay, lookup, merchant queue and volunteer study. Check navigation, visible tap targets, currency labels and recipient fields. This is a CSS stress test. Actual operating system text scaling can differ.
- Scan the fictional receipt, inspect its full source, edit the amount and rotate to 640 × 320 and 926 × 428. Check the scrollable pane dimensions, pan to the far corner, verify the edited amount survived and undo the edit. The checked returned total remains 25 XLM.

For a separate user study, use the [volunteer protocol](../submission/USABILITY.md). Verify real swipe gestures, screen reader focus after selecting an exclusion, large system text, rotation while the viewer is open and a masked file export. Record device and browser versions with permission. Keep actual findings separate from automated results.

## How to repeat the device check

Open the [device check](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/device) on the device under test. It requires no wallet, personal receipt, permissions or developer mode.

1. Choose **Start device check**. The reader loads the fictional image and looks for a 40 XLM Paid claim. The sample describes a claim, independent of any payment.
2. Switch between portrait and landscape. The check measures document overflow and the device panel controls against a 44 × 44 CSS pixel target. Touch **Tap or activate**.
3. Select **Save test file** and then **Open test file**. Choose only the just-saved `mirage-check.json`. The contents must match the sample exactly.
4. Inspect all five results. **Save device report** writes `mirage-device.json` locally. Sharing it is optional. **Clear and restart** resets this tab. Downloads remain on the device.

The report has a schema marker, portrait and landscape fit, sample OCR, input method and file status. It contains no device identifier, wallet, image or URL. The app has no upload endpoint for this report. A browser emulator can generate the same outcomes. Treat submitted results as self-reports unless observed on hardware. The automated [browser tests](../tests/validation.spec.ts) exercise both success and rejection of an unrelated file.
