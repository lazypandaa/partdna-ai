#!/usr/bin/env python3
"""
Idempotent Hindsight AI seeder for PartDNA AI.
Pushes strictly ENGINEER_VERIFIED outcomes from hindsight_retain_items.json
into Hindsight Cloud (https://api.hindsight.ai) or self-hosted OSS.

Usage:
  export HINDSIGHT_API_URL="https://api.hindsight.ai"
  export HINDSIGHT_API_KEY="hsk_..."
  export HINDSIGHT_BANK_ID="partdna-demo"
  python3 hindsight/seed_hindsight.py --dry-run
  python3 hindsight/seed_hindsight.py
"""
import argparse
import json
import os
import sys
import urllib.request
import urllib.error
from pathlib import Path

HERE = Path(__file__).resolve().parent
ITEMS_PATH = HERE / "hindsight_retain_items.json"
QUARANTINED_PATH = HERE / "hindsight_quarantined_excluded.json"


def retain_batch(base_url: str, api_key: str, bank_id: str, items: list, async_mode: bool = False):
    url = f"{base_url.rstrip('/')}/v1/default/banks/{bank_id}/memories"
    payload = json.dumps({"items": items, "async": async_mode}).encode("utf-8")
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    req = urllib.request.Request(url, data=payload, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main():
    parser = argparse.ArgumentParser(description="Seed PartDNA verified outcomes into Hindsight.")
    parser.add_argument("--dry-run", action="store_true", help="Print summary without calling the API.")
    parser.add_argument("--batch-size", type=int, default=5, help="Memories per POST request.")
    parser.add_argument("--async-mode", action="store_true", help="Ask Hindsight to process retains asynchronously.")
    args = parser.parse_args()

    items = json.loads(ITEMS_PATH.read_text(encoding="utf-8"))
    quarantined = json.loads(QUARANTINED_PATH.read_text(encoding="utf-8"))

    # Hard quarantine safety check: refuse any non-verified item
    for it in items:
        if it.get("metadata", {}).get("verification_status") != "ENGINEER_VERIFIED":
            raise ValueError(f"Quarantine violation detected on {it.get('document_id')}")

    print(f"Loaded {len(items)} ENGINEER_VERIFIED items ready for Hindsight Retain.")
    print(f"Strictly excluding {len(quarantined)} quarantined/pending records.")

    if args.dry_run:
        print("DRY RUN complete. First item preview:")
        print(json.dumps(items[0], indent=2))
        return 0

    base_url = os.environ.get("HINDSIGHT_API_URL", "https://api.hindsight.ai")
    api_key = os.environ.get("HINDSIGHT_API_KEY", "")
    bank_id = os.environ.get("HINDSIGHT_BANK_ID", "partdna-demo")

    if ("hindsight.ai" in base_url or "vectorize.io" in base_url) and not api_key:
        print("ERROR: HINDSIGHT_API_KEY (starts with hsk_) is required for Hindsight Cloud.", file=sys.stderr)
        return 1

    sent = 0
    for i in range(0, len(items), args.batch_size):
        chunk = items[i : i + args.batch_size]
        api_items = [
            {
                "content": x["content"],
                "context": x["context"],
                "timestamp": x["timestamp"],
                "metadata": x["metadata"],
                "tags": x["tags"],
                "document_id": x["document_id"],
            }
            for x in chunk
        ]
        try:
            res = retain_batch(base_url, api_key, bank_id, api_items, async_mode=args.async_mode)
            sent += len(api_items)
            print(f"[{sent}/{len(items)}] Retained batch OK -> success={res.get('success', True)}")
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="ignore")
            print(f"HTTP {e.code} error on batch starting at {i}: {body}", file=sys.stderr)
            return 2

    print(f"Done. Retained {sent} verified memories into bank '{bank_id}' on {base_url}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
