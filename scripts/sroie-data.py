"""Unpack a pinned copy of SROIE. Keep scans and labels under ignored .local/."""
import hashlib
import json
from pathlib import Path
import re
import pyarrow.parquet as pq

ROOT = Path(".local/sroie")
CHECKS = {
    "train": "b18c16b4d8481e5e4537a1700e4616907fe4acd92d6362a7e430b0e866213887",
    "test": "04f8f31b45944cc6e6459a7a95c851a721fc93ffec0a5c29ece9ded734a684c2",
}


def flags(words):
    # Independent references from manual transcriptions. SROIE does not label refund settlement.
    text = " ".join(words).upper()
    return {
        "refund": bool(re.search(r"\bREFUND\w*\b", text)),
        "change": bool(re.search(r"\bCHANGE\b", text)),
        "paid": bool(re.search(r"\bPAID\b", text)),
    }


def prepare(split, expected):
    src = ROOT / (split + ".parquet")
    with src.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != expected:
            raise ValueError("Unexpected SROIE release")
    data = pq.ParquetFile(src)
    dest = ROOT / split
    dest.mkdir(exist_ok=True)
    labels = []
    training = []
    for batch in data.iter_batches(batch_size=8, columns=["image", "words"]):
        for item in batch.to_pylist():
            blob = item["image"]["bytes"]
            if blob[:2] != b"\xff\xd8":
                raise ValueError("Unexpected scan format")
            (dest / f"{len(labels)}.jpg").write_bytes(blob)
            labels.append(flags(item["words"]))
            if split == "train":
                training.append({"words": item["words"], "labels": labels[-1]})
    if split == "train":
        (ROOT / "training.json").write_text(json.dumps(training), encoding="utf8")
    (dest / "labels.json").write_text(json.dumps(labels), encoding="utf8")
    print(split, len(labels), "receipts")


for split, expected in CHECKS.items():
    prepare(split, expected)
