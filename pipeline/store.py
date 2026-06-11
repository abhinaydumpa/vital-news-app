"""Store — persists the day's batch to docs/data/latest.json (served by the
PWA) and maintains the seen-URL registry in data/seen.json so articles never
repeat across days. Each run replaces the displayed batch."""

from __future__ import annotations

import json
import logging
import os
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

log = logging.getLogger("store")

ROOT = Path(__file__).resolve().parent.parent
LATEST_PATH = ROOT / "docs" / "data" / "latest.json"
SEEN_PATH = ROOT / "data" / "seen.json"
SEEN_RETENTION_DAYS = 14


def _atomic_write_json(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=1)
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def load_seen() -> dict[str, str]:
    """Returns {dedupe_key: iso_date_first_seen}."""
    try:
        with open(SEEN_PATH, encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def save_seen(seen: dict[str, str], new_keys: list[str]) -> None:
    now = datetime.now(timezone.utc)
    cutoff = (now - timedelta(days=SEEN_RETENTION_DAYS)).isoformat()
    pruned = {k: v for k, v in seen.items() if v >= cutoff}
    for key in new_keys:
        pruned[key] = now.isoformat()
    _atomic_write_json(SEEN_PATH, pruned)
    log.info("Seen registry: %d entries", len(pruned))


def save_batch(summaries: list[dict], category_order: list[str], stats: dict,
               clusters: list[dict] | None = None) -> None:
    """Group summaries by category (in configured order) and write latest.json."""
    by_cat: dict[str, list[dict]] = {}
    for item in summaries:
        by_cat.setdefault(item["category"], []).append(item)

    ordered = [c for c in category_order if c in by_cat]
    ordered += [c for c in by_cat if c not in ordered]  # safety net

    batch = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "article_count": len(summaries),
        "clusters": clusters or [],
        "categories": [
            {"name": cat,
             "articles": sorted(by_cat[cat],
                                key=lambda a: (a["published"] or ""),
                                reverse=True)}
            for cat in ordered
        ],
        "stats": {
            "sources_ok": stats.get("sources_ok", []),
            "sources_failed": stats.get("sources_failed", []),
        },
    }
    _atomic_write_json(LATEST_PATH, batch)
    log.info("Wrote %s (%d articles in %d categories)",
             LATEST_PATH, len(summaries), len(ordered))
