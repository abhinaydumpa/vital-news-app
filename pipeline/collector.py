"""Collector — fetches new articles from configured sources (RSS / Federal
Register API / PubMed E-utilities), deduplicates against the seen-registry,
scores relevance against the keyword tiers, and extracts article text for the
summarizer. A failing source logs a warning and never crashes the run."""

from __future__ import annotations

import hashlib
import html
import logging
import re
import shutil
import subprocess
import time
import urllib.robotparser
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from urllib.parse import urljoin, urlparse, urlencode, parse_qsl, urlunparse

import feedparser
import httpx
import trafilatura

log = logging.getLogger("collector")

# A real-browser UA: several sources (Becker's, Mayo, Fierce) refuse generic
# script user agents but serve their public feeds to browsers.
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
    ),
    "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html, */*",
    "Accept-Language": "en-US,en;q=0.9",
}
FETCH_TIMEOUT = 25.0
MAX_FULLTEXT_CHARS = 6000
MAX_RELATED_LINKS = 8

TRACKING_PARAMS = {"utm_source", "utm_medium", "utm_campaign", "utm_term",
                   "utm_content", "fbclid", "gclid", "mc_cid", "mc_eid"}


@dataclass
class Article:
    source: str
    title: str
    url: str
    published: datetime | None
    feed_summary: str = ""
    category: str = "General"
    score: int = 0
    fulltext: str = ""
    # candidate deep links found in the article body: [{"text":..., "url":...}]
    link_candidates: list = field(default_factory=list)

    @property
    def dedupe_key(self) -> str:
        return hashlib.sha1(canonical_url(self.url).encode()).hexdigest()


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------

def canonical_url(url: str) -> str:
    """Normalize a URL for deduplication (strip tracking params, fragments)."""
    p = urlparse(url.strip())
    query = urlencode([(k, v) for k, v in parse_qsl(p.query)
                       if k.lower() not in TRACKING_PARAMS])
    return urlunparse((p.scheme.lower(), p.netloc.lower(),
                       p.path.rstrip("/"), p.params, query, ""))


def strip_html(text: str) -> str:
    text = re.sub(r"<[^>]+>", " ", text or "")
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def parse_entry_date(entry) -> datetime | None:
    for attr in ("published_parsed", "updated_parsed"):
        t = entry.get(attr)
        if t:
            return datetime(*t[:6], tzinfo=timezone.utc)
    return None


class RobotsCache:
    """Good-faith robots.txt check for article-page fetches (feeds themselves
    are explicitly published for syndication)."""

    def __init__(self, client: httpx.Client):
        self._client = client
        self._parsers: dict[str, urllib.robotparser.RobotFileParser | None] = {}

    def allowed(self, url: str) -> bool:
        origin = "{0.scheme}://{0.netloc}".format(urlparse(url))
        if origin not in self._parsers:
            rp = urllib.robotparser.RobotFileParser()
            try:
                resp = self._client.get(origin + "/robots.txt")
                if resp.status_code == 200:
                    rp.parse(resp.text.splitlines())
                    self._parsers[origin] = rp
                else:
                    self._parsers[origin] = None  # no robots.txt -> allowed
            except Exception:
                self._parsers[origin] = None
        rp = self._parsers[origin]
        return True if rp is None else rp.can_fetch(HEADERS["User-Agent"], url)


# ---------------------------------------------------------------------------
# per-source fetchers
# ---------------------------------------------------------------------------

def _curl_fallback(url: str) -> bytes | None:
    """Some sites (e.g. nih.gov) fingerprint Python's TLS stack and return 403
    even with browser headers, yet serve curl fine. curl ships preinstalled on
    Windows 10+, macOS, and GitHub's runners, so this stays portable."""
    curl = shutil.which("curl")
    if not curl:
        return None
    try:
        result = subprocess.run(
            [curl, "-sL", "--max-time", "25", "-A", HEADERS["User-Agent"], url],
            capture_output=True, timeout=35)
        return result.stdout if result.returncode == 0 and result.stdout else None
    except (subprocess.SubprocessError, OSError):
        return None


