# Release checklist · Stellar Edition

- [x] Independent main history, sole verified origin, public repository ID 1509766608, no upstream or fork. [Provenance](PROVENANCE.md).
- [x] Fresh throwaway Testnet accounts. Contract read-back, independent verifier, four orders, separate wrong recipient and rejection simulations. [Public evidence](evidence/testnet/README.md).
- [x] Rust checks, compiled Wasm, clean-clone install, web tests, receipt reading, isolated browser checks, masked reports and privacy canary. [Measurements](docs/TEST-RESULTS.md).
- [x] [Repository-specific Pages deployment](https://atharvdhiman.github.io/Mirage-Lens-Stellar/), public OCR sample, live rechecks and Stellar Expert links. [Release runs](https://github.com/AtharvDhiman/Mirage-Lens-Stellar/actions/workflows/release.yml).
- [x] [Interactive walkthrough](submission/JUDGE-GUIDE.md), [submission copy](submission/DORAHACKS.md), [desktop and mobile captures](submission/screenshots) and [recovery guide](docs/RELEASE.md).
- [x] [Circle Testnet USDC settlement](evidence/testnet/README.md#circle-testnet-usdc) from a funded buyer through two equal installments. Replayed all three stages and checked the ledger.
- [x] [Varial desktop extension](evidence/varial/README.md) with disposable buyer and merchant profiles, four signatures, balance checks and independent live verification.
- [x] [Paired VisionPsy2 trial](docs/OCR.md) and [independent text and image measurements](docs/STATUS-EVALUATION.md). Manual review remains mandatory for positive model suggestions.
- [x] Checked the four-order merchant queue, unpaid filter and masked export. [Volunteer tasks and feedback export](submission/USABILITY.md) tested in emulation.
- [x] [Real retail scan and Testnet screenshot evaluation](docs/FIELD-VALIDATION.md) completed. [Scoped AI review](docs/REVIEW.md) found ambiguous wording for partial approvals. Corrected the buyer and merchant views.
- [x] [Reconstructed 21 signed transactions and eight order snapshots](docs/ASSURANCE.md) in a separate internal checker. [Touch and large-text checks](docs/PHONE.md) ran in Chromium and WebKit. All four clipped purchases were identified via explicitly supplied references.
- [x] [Refund entries and reimbursement labels](docs/PUBLIC-RECORDS.md) have separate offline scoring. Added checks for conflicting transaction references, impossible record dates, phone rotation and feedback duplicates.
- [ ] Independent customer refund status accuracy remains unmeasured. A 95% keyword score cannot establish settlement accuracy.
- [ ] Human participant feedback and an independent external audit remain outstanding.
- [x] On [physical Android hardware](docs/PHONE.md#android-evidence), checked portrait and fullscreen landscape, automated touch, sample OCR, reopening the saved test file and four read-only Testnet lookups. [Browser emulation](docs/PHONE.md#browser-emulation) has a separate record.
- [ ] Owner reviews the [event rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules), countdown and all eligibility requirements, then handles registration, acceptance of terms and submission. The event site returned a human check. The supplied brief lists 29 December 2026 at 20:00 UTC. The organizer's countdown controls.

This is a public Testnet build. No DoraHacks submission or claim of event compliance has been made.
