"""Narrator — generates the daily audio briefing.

Runs after store.save_batch: reads docs/data/latest.json (so segment order
matches exactly what the app displays), synthesizes an intro plus one segment
per story with a TTS voice, and writes:

    docs/data/briefing.mp3    one continuous narration (MP3; WAV fallback
                              when the lameenc encoder isn't installed and the
                              engine emits PCM)
    docs/data/briefing.json   manifest with per-story start times so the app
                              can highlight the story being read and seek

Voice engines are tried in the order configured under llm.tts (provider):
  1. ElevenLabs (most human-sounding) — needs ELEVENLABS_API_KEY + _VOICE_ID
  2. Gemini TTS — uses the same free-tier GEMINI_API_KEY as the summarizer
  3. (neither available / both fail) — no file is written and the app falls
     back to the phone's own on-device speech synthesis.

Any failure is non-fatal: stale briefing files are removed and the chain
falls through to the next engine, then to on-device speech.
"""

from __future__ import annotations

import base64
import json
import logging
import os
import re
import time
import wave
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import httpx

log = logging.getLogger("narrator")

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "docs" / "data"
LATEST_PATH = DATA_DIR / "latest.json"
MANIFEST_PATH = DATA_DIR / "briefing.json"
MP3_PATH = DATA_DIR / "briefing.mp3"
WAV_PATH = DATA_DIR / "briefing.wav"

SAMPLE_RATE = 24000          # Gemini TTS output: 24 kHz mono s16le PCM
MP3_BITRATE = 64             # kbps for the lameenc (PCM->MP3) path
MAX_STORIES = 10             # matches the app's briefingFeed()
MAX_RETRIES = 3
STYLE = "Read in a warm, clear news-anchor tone at a measured pace: "


def cleanup() -> None:
    """Remove briefing files so the app never pairs old audio with a new
    batch. Called whenever narration is skipped or fails."""
    for path in (MANIFEST_PATH, MP3_PATH, WAV_PATH):
        try:
            path.unlink()
        except FileNotFoundError:
            pass


def _briefing_feed() -> tuple[str, list[dict]]:
    """The same top-N stories, in the same order, as the app's Pulse list."""
    with open(LATEST_PATH, encoding="utf-8") as f:
        batch = json.load(f)
    articles = [a for cat in batch["categories"] for a in cat["articles"]]
    return batch["generated_at"], articles[:MAX_STORIES]


def _spoken_date(generated_at: str, tz_name: str) -> str:
    dt = datetime.fromisoformat(generated_at).astimezone(ZoneInfo(tz_name))
    return dt.strftime("%A, %B %-d") if os.name != "nt" else dt.strftime("%A, %B %#d")


def build_script(generated_at: str, articles: list[dict], tz_name: str) -> list[dict]:
    """One narration segment per story, plus intro and outro.
    Segments carry the article URL so the app can map audio time -> story."""
    segments = [{
        "url": None,
        "title": "Intro",
        "text": (f"Good morning. This is your Vital healthcare briefing for "
                 f"{_spoken_date(generated_at, tz_name)} — "
                 f"{len(articles)} stories today."),
    }]
    for i, a in enumerate(articles, 1):
        bits = [f"Story {i}, from {a['source']}.", a.get("headline") or a["title"]]
        why = (a.get("why_it_matters") or "").strip()
        if why:
            bits.append(why)
        elif a.get("takeaways"):
            bits.append(str(a["takeaways"][0]))
        segments.append({"url": a["url"], "title": a.get("headline") or a["title"],
                         "text": " ".join(bits)})
    segments.append({
        "url": None,
        "title": "Outro",
        "text": ("That's your briefing. Full summaries and sources are in the "
                 "app. Have a great day."),
    })
    return segments


# --------------------------------------------------------------------------
# Synthesis engines. Each returns one chunk of audio bytes for a block of text.
# --------------------------------------------------------------------------

