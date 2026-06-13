"""Pipeline orchestrator: collector -> summarizer -> store.

Usage:
    python -m pipeline.run                 # full run with config.yaml settings
    python -m pipeline.run --mode none     # test without any LLM
    python -m pipeline.run --mode ollama   # one-off run against local Ollama
    python -m pipeline.run --max 5         # small batch (quick LLM test)
"""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

import yaml
from dotenv import load_dotenv

from . import collector, narrator, store, summarizer

ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT / "config" / "config.yaml"

log = logging.getLogger("run")


def main() -> int:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)-7s %(name)s: %(message)s",
        datefmt="%H:%M:%S")
    load_dotenv(ROOT / ".env")

    parser = argparse.ArgumentParser(description="Healthcare News daily pipeline")
    parser.add_argument("--mode", choices=["hosted", "ollama", "none"],
                        help="override llm.mode from config.yaml")
    parser.add_argument("--max", type=int, help="override run.max_articles")
    args = parser.parse_args()

    with open(CONFIG_PATH, encoding="utf-8") as f:
        config = yaml.safe_load(f)
    if args.mode:
        config["llm"]["mode"] = args.mode
    if args.max:
        config["run"]["max_articles"] = args.max

    log.info("=== Healthcare News run starting (llm mode: %s) ===",
             config["llm"]["mode"])

    seen = store.load_seen()
    articles, stats = collector.collect(config, set(seen))

    if not stats["sources_ok"]:
        log.error("Every source failed — leaving yesterday's batch in place.")
        return 1
    if not articles:
        log.warning("No new articles passed the filters; writing an empty batch.")

    summaries, clusters = summarizer.summarize_all(articles, config)
    store.save_batch(summaries, config.get("categories", []), stats, clusters)
    store.save_seen(seen, [a.dedupe_key for a in articles])
    narrator.narrate(config)

    if stats["sources_failed"]:
        log.warning("Sources that failed this run: %s",
                    ", ".join(stats["sources_failed"]))
    log.info("=== Run complete: %d articles ===", len(summaries))
    return 0


if __name__ == "__main__":
    sys.exit(main())