def fetch_rss(client: httpx.Client, src: dict) -> list[Article]:
    content = None
    try:
        resp = client.get(src["url"])
        resp.raise_for_status()
        content = resp.content
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code in (403, 406):
            content = _curl_fallback(src["url"])
        if content is None:
            raise
    feed = feedparser.parse(content)
    articles = []
    for entry in feed.entries:
        raw_title = entry.get("title", "")
        link = (entry.get("link") or "").strip()
        # CMS's feed embeds anchor HTML inside <title> and mangles <link>;
        # recover the real URL from the title's href when that happens.
        if "%3C" in link or not link.startswith("http"):
            m = re.search(r'href="([^"]+)"', raw_title)
            if m:
                link = urljoin(src["url"], m.group(1))
        title = strip_html(raw_title)
        if not title or not link.startswith("http"):
            continue
        articles.append(Article(
            source=src["name"],
            title=title,
            url=link,
            published=parse_entry_date(entry),
            feed_summary=strip_html(entry.get("summary", ""))[:1500],
        ))
    return articles


def fetch_federal_register(client: httpx.Client, src: dict) -> list[Article]:
    params = [("per_page", "20"), ("order", "newest")]
    params += [("conditions[agencies][]", a) for a in src.get("agencies", [])]
    params += [("conditions[type][]", t) for t in src.get("doc_types", ["RULE", "PRORULE"])]
    params += [("fields[]", f) for f in
               ("title", "abstract", "html_url", "publication_date", "type")]
    resp = client.get(src["url"], params=params)
    resp.raise_for_status()
    articles = []
    for doc in resp.json().get("results", []):
        if not doc.get("html_url"):
            continue
        pub = None
        if doc.get("publication_date"):
            # date-only; pin to noon UTC so it lands inside the lookback window
            pub = datetime.fromisoformat(doc["publication_date"]).replace(
                hour=12, tzinfo=timezone.utc)
        kind = "Final rule" if doc.get("type") == "Rule" else doc.get("type", "")
        articles.append(Article(
            source=src["name"],
            title=f"[{kind}] {doc['title']}" if kind else doc["title"],
            url=doc["html_url"],
            published=pub,
            feed_summary=(doc.get("abstract") or "")[:1500],
        ))
    return articles


def fetch_pubmed(client: httpx.Client, src: dict) -> list[Article]:
    base = src["url"].rstrip("/")
    search = client.get(f"{base}/esearch.fcgi", params={
        "db": "pubmed", "term": src["query"], "retmode": "json",
        "retmax": str(src.get("max_results", 15)),
        "datetype": "edat", "reldate": "3", "sort": "date",
    })
    search.raise_for_status()
    ids = search.json().get("esearchresult", {}).get("idlist", [])
    if not ids:
        return []
    time.sleep(0.5)  # NCBI asks for <=3 requests/sec without an API key
    fetch = client.get(f"{base}/efetch.fcgi", params={
        "db": "pubmed", "id": ",".join(ids), "retmode": "xml"})
    fetch.raise_for_status()
    articles = []
    root = ET.fromstring(fetch.content)
    for art in root.iter("PubmedArticle"):
        pmid = art.findtext(".//PMID", "")
        title_el = art.find(".//ArticleTitle")
        title = strip_html(ET.tostring(title_el, encoding="unicode", method="text")
                           ) if title_el is not None else ""
        if not pmid or not title:
            continue
        abstract = " ".join(
            ET.tostring(t, encoding="unicode", method="text").strip()
            for t in art.iter("AbstractText"))
        journal = art.findtext(".//Journal/Title", "")
        pub = None
        y, m_, d = (art.findtext(".//ArticleDate/Year"),
                    art.findtext(".//ArticleDate/Month"),
                    art.findtext(".//ArticleDate/Day"))
        if y and m_ and d:
            try:
                pub = datetime(int(y), int(m_), int(d), 12, tzinfo=timezone.utc)
            except ValueError:
                pass
        prefix = f"{journal}: " if journal else ""
        articles.append(Article(
            source=src["name"],
            title=f"{prefix}{title}",
            url=f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
            published=pub,
            feed_summary=abstract[:1500],
        ))
    return articles


