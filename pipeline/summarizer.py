"""Summarizer — the swappable LLM component.

All providers speak the OpenAI-compatible chat-completions protocol, so the
same code path serves:
  - hosted mode: Gemini (default), OpenAI, Groq, Anthropic compatibility
    endpoint... anything with a /chat/completions route
  - ollama mode: a local model via Ollama's built-in OpenAI-compatible API
  - none   mode: no LLM at all — falls back to the feed's own summary text

Which one runs is decided purely by config/config.yaml -> llm.mode.
"""

from __future__ import annotations

import json
import logging
import os
import re
import time

import httpx

from .collector import Article, canonical_url

log = logging.getLogger("summarizer")

SYSTEM_PROMPT = """\
You are the editor of a daily news digest for a healthcare administration
professional in the United States. Summarize the article below.

Respond with ONLY a JSON object, no markdown fences, with exactly these keys:
  "headline":       one tight sentence capturing the core news (not clickbait)
  "takeaways":      array of 2-4 short bullet strings with the key facts
  "why_it_matters": 1-2 sentences on the implications for healthcare
                    administration (operations, policy, payers, health IT).
                    If the article is general health news, say why a healthcare
                    professional should still know about it.
  "related_links":  array of 0-2 URLs chosen ONLY from the provided CANDIDATE
                    LINKS that point to a distinct sub-topic worth exploring
                    further. Use [] if none are provided or none are relevant.
                    NEVER invent a URL.

Base everything strictly on the provided text. Do not speculate or add facts.
"""

MAX_RETRIES = 3


