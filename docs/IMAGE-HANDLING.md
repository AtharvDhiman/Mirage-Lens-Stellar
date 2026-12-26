# Receipt image handling · 26 December 2026

## File checks

The [image reader](../src/scan/images.ts) checks the 4 MiB per-file limit before loading bytes even when a page opens an image outside the multi-file picker. The picker still limits a batch to 12 images and 32 MiB. The maximum decoded image is eight million pixels with no edge longer than 16,384 pixels. For larger photos, export a smaller still PNG or JPEG on your device.

The file signature determines the format. The reader checks PNG chunk bounds, rejects animation controls and requires both image data and an end chunk. JPEG checks cover the frame, scan and end marker, skipping metadata such as embedded thumbnails. This catches incomplete downloads that previously passed the initial dimension check. The browser still has to decode the compressed data. The reader checks the resulting dimensions again, allowing swapped axes for orientation, and closes the bitmap even when drawing fails. These checks cannot detect every form of corruption or establish that a receipt is genuine.

## Local processing and cancellation

The [OCR reader](../src/scan/reader.ts) uses the edition's own worker and English assets. The browser may need a connection to load those static files. No receipt file needs to leave the device for this reader. [Optional features](OCR.md) have their own network requirements.

A cancelled page cannot start a new worker. During PNG encoding, cancellation lets the reader return immediately and terminate the worker. A late encoding callback skips the cancelled page. The browser may finish an underlying native operation. Error, completion and cancellation paths release message handlers and abort listeners. The reader clears its enhanced and label canvases after encoding, leaving the original scan available to its owner. This reduces the lifetime of temporary images without guaranteeing immediate memory erasure.

## Evidence and limits

Run `npx vitest run tests/image-safety.test.ts tests/ocr.test.ts --maxWorkers=1` in a locked installation. On Windows, all 39 checks passed, including 11 focused [image and lifecycle tests](../tests/image-safety.test.ts). The lifecycle tests use a worker double to exercise cancellation, a delayed encoder, worker startup failure, message errors and synchronous dispatch errors.

A local format check accepted all 116 masked PNGs from the [public histories](PUBLIC-RECORDS.md) and all 361 SROIE test inputs prepared by the [retail benchmark](../scripts/sroie-bench.mjs). The benchmark fitted 176 images to the 920 × 1,920 pixel envelope and re-encoded them as JPEG. Before preparation, 55 of the 361 original files failed the pixel or side-length check and one exceeded 4 MiB. These counts describe file acceptance only. See the [separate retail evaluation](FIELD-VALIDATION.md) for recognition scores. No private receipt content is included here.