FETCHERS = {"rss": fetch_rss, "federal_register": fetch_federal_register,
            "pubmed": fetch_pubmed}


# ---------------------------------------------------------------------------
# relevance scoring
# ---------------------------------------------------------------------------

def compile_tiers(filtering_cfg: dict) -> list[dict]:
    tiers = []
    for tier in filtering_cfg.get("tiers", {}).values():
        pattern = re.compile(
            r"\b(" + "|".join(re.escape(k) for k in tier["keywords"]) + r")\b",
            re.IGNORECASE)
        tiers.append({"weight": tier["weight"],
                      "category": tier.get("category", "General"),
                      "pattern": pattern})
    return tiers


def score_article(article: Article, tiers: list[dict], exclude: re.Pattern | None,
                  src: dict) -> tuple[int, str, int]:
    """Returns (total_score, best_category, keyword_hits)."""
    text = f"{article.title} {article.feed_summary}"
    if exclude and exclude.search(text):
        return -1, article.category, 0
    total, hits, best_cat, best_tier_score = 0, 0, src.get("category", "General"), 0
    for tier in tiers:
        n = min(len(tier["pattern"].findall(text)), 3)
        if n:
            tier_score = tier["weight"] * n
            total += tier_score
            hits += n
            if tier_score > best_tier_score:
                best_tier_score, best_cat = tier_score, tier["category"]
    return total + src.get("trust_boost", 0), best_cat, hits


# ---------------------------------------------------------------------------
# article-page fetch (full text + deep-link candidates)
# ---------------------------------------------------------------------------

def enrich_fulltext(client: httpx.Client, robots: RobotsCache, article: Article):
    if not robots.allowed(article.url):
        log.info("robots.txt disallows %s — using feed summary", article.url)
        return
    html_text = None
    try:
        resp = client.get(article.url)
        resp.raise_for_status()
        html_text = resp.text
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code in (403, 406):
            raw = _curl_fallback(article.url)
            if raw:
                html_text = raw.decode("utf-8", errors="replace")
        if html_text is None:
            raise
    extracted = trafilatura.extract(html_text, include_links=False,
                                    include_comments=False) or ""
    article.fulltext = extracted[:MAX_FULLTEXT_CHARS]
    # Collect in-article links as candidates for the LLM's "dive deeper"
    # picks — only real URLs from the page, never fabricated ones.
    seen, candidates = set(), []
    for m in re.finditer(r'<a[^>]+href="(https?://[^"]+)"[^>]*>(.*?)</a>',
                         html_text, re.IGNORECASE | re.DOTALL):
        url, text = m.group(1), strip_html(m.group(2))
        cu = canonical_url(url)
        if (len(text) < 20 or cu in seen or cu == canonical_url(article.url)
                or not extracted or text[:40].lower() not in extracted.lower()):
            continue  # keep only links whose anchor text appears in the body
        seen.add(cu)
        candidates.append({"text": text[:120], "url": url})
        if len(candidates) >= MAX_RELATED_LINKS:
            break
    article.link_candidates = candidates


# ---------------------------------------------------------------------------
# batch selection — keep the digest balanced
# ---------------------------------------------------------------------------