def _synthesize_gemini(client: httpx.Client, model: str, voice: str, text: str) -> bytes:
    """One Gemini TTS call -> raw PCM bytes (24 kHz mono s16le)."""
    payload = {
        "contents": [{"parts": [{"text": STYLE + text}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {
                "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}},
            },
        },
    }
    last_exc: Exception | None = None
    for attempt in range(MAX_RETRIES):
        try:
            resp = client.post(f"/models/{model}:generateContent", json=payload)
            if resp.status_code in (429, 500, 502, 503):
                retry_after = float(resp.headers.get("retry-after", 0) or 0)
                time.sleep(max(retry_after, 10 * (attempt + 1)))
                last_exc = RuntimeError(f"HTTP {resp.status_code}")
                continue
            resp.raise_for_status()
            part = resp.json()["candidates"][0]["content"]["parts"][0]
            return base64.b64decode(part["inlineData"]["data"])
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as exc:
            last_exc = exc
            time.sleep(10 * (attempt + 1))
    raise RuntimeError(f"TTS failed after {MAX_RETRIES} attempts: {last_exc}")


def _synthesize_elevenlabs(client: httpx.Client, voice_id: str, model_id: str,
                           output_format: str, text: str) -> bytes:
    """One ElevenLabs TTS call -> MP3 bytes. Retries transient errors;
    raises immediately on client errors (bad key, quota, gated voice) so the
    chain falls through to the next engine without burning retries."""
    payload = {"text": text, "model_id": model_id}
    params = {"output_format": output_format}
    last_exc: Exception | None = None
    for attempt in range(MAX_RETRIES):
        resp = client.post(f"/v1/text-to-speech/{voice_id}",
                           params=params, json=payload)
        if resp.status_code in (429, 500, 502, 503):
            retry_after = float(resp.headers.get("retry-after", 0) or 0)
            time.sleep(max(retry_after, 5 * (attempt + 1)))
            last_exc = RuntimeError(f"HTTP {resp.status_code}")
            continue
        if resp.status_code >= 400:
            detail = resp.text[:200]
            try:
                detail = resp.json().get("detail", detail)
            except (ValueError, AttributeError):
                pass
            raise RuntimeError(f"HTTP {resp.status_code}: {detail}")
        return resp.content
    raise RuntimeError(f"ElevenLabs TTS failed after {MAX_RETRIES} attempts: {last_exc}")


def _bitrate_from_format(output_format: str) -> int:
    """'mp3_44100_128' -> 128 (kbps). Defaults to 128."""
    m = re.search(r"_(\d+)$", output_format or "")
    return int(m.group(1)) if m else 128


def _mp3_duration(data: bytes, bitrate_kbps: int) -> float:
    """Estimate a CBR MP3's duration from its byte length and bitrate, after
    skipping any leading ID3v2 tag. Accurate to a fraction of a second, which
    matches the manifest's per-segment estimation precision."""
    offset = 0
    if data[:3] == b"ID3" and len(data) >= 10:
        size = ((data[6] & 0x7F) << 21) | ((data[7] & 0x7F) << 14) | \
               ((data[8] & 0x7F) << 7) | (data[9] & 0x7F)
        offset = 10 + size
    audio_len = max(0, len(data) - offset)
    return audio_len * 8 / (bitrate_kbps * 1000) if bitrate_kbps else 0.0


def _encode_mp3(pcm: bytes) -> bytes | None:
    try:
        import lameenc
    except ImportError:
        return None
    enc = lameenc.Encoder()
    enc.set_bit_rate(MP3_BITRATE)
    enc.set_in_sample_rate(SAMPLE_RATE)
    enc.set_channels(1)
    enc.set_quality(2)
    return bytes(enc.encode(pcm)) + bytes(enc.flush())


def _write_wav(pcm: bytes, path: Path) -> None:
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(pcm)


def _build_engines(tts_cfg: dict) -> list[dict]:
    """Ordered list of available engines (those with their API key present).
    provider=elevenlabs -> [ElevenLabs, Gemini]; otherwise -> [Gemini].
    Each engine is a dict of callables + metadata; see _render."""
    provider = tts_cfg.get("provider", "gemini")

    # Gemini config: a nested "gemini" block, or legacy flat keys for back-compat.
    gem = tts_cfg.get("gemini") or {
        "model": tts_cfg.get("model", "gemini-2.5-flash-preview-tts"),
        "voice": tts_cfg.get("voice", "Charon"),
        "api_key_env": tts_cfg.get("api_key_env", "GEMINI_API_KEY"),
        "requests_per_minute": tts_cfg.get("requests_per_minute", 6),
        # Gemini free tier allows few requests/day, so batch stories per call.
        "segments_per_call": tts_cfg.get("segments_per_call", 4),
    }
    el = tts_cfg.get("elevenlabs") or {}

    order = (["elevenlabs", "gemini"] if provider == "elevenlabs" else ["gemini"])
    engines = []
    for name in order:
        eng = _make_engine(name, el if name == "elevenlabs" else gem)
        if eng:
            engines.append(eng)
        elif name == provider:
            log.info("Primary TTS provider '%s' has no API key set — "
                     "falling through to the next engine", name)
    return engines


def _make_engine(kind: str, cfg: dict) -> dict | None:
    if kind == "elevenlabs":
        api_key = os.environ.get(cfg.get("api_key_env", "ELEVENLABS_API_KEY"), "")
        voice_id = os.environ.get(cfg.get("voice_id_env", "ELEVENLABS_VOICE_ID"), "")
        if not api_key or not voice_id:
            return None
        model_id = cfg.get("model", "eleven_turbo_v2_5")
        out_fmt = cfg.get("output_format", "mp3_44100_128")
        bitrate = _bitrate_from_format(out_fmt)
        rpm = cfg.get("requests_per_minute") or 0
        client = httpx.Client(base_url="https://api.elevenlabs.io",
                              headers={"xi-api-key": api_key}, timeout=120.0)
        return {
            "name": "ElevenLabs", "audio_kind": "mp3",
            "voice": cfg.get("voice_label", "ElevenLabs"), "model": model_id,
            "min_interval": 60.0 / rpm if rpm else 0.0,
            "segments_per_call": cfg.get("segments_per_call", 6),
            "synth": lambda text: _synthesize_elevenlabs(
                client, voice_id, model_id, out_fmt, text),
            "duration": lambda data: _mp3_duration(data, bitrate),
            "close": client.close,
        }

    # default: Gemini
    api_key = os.environ.get(cfg.get("api_key_env", "GEMINI_API_KEY"), "")
    if not api_key:
        return None
    model = cfg.get("model", "gemini-2.5-flash-preview-tts")
    voice = cfg.get("voice", "Charon")
    rpm = cfg.get("requests_per_minute") or 0
    client = httpx.Client(
        base_url="https://generativelanguage.googleapis.com/v1beta",
        headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
        timeout=120.0)
    return {
        "name": "Gemini TTS", "audio_kind": "pcm",
        "voice": voice, "model": model,
        "min_interval": 60.0 / rpm if rpm else 0.0,
        "segments_per_call": cfg.get("segments_per_call", 4),
        "synth": lambda text: _synthesize_gemini(client, model, voice, text),
        "duration": lambda pcm: len(pcm) / 2 / SAMPLE_RATE,
        "close": client.close,
    }


def _render(engine: dict, chunks: list[list[dict]]) -> tuple[list[bytes], list[dict], float]:
    """Synthesize each chunk with the engine; build the per-segment manifest
    (start times estimated proportionally to word count within each chunk's
    measured duration). Raises on the first synthesis failure."""
    parts: list[bytes] = []
    manifest_segments: list[dict] = []
    elapsed = 0.0
    last_call = 0.0
    for i, chunk in enumerate(chunks, 1):
        if engine["min_interval"]:
            wait = engine["min_interval"] - (time.monotonic() - last_call)
            if wait > 0:
                time.sleep(wait)
        audio = engine["synth"]("\n\n".join(seg["text"] for seg in chunk))
        last_call = time.monotonic()
        chunk_dur = engine["duration"](audio)
        words = [len(seg["text"].split()) for seg in chunk]
        total_words = sum(words) or 1
        for seg, w in zip(chunk, words):
            duration = chunk_dur * w / total_words
            manifest_segments.append({
                "url": seg["url"], "title": seg["title"],
                "start": round(elapsed, 2), "duration": round(duration, 2),
            })
            elapsed += duration
        parts.append(audio)
        log.info("  chunk %d/%d (%.1fs): %s", i, len(chunks), chunk_dur,
                 " / ".join(seg["title"][:30] for seg in chunk))
    return parts, manifest_segments, elapsed


def _write_audio(engine: dict, parts: list[bytes]) -> str:
    """Assemble the synthesized parts into briefing.mp3 (or .wav fallback for
    the PCM engine without lameenc). Returns the written file's name."""
    cleanup()
    if engine["audio_kind"] == "mp3":
        MP3_PATH.write_bytes(b"".join(parts))
        return MP3_PATH.name
    pcm = b"".join(parts)
    mp3 = _encode_mp3(pcm)
    if mp3 is not None:
        MP3_PATH.write_bytes(mp3)
        return MP3_PATH.name
    log.warning("lameenc not installed — writing WAV (larger file)")
    _write_wav(pcm, WAV_PATH)
    return WAV_PATH.name


def narrate(config: dict) -> bool:
    """Generate the audio briefing, trying each configured engine in order.
    Returns True on success; on total failure cleans up stale files and
    returns False (never raises) so the app uses on-device speech."""
    tts_cfg = (config.get("llm") or {}).get("tts") or {}
    if not tts_cfg.get("enabled", False):
        log.info("Audio briefing disabled (llm.tts.enabled) — skipping")
        cleanup()
        return False

    try:
        generated_at, articles = _briefing_feed()
    except (OSError, json.JSONDecodeError, KeyError) as exc:
        log.warning("Could not read latest.json for narration: %s", exc)
        cleanup()
        return False
    if not articles:
        log.info("Empty batch — skipping audio briefing")
        cleanup()
        return False

    engines = _build_engines(tts_cfg)
    if not engines:
        log.info("No TTS API key available — app uses on-device speech")
        cleanup()
        return False

    tz_name = (config.get("run") or {}).get("timezone", "America/Chicago")
    script = build_script(generated_at, articles, tz_name)

    for engine in engines:
        spc = engine["segments_per_call"]
        chunks = [script[i:i + spc] for i in range(0, len(script), spc)]
        log.info("Narrating %d segments in %d requests via %s (voice=%s)",
                 len(script), len(chunks), engine["name"], engine["voice"])
        try:
            parts, manifest_segments, elapsed = _render(engine, chunks)
        except Exception as exc:
            log.warning("%s narration failed (%s) — trying next engine",
                        engine["name"], exc)
            engine["close"]()
            continue
        engine["close"]()

        audio_file = _write_audio(engine, parts)
        manifest = {
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "batch_generated_at": generated_at,
            "audio": audio_file,
            "duration": round(elapsed, 2),
            "voice": engine["voice"],
            "model": engine["model"],
            "segments": manifest_segments,
        }
        MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=1),
                                 encoding="utf-8")
        size_mb = (DATA_DIR / audio_file).stat().st_size / 1e6
        log.info("Audio briefing: %s via %s (%.1f MB, %.0f s, %d segments)",
                 audio_file, engine["name"], size_mb, elapsed, len(manifest_segments))
        return True

    log.warning("All TTS engines failed — app will use on-device speech")
    cleanup()
    return False
