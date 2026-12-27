# Third-party notices

The repository license covers original code only. npm and Cargo lockfiles pin third-party packages. The static build includes generated NOTICES.txt with installed production package license texts. Identical texts appear once.

React is MIT. Stellar SDK and Varial SDK use Apache-2.0. Exo 2, Manrope and Inter variable fonts are distributed by Fontsource under SIL OFL 1.1. Lucide icons use ISC and MIT. Tesseract.js, Tesseract.js Core and English trained data use Apache-2.0. QVAC VisionPsy2 is by Tether AI Research, Apache-2.0, separately downloaded only upon consent. The wllama runtime is MIT. See docs/OCR.md for model revision and details. No original Mirage code, trademarks or art are licensed by this release.

Receipt clue model • src/scan/context-weights.json

ICDAR 2019 Robust Reading Challenge on Scanned Receipts OCR and Information
Extraction (SROIE), Huang et al., ICDAR 2019 Robust Reading Challenge Organizers.
Source https://rrc.cvc.uab.es/?ch=13&com=downloads
Adaptation by jsdnrs https://github.com/jsdnrs/ICDAR2019-SROIE
Snapshot https://huggingface.co/datasets/jsdnrs/ICDAR2019-SROIE/tree/bffe40c26759f3376ec2b3ae9031dbba54cd587c
Creative Commons Attribution 4.0 International https://creativecommons.org/licenses/by/4.0/
Mirage Lens Stellar derives binary keyword labels from transcriptions, fits three
logistic regressions and publishes the numeric weights under CC BY 4.0. Test scans
are downscaled when needed for evaluation. Images and transcripts are excluded.
No endorsement is implied. Material is provided as is, without warranties.
