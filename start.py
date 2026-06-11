#!/usr/bin/env python3
"""Vital — Healthcare News: one-command setup and launch.

    python3 start.py            # set up everything and open the app
    python3 start.py --refresh  # also re-run the news pipeline first

Works identically on macOS, Windows, and Linux. On first run it creates a
virtual environment, installs dependencies, generates icons, prepares .env,
fetches today's news (picking the best available LLM mode automatically),
then serves the app and prints how to install it on your Dock / taskbar /
iPhone home screen.
"""

import os
import socket
import subprocess
import sys
import venv
import webbrowser

# Windows consoles often default to cp1252; keep output safe everywhere,
# and line-buffered so progress shows promptly even when piped.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VENV = ROOT / ".venv"
IS_WIN = os.name == "nt"
VENV_PY = VENV / ("Scripts/python.exe" if IS_WIN else "bin/python")
DEPS_MARKER = VENV / ".deps-installed"


def say(msg):
    print(f"  {msg}")


def ensure_python():
    if sys.version_info < (3, 10):
        sys.exit(f"Python 3.10+ required (you have {sys.version.split()[0]}).\n"
                 "macOS: brew install python  ·  Windows: python.org/downloads")


def ensure_venv():
    if not VENV_PY.exists():
        say("Creating virtual environment (one-time)...")
        venv.EnvBuilder(with_pip=True).create(VENV)


def ensure_deps():
    req = ROOT / "requirements.txt"
    if DEPS_MARKER.exists() and DEPS_MARKER.stat().st_mtime >= req.stat().st_mtime:
        return
    say("Installing dependencies (one-time)...")
    subprocess.check_call([str(VENV_PY), "-m", "pip", "install", "-q",
                           "-r", str(req)])
    DEPS_MARKER.touch()


def ensure_icons():
    if not (ROOT / "docs/icons/icon-512.png").exists():
        say("Generating app icons...")
        subprocess.check_call([str(VENV_PY), str(ROOT / "scripts/gen_icons.py")])


def ensure_env():
    env_file = ROOT / ".env"
    if not env_file.exists():
        env_file.write_text((ROOT / ".env.example").read_text())
        say("Created .env — add your free Gemini key there for AI summaries")
        say("(get one at https://aistudio.google.com/apikey)")


def has_gemini_key():
    env_file = ROOT / ".env"
    if os.environ.get("GEMINI_API_KEY"):
        return True
    if env_file.exists():
        for line in env_file.read_text().splitlines():
            if line.strip().startswith("GEMINI_API_KEY=") and line.split("=", 1)[1].strip():
                return True
    return False


def ollama_running():
    try:
        with socket.create_connection(("127.0.0.1", 11434), timeout=0.6):
            return True
    except OSError:
        return False


def ensure_data(force=False):
    latest = ROOT / "docs/data/latest.json"
    if latest.exists() and not force:
        return
    if has_gemini_key():
        mode, note = "hosted", "Gemini AI summaries"
    elif ollama_running():
        mode, note = "ollama", "local Ollama summaries"
    else:
        mode, note = "none", "feed summaries (no LLM configured yet)"
    say(f"Fetching today's news with {note} — this can take a few minutes...")
    result = subprocess.run([str(VENV_PY), "-m", "pipeline.run", "--mode", mode],
                            cwd=ROOT)
    if result.returncode != 0 and not latest.exists():
        sys.exit("Pipeline failed and no previous batch exists. "
                 "Check the log output above.")


def lan_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        return None


def port_in_use(port):
    """True if anything (IPv4 or IPv6) already answers on this port."""
    for host in ("127.0.0.1", "::1"):
        try:
            with socket.create_connection((host, port), timeout=0.4):
                return True
        except OSError:
            continue
    return False


def free_port(start=8000):
    for port in range(start, start + 20):
        if port_in_use(port):
            continue
        with socket.socket() as s:
            try:
                s.bind(("0.0.0.0", port))
                return port
            except OSError:
                continue
    return start


def serve():
    port = free_port()
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT / "docs"))
    handler.extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                              ".webmanifest": "application/manifest+json"}
    server = ThreadingHTTPServer(("0.0.0.0", port), handler)

    local = f"http://localhost:{port}/"
    ip = lan_ip()

    print()
    print("  " + "=" * 56)
    print("   Vital - Healthcare News is running")
    print("  " + "=" * 56)
    print()
    say(f"On this computer:   {local}")
    if ip:
        say(f"On your phone:      http://{ip}:{port}/   (same Wi-Fi)")
    print()
    say("Install it as an app:")
    say("  macOS    Safari → File → Add to Dock        (macOS 14+)")
    say("           or Chrome/Edge → ⋮ → Cast/Install → Install Vital")
    say("  Windows  Edge/Chrome → address-bar install icon")
    say("  iPhone   Safari → Share → Add to Home Screen")
    print()
    say("Refresh the news anytime:  python3 start.py --refresh")
    say("Stop:                      Ctrl+C")
    print()

    webbrowser.open(local)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n  Stopped.")


def main():
    print("\nVital — Healthcare News\n")
    ensure_python()
    ensure_venv()
    ensure_deps()
    ensure_icons()
    ensure_env()
    ensure_data(force="--refresh" in sys.argv)
    serve()


if __name__ == "__main__":
    main()
