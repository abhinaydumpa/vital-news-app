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

import concurrent.futures
import email.utils
import html
import json
import os
import re
import socket
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
import venv
import webbrowser
import xml.etree.ElementTree as ET
from datetime import timezone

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


def env_value(name):
    """Read one key from the environment or .env (start.py runs on the
    system Python, so no python-dotenv here)."""
    if os.environ.get(name):
        return os.environ[name]
    env_file = ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text().splitlines():
            line = line.strip()
            if line.startswith(f"{name}=") and not line.startswith("#"):
                return line.split("=", 1)[1].strip()
    return ""


def has_gemini_key():
    return bool(env_value("GEMINI_API_KEY"))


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


NCBI_BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"
GOOGLE_NEWS_RSS = "https://news.google.com/rss/search"
GEMINI_URL = ("https://generativelanguage.googleapis.com/v1beta/models/"
              "gemini-2.5-flash:generateContent")

OVERVIEW_PROMPT = (
    "Here are news search results for the query \"{query}\". Write a 2-3 "
    "sentence overview, in plain text with no preamble, summarizing what "
    "these results collectively say about the topic:\n\n{items}")


def _http_get(url, timeout=12):
    req = urllib.request.Request(url, headers={
        "User-Agent": "vital-healthcare-news/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def _strip_tags(text):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html.unescape(text or ""))).strip()


def _pubmed_date_iso(s):
    """PubMed dates: '2026/06/05 00:00' (sortpubdate) or '2026 Jun 5'."""
    if not s:
        return None
    m = re.match(r"(\d{4})/(\d{2})/(\d{2})", s)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}T00:00:00+00:00"
    m = re.match(r"(\d{4})(?:\s+([A-Za-z]+))?(?:\s+(\d{1,2}))?", s)
    if not m:
        return None
    months = {"Jan": 1, "Feb": 2, "Mar": 3, "Apr": 4, "May": 5, "Jun": 6,
              "Jul": 7, "Aug": 8, "Sep": 9, "Oct": 10, "Nov": 11, "Dec": 12}
    month = months.get((m.group(2) or "")[:3].title(), 1)
    return (f"{int(m.group(1)):04d}-{month:02d}-"
            f"{int(m.group(3) or 1):02d}T00:00:00+00:00")


def search_pubmed(query):
    """NCBI E-utilities: esearch (ids) -> esummary (metadata) -> efetch
    (abstract snippets). No API key needed at this volume."""
    q = urllib.parse.quote(query)
    common = "db=pubmed&tool=vital-healthcare-news&retmode=json"
    found = json.loads(_http_get(
        f"{NCBI_BASE}/esearch.fcgi?{common}&term={q}&retmax=10&sort=date"))
    ids = (found.get("esearchresult") or {}).get("idlist") or []
    if not ids:
        return []
    idstr = ",".join(ids)
    summary = json.loads(_http_get(
        f"{NCBI_BASE}/esummary.fcgi?{common}&id={idstr}")).get("result") or {}

    abstracts = {}
    try:
        root = ET.fromstring(_http_get(
            f"{NCBI_BASE}/efetch.fcgi?db=pubmed&id={idstr}"
            "&rettype=abstract&retmode=xml"))
        for art in root.iter("PubmedArticle"):
            pmid = art.findtext(".//PMID") or ""
            text = " ".join(" ".join(node.itertext()).strip()
                            for node in art.iter("AbstractText"))
            if pmid and text:
                abstracts[pmid] = text
    except Exception:
        pass  # abstracts are a bonus; metadata alone is fine

    results = []
    for pmid in ids:
        item = summary.get(pmid) or {}
        title = _strip_tags(item.get("title"))
        if not title:
            continue
        snippet = abstracts.get(pmid, "")[:300] or "Peer-reviewed article on PubMed."
        results.append({
            "title": title,
            "url": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
            "source": item.get("source") or item.get("fulljournalname") or "PubMed",
            "snippet": snippet,
            "published": _pubmed_date_iso(item.get("sortpubdate")
                                          or item.get("pubdate")),
        })
    return results


def search_google_news(query):
    """Google News RSS — free, keyless. Items carry a <source> element and
    an RFC-822 pubDate."""
    q = urllib.parse.quote(query)
    root = ET.fromstring(_http_get(
        f"{GOOGLE_NEWS_RSS}?q={q}&hl=en-US&gl=US&ceid=US:en"))
    results = []
    for item in root.iter("item"):
        title = _strip_tags(item.findtext("title"))
        link = (item.findtext("link") or "").strip()
        if not title or not link:
            continue
        source_el = item.find("source")
        source = (source_el.text or "").strip() if source_el is not None else ""
        if source and title.endswith(f"- {source}"):
            title = title[: -len(source) - 2].strip()
        published = None
        try:
            published = email.utils.parsedate_to_datetime(
                item.findtext("pubDate")).astimezone(timezone.utc).isoformat()
        except (TypeError, ValueError):
            pass
        snippet = _strip_tags(item.findtext("description"))
        if snippet == title or snippet.startswith(title):
            snippet = ""  # Google News descriptions often just repeat the title
        results.append({
            "title": title,
            "url": link,
            "source": source or "Google News",
            "snippet": snippet,
            "published": published,
        })
        if len(results) >= 12:
            break
    return results


class RangeRequestHandler(SimpleHTTPRequestHandler):
    """SimpleHTTPRequestHandler plus HTTP Range support — Safari refuses to
    seek (or sometimes play) audio from servers that ignore Range headers.

    Also proxies the app's search calls (/api/search, /api/overview):
    search queries PubMed (NCBI E-utilities) and Google News RSS — both
    free and keyless — merged and sorted here because the browser can't
    parse cross-origin RSS, and the Gemini overview key stays server-side."""

    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".webmanifest": "application/manifest+json"}

    def _send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _api_search(self):
        qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        query = (qs.get("q") or [""])[0].strip()
        if not query:
            self._send_json(400, {"error": "empty_query"})
            return
        # every search is scoped to healthcare
        scoped = query if "healthcare" in query.lower() else f"{query} healthcare"

        results, errors = [], []
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            futures = {pool.submit(fn, scoped): name
                       for fn, name in ((search_pubmed, "PubMed"),
                                        (search_google_news, "Google News"))}
            for fut, name in futures.items():
                try:
                    results.extend(fut.result(timeout=20))
                except Exception as exc:
                    errors.append(f"{name}: {exc}")
        if errors:
            print(f"  search warnings: {'; '.join(errors)}")
        if not results and errors:
            self._send_json(502, {"error": "upstream",
                                  "message": "Search sources are unreachable "
                                             "right now — try again in a moment."})
            return

        seen, deduped = set(), []
        for r in results:
            if r["url"] in seen:
                continue
            seen.add(r["url"])
            deduped.append(r)
        deduped.sort(key=lambda r: r.get("published") or "", reverse=True)
        self._send_json(200, {"query": query, "results": deduped[:20]})

    def _api_overview(self):
        key = env_value("GEMINI_API_KEY")
        try:
            length = int(self.headers.get("Content-Length") or 0)
            body = json.loads(self.rfile.read(length) or b"{}")
            query = str(body.get("query") or "")[:200]
            items = body.get("items") or []
        except (ValueError, json.JSONDecodeError):
            self._send_json(400, {"error": "bad_request"})
            return
        if not key or not query or not items:
            self._send_json(503, {"error": "unavailable"})
            return
        lines = "\n".join(f"- {str(i.get('title') or '')[:120]}: "
                          f"{str(i.get('snippet') or '')[:200]}"
                          for i in items[:8])
        payload = json.dumps({
            "contents": [{"parts": [{"text": OVERVIEW_PROMPT.format(
                query=query, items=lines)}]}],
            # thinkingBudget 0: no hidden reasoning tokens — without this the
            # model "thinks" into the token cap and the visible text truncates
            "generationConfig": {"temperature": 0.3, "maxOutputTokens": 1000,
                                 "thinkingConfig": {"thinkingBudget": 0}},
        }).encode("utf-8")
        req = urllib.request.Request(GEMINI_URL, data=payload, headers={
            "x-goog-api-key": key, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = json.loads(resp.read())
            text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
        except (urllib.error.URLError, OSError, KeyError, IndexError, ValueError):
            self._send_json(502, {"error": "overview_failed"})
            return
        self._send_json(200, {"text": text})

    def do_POST(self):
        if urllib.parse.urlparse(self.path).path == "/api/overview":
            self._api_overview()
        else:
            self.send_error(404)

    def do_GET(self):
        if urllib.parse.urlparse(self.path).path == "/api/search":
            self._api_search()
            return
        m = re.match(r"bytes=(\d*)-(\d*)$",
                     (self.headers.get("Range") or "").strip())
        if not m or m.group(1) == m.group(2) == "":
            return super().do_GET()
        path = self.translate_path(self.path)
        try:
            f = open(path, "rb")
        except OSError:
            return super().do_GET()  # let the base handler 404
        try:
            size = os.fstat(f.fileno()).st_size
            start_s, end_s = m.groups()
            if start_s == "":            # suffix range: last N bytes
                start = max(0, size - int(end_s))
                end = size - 1
            else:
                start = int(start_s)
                end = min(int(end_s), size - 1) if end_s else size - 1
            if start > end or start >= size:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.end_headers()
                return
            self.send_response(206)
            self.send_header("Content-Type", self.guess_type(path))
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            remaining = end - start + 1
            self.send_header("Content-Length", str(remaining))
            self.end_headers()
            f.seek(start)
            while remaining > 0:
                chunk = f.read(min(65536, remaining))
                if not chunk:
                    break
                self.wfile.write(chunk)
                remaining -= len(chunk)
        finally:
            f.close()


def serve():
    port = free_port()
    handler = partial(RangeRequestHandler, directory=str(ROOT / "docs"))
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