class LLMClient:
    """Thin OpenAI-compatible chat client with rate limiting and retries."""

    def __init__(self, llm_cfg: dict):
        self.base_url = llm_cfg["base_url"].rstrip("/")
        self.model = llm_cfg["model"]
        rpm = llm_cfg.get("requests_per_minute") or 0
        self.min_interval = 60.0 / rpm if rpm else 0.0
        self._last_call = 0.0
        key_env = llm_cfg.get("api_key_env") or ""
        api_key = os.environ.get(key_env, "") if key_env else ""
        if key_env and not api_key:
            raise RuntimeError(
                f"LLM mode needs the {key_env} environment variable "
                f"(set it in .env locally, or as a GitHub Actions secret)")
        headers = {"Content-Type": "application/json"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        self._client = httpx.Client(headers=headers, timeout=90.0)

    def chat(self, user_content: str, system: str = SYSTEM_PROMPT) -> str:
        if self.min_interval:
            wait = self.min_interval - (time.monotonic() - self._last_call)
            if wait > 0:
                time.sleep(wait)
        payload = {
            "model": self.model,
            "messages": [{"role": "system", "content": system},
                         {"role": "user", "content": user_content}],
            "temperature": 0.3,
        }
        last_exc: Exception | None = None
        for attempt in range(MAX_RETRIES):
            try:
                resp = self._client.post(f"{self.base_url}/chat/completions",
                                         json=payload)
                self._last_call = time.monotonic()
                if resp.status_code in (429, 500, 502, 503):
                    retry_after = float(resp.headers.get("retry-after", 0) or 0)
                    time.sleep(max(retry_after, 5 * (attempt + 1)))
                    last_exc = RuntimeError(f"HTTP {resp.status_code}")
                    continue
                resp.raise_for_status()
                return resp.json()["choices"][0]["message"]["content"]
            except httpx.HTTPError as exc:
                last_exc = exc
                time.sleep(5 * (attempt + 1))
        raise RuntimeError(f"LLM call failed after {MAX_RETRIES} attempts: {last_exc}")

    def close(self):
        self._client.close()


def _parse_llm_json(text: str) -> dict | None:
    """Parse the model's JSON, tolerating stray markdown fences."""
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", text, re.DOTALL)
        if m:
            try:
                return json.loads(m.group(0))
            except json.JSONDecodeError:
                pass
    return None


def _fallback_summary(article: Article) -> dict:
    """No-LLM summary built from the feed's own text (mode none, or LLM error)."""
    text = article.feed_summary or article.fulltext[:500]
    sentences = re.split(r"(?<=[.!?])\s+", text)
    return {
        "headline": article.title,
        "takeaways": [s for s in sentences[:3] if s][:3] or ["(no summary available)"],
        "why_it_matters": "",
        "related_links": [],
    }


def _build_user_content(article: Article) -> str:
    parts = [
        f"SOURCE: {article.source}",
        f"TITLE: {article.title}",
        f"URL: {article.url}",
    ]
    body = article.fulltext or article.feed_summary
    parts.append(f"ARTICLE TEXT:\n{body}")
    if article.link_candidates:
        cands = "\n".join(f"- {c['text']}: {c['url']}"
                          for c in article.link_candidates)
        parts.append(f"CANDIDATE LINKS:\n{cands}")
    else:
        parts.append("CANDIDATE LINKS: (none)")
    return "\n\n".join(parts)


def _validate(summary: dict, article: Article) -> dict:
    """Coerce the LLM output into a safe, render-ready shape. Related links
    must come from the candidate list — anything else is discarded."""
    allowed = {canonical_url(c["url"]): c for c in article.link_candidates}
    related = []
    for url in summary.get("related_links") or []:
        c = allowed.get(canonical_url(str(url)))
        if c:
            related.append(c)
    takeaways = [str(t).strip() for t in (summary.get("takeaways") or []) if str(t).strip()]
    return {
        "headline": str(summary.get("headline") or article.title).strip(),
        "takeaways": takeaways[:4] or _fallback_summary(article)["takeaways"],
        "why_it_matters": str(summary.get("why_it_matters") or "").strip(),
        "related_links": related[:2],
    }


def summarize_all(articles: list[Article], config: dict) -> list[dict]:
    """Summarize every article; returns render-ready dicts for the store.
    An LLM failure on one article degrades that article to a fallback summary
    instead of failing the run."""
    mode = config["llm"]["mode"]
    client: LLMClient | None = None
    if mode in ("hosted", "ollama"):
        client = LLMClient(config["llm"][mode])
        log.info("Summarizer mode=%s model=%s", mode, client.model)
    else:
        log.info("Summarizer mode=none — using feed summaries")

    results = []
    for i, art in enumerate(articles, 1):
        summary = None
        if client:
            try:
                raw = client.chat(_build_user_content(art))
                parsed = _parse_llm_json(raw)
                if parsed:
                    summary = _validate(parsed, art)
                else:
                    log.warning("Unparseable LLM output for %s — using fallback",
                                art.url)
            except Exception as exc:
                log.warning("LLM failed for %s (%s) — using fallback", art.url, exc)
        if summary is None:
            summary = _fallback_summary(art)
        results.append({
            "source": art.source,
            "url": art.url,
            "title": art.title,
            "published": art.published.isoformat() if art.published else None,
            "category": art.category,
            "score": art.score,
            "excerpt": art.feed_summary,
            **summary,
        })
        if client and i % 5 == 0:
            log.info("Summarized %d/%d", i, len(articles))

    clusters = synthesize_clusters(results, client)

    if client:
        client.close()
    return results, clusters


CLUSTER_PROMPT = """\
You are the editor of a healthcare-administration news digest. Below are
today's headlines in the "{category}" section. Write ONE sentence (max 28
words) that synthesizes the through-line across them — what is happening,
where it's heading. No preamble, no quotes, just the sentence.

{headlines}
"""


def synthesize_clusters(summaries: list[dict], client: LLMClient | None) -> list[dict]:
    """One cluster per category: story count, distinct sources, and a
    synthesis sentence (LLM when available, templated meta-summary otherwise)."""
    by_cat: dict[str, list[dict]] = {}
    for item in summaries:
        by_cat.setdefault(item["category"], []).append(item)

    clusters = []
    for category, items in by_cat.items():
        sources = list(dict.fromkeys(i["source"] for i in items))
        synth = None
        if client and len(items) >= 2:
            headlines = "\n".join(f"- {i['headline']}" for i in items[:10])
            try:
                synth = client.chat(
                    CLUSTER_PROMPT.format(category=category, headlines=headlines),
                    system="You are a concise news editor. Reply with plain text only.",
                ).strip().strip('"') or None
            except Exception as exc:
                log.warning("Cluster synthesis failed for %s (%s)", category, exc)
        if not synth:
            lead = items[0]["source"]
            synth = (f"{len(items)} stories this morning across "
                     f"{len(sources)} sources, led by {lead}.")
        clusters.append({
            "label": category,
            "count": len(items),
            "sources": sources,
            "synth": synth,
        })
    clusters.sort(key=lambda c: c["count"], reverse=True)
    return clusters
