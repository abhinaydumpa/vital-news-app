"""Full-text extraction helper for the Research tab's Deep mode.

start.py runs on the system Python (stdlib only) and can't import trafilatura,
so it invokes this module inside the venv:

    VENV_PY -m pipeline.extract        # URLs as JSON array on stdin

Reads {"urls": [...]} (or a bare JSON array) from stdin, fetches and extracts
the main article text for each in parallel, and writes {url: text} JSON to
stdout. Never raises: a URL that fails maps to an empty string and is dropped.
"""

from __future__ import annotations

import json
import sys
from concurrent.futures import ThreadPoolExecutor

import httpx
import trafilatura

MAX_CHARS = 6000        # plenty for the LLM; keeps the payload small
FETCH_TIMEOUT = 12.0
MAX_WORKERS = 8


def _extract_one(client: httpx.Client, url: str) -> tuple[str, str]:
    try:
        resp = client.get(url)
        resp.raise_for_status()
        text = trafilatura.extract(
            resp.text, include_comments=False, include_tables=False) or ""
    except Exception:
        return url, ""
    return url, " ".join(text.split())[:MAX_CHARS]


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except (json.JSONDecodeError, ValueError):
        json.dump({}, sys.stdout)
        return 0
    urls = payload.get("urls") if isinstance(payload, dict) else payload
    urls = [u for u in (urls or []) if isinstance(u, str)]

    out: dict[str, str] = {}
    if urls:
        headers = {"User-Agent": "vital-healthcare-news/1.0"}
        with httpx.Client(headers=headers, timeout=FETCH_TIMEOUT,
                          follow_redirects=True) as client:
            with ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
                for url, text in pool.map(lambda u: _extract_one(client, u), urls):
                    if text:
                        out[url] = text
    json.dump(out, sys.stdout)
    return 0


if __name__ == "__main__":
    sys.exit(main())
