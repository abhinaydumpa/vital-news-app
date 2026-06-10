"""Local scheduler — OS-agnostic alternative to GitHub Actions, intended for
the Ollama path. Keeps running and fires the pipeline at the configured local
time (default 6:00 AM Central) every day. Your computer must be awake.

Run:  python scripts/run_local_scheduler.py
Stop: Ctrl+C
"""

import logging
import subprocess
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import yaml

ROOT = Path(__file__).resolve().parent.parent

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s",
                    datefmt="%Y-%m-%d %H:%M:%S")
log = logging.getLogger("scheduler")


def next_run(hour: int, tz: ZoneInfo) -> datetime:
    now = datetime.now(tz)
    run_at = now.replace(hour=hour, minute=0, second=0, microsecond=0)
    if run_at <= now:
        run_at += timedelta(days=1)
    return run_at


def main():
    with open(ROOT / "config" / "config.yaml", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)["run"]
    tz = ZoneInfo(cfg["timezone"])
    hour = cfg["hour_local"]

    log.info("Scheduler started — will run daily at %d:00 %s (Ctrl+C to stop)",
             hour, cfg["timezone"])
    while True:
        run_at = next_run(hour, tz)
        log.info("Next run: %s", run_at.strftime("%Y-%m-%d %H:%M %Z"))
        # Sleep in short chunks so laptop sleep/wake doesn't overshoot badly
        # and recompute against the timezone (handles CST<->CDT transitions).
        while True:
            remaining = (run_at - datetime.now(tz)).total_seconds()
            if remaining <= 0:
                break
            time.sleep(min(remaining, 300))
        log.info("Running pipeline...")
        result = subprocess.run([sys.executable, "-m", "pipeline.run"], cwd=ROOT)
        log.info("Pipeline finished with exit code %d", result.returncode)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        log.info("Scheduler stopped.")