def select_batch(candidates: list[Article], config: dict) -> list[Article]:
    """Pick the day's batch: cap any single source so one outlet can't flood
    the digest, and guarantee each category its top articles before filling
    the rest by relevance score."""
    run_cfg = config["run"]
    max_total = run_cfg["max_articles"]
    max_per_source = run_cfg.get("max_per_source", 6)
    reserved_per_cat = run_cfg.get("reserved_per_category", 3)

    candidates = sorted(candidates, key=lambda a: a.score, reverse=True)
    source_counts: dict[str, int] = {}
    chosen: list[Article] = []
    chosen_ids = set()

    def take(article: Article) -> bool:
        if len(chosen) >= max_total or id(article) in chosen_ids:
            return False
        if source_counts.get(article.source, 0) >= max_per_source:
            return False
        chosen.append(article)
        chosen_ids.add(id(article))
        source_counts[article.source] = source_counts.get(article.source, 0) + 1
        return True

    # Pass 1: reserve slots so every category with content appears.
    for category in config.get("categories", []):
        taken = 0
        for art in candidates:
            if taken >= reserved_per_cat:
                break
            if art.category == category and take(art):
                taken += 1

    # Pass 2: fill the remaining slots purely by score.
    for art in candidates:
        if len(chosen) >= max_total:
            break
        take(art)

    return chosen


# ---------------------------------------------------------------------------
# main entry point
# ---------------------------------------------------------------------------

def collect(config: dict, seen_keys: set[str]) -> tuple[list[Article], dict]:
    """Fetch all sources, filter, score, and return (articles, stats)."""
    run_cfg = config["run"]
    cutoff = datetime.now(timezone.utc) - timedelta(hours=run_cfg["lookback_hours"])
    tiers = compile_tiers(config["filtering"])
    exclude_kw = config["filtering"].get("exclude_keywords") or []
    exclude = re.compile(
        r"\b(" + "|".join(re.escape(k) for k in exclude_kw) + r")\b",
        re.IGNORECASE) if exclude_kw else None
    min_score = config["filtering"].get("min_score", 3)

    stats = {"sources_ok": [], "sources_failed": [], "fetched": 0, "kept": 0}
    kept: list[Article] = []
    batch_keys: set[str] = set()

    # http2=True matters: several gov/news sites (HHS, Mayo) reject HTTP/1.1
    # clients with browser user agents as suspected bots.
    with httpx.Client(headers=HEADERS, timeout=FETCH_TIMEOUT, http2=True,
                      follow_redirects=True) as client:
        robots = RobotsCache(client)

        for src in config["sources"]:
            if not src.get("enabled", True):
                continue
            fetcher = FETCHERS.get(src["type"])
            if not fetcher:
                log.warning("Unknown source type %r for %s", src["type"], src["name"])
                continue
            try:
                articles = fetcher(client, src)
            except Exception as exc:
                log.warning("Source FAILED: %s (%s)", src["name"], exc)
                stats["sources_failed"].append(src["name"])
                continue
            stats["sources_ok"].append(src["name"])
            stats["fetched"] += len(articles)

            for art in articles:
                if art.dedupe_key in seen_keys or art.dedupe_key in batch_keys:
                    continue
                if art.published and art.published < cutoff:
                    continue
                score, category, hits = score_article(art, tiers, exclude, src)
                if score < min_score or (src.get("require_keywords") and hits == 0):
                    continue
                art.score, art.category = score, category
                batch_keys.add(art.dedupe_key)
                kept.append(art)

        # Balanced selection: source caps + guaranteed category representation.
        kept = select_batch(kept, config)

        # Fetch full text only for the kept articles (and only where allowed).
        for art in kept:
            src = next((s for s in config["sources"] if s["name"] == art.source), {})
            if not src.get("fetch_fulltext", True):
                continue
            try:
                enrich_fulltext(client, robots, art)
            except Exception as exc:
                log.info("Full-text fetch failed for %s (%s) — using feed summary",
                         art.url, exc)

    stats["kept"] = len(kept)
    log.info("Collected %d articles (fetched %d; %d sources ok, %d failed)",
             len(kept), stats["fetched"], len(stats["sources_ok"]),
             len(stats["sources_failed"]))
    return kept, stats
