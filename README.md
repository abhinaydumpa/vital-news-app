# Vital — Healthcare News

A personal, single-user daily digest: every morning at **6:00 AM Central**, a
pipeline gathers credible U.S. healthcare news (centered on healthcare
administration), summarizes each article with an LLM, and publishes the batch
to a mobile-first **PWA** you open on your iPhone like a news app.

The interface implements the **Vital** design (see `design-ref/`): Today /
Discover / Pulse / Saved tabs, a slide-in article reader with AI key points,
and an "Ask this article" sheet. It installs to the iPhone home screen as
"Vital".

- **$0 to run** — free feeds/APIs, Gemini free tier, GitHub Actions + Pages free tier.
- **Fully portable** — pure Python + a static web app; identical on Windows and macOS.
- **Legal collection only** — official RSS feeds and public APIs (Federal Register,
  PubMed E-utilities); article pages are fetched respecting `robots.txt`.

## How it works

```
GitHub Actions cron (6 AM CT, DST-aware)
  └─ pipeline/run.py
       ├─ collector.py    fetch ~20 sources (RSS / APIs), dedupe, score relevance
       ├─ summarizer.py   LLM summary per article (hosted Gemini | local Ollama | none)
       ├─ store.py        write docs/data/latest.json
       └─ narrator.py     narrate the briefing with a TTS voice
                          → docs/data/briefing.mp3 (+ timestamps manifest)
  └─ commit → GitHub Pages serves docs/ (the PWA + the day's JSON + audio)
```

The **Pulse** tab plays the briefing aloud with play/pause, ±15-second skip,
and a scrubbable progress bar. The narration voice is produced by the first
available engine, configured in `config.yaml` → `llm.tts`:
1. **ElevenLabs** (most human-sounding) — set `ELEVENLABS_API_KEY` +
   `ELEVENLABS_VOICE_ID` in `.env`. Note: free ElevenLabs accounts can't use
   shared "library" voices via the API, so a paid plan (or a voice in your own
   library) is required; otherwise it falls back automatically.
2. **Gemini TTS** — uses the same free-tier `GEMINI_API_KEY` as the summarizer.
3. **On-device voice** — when no MP3 is produced, the app reads the same
   summaries with the phone's best installed voice via the Web Speech API.

Only today's batch is kept; each morning replaces it. A small `data/seen.json`
registry prevents articles from reappearing across days.

---

## 1. Quick start — clone and run (macOS / Windows / Linux)

Prerequisite: Python 3.10+ (macOS: `brew install python` or it's already
there; Windows: [python.org](https://www.python.org/downloads/) with "Add to
PATH" checked).

```bash
git clone <this-repo>
cd Healthcare-News-App
python3 start.py        # Windows: python start.py — or double-click start.bat
```

That one command does everything: creates the virtual environment, installs
dependencies, generates the icons, prepares `.env`, fetches today's news
(automatically using your Gemini key if set, else local Ollama if running,
else the no-LLM mode), then serves the app, opens it in your browser, and
prints the URL for your phone. macOS users can also just double-click
`start.command`.

Re-run with fresh news anytime: `python3 start.py --refresh`

## 2. Install it as a real app (Dock, taskbar, home screen)

Once it's open in a browser (local or the GitHub Pages URL):

| Where | How | Result |
|---|---|---|
| **macOS** | Safari → **File → Add to Dock** (macOS 14+), or Chrome/Edge → **Install Vital** | Clickable app in the Dock, own window, no browser chrome |
| **Windows** | Edge/Chrome → install icon in the address bar | App on the taskbar / Start menu |
| **iPhone/iPad** | Safari → Share → **Add to Home Screen** | Full-screen app icon named "Vital" |

The installed app works offline with the last-loaded batch (articles, fonts,
and shell are all cached) and always shows the newest digest when opened
online.

Notes:
- **Phone on the same Wi-Fi:** use the `http://<your-ip>:8000/` URL that
  `start.py` prints. If it doesn't load on Windows, allow Python through the
  firewall prompt.
- **iPhone away from home (recommended for daily use):** iOS gives full PWA
  treatment only over HTTPS, so once GitHub Pages is set up (§5), do Add to
  Home Screen from the `https://<you>.github.io/<repo>/` URL instead.

## 3. Set your API key (hosted LLM mode)

1. Get a **free** Gemini key at <https://aistudio.google.com/apikey> (no credit card).
2. Copy `.env.example` to `.env` and paste the key:
   ```
   GEMINI_API_KEY=AIza...
   ```
3. Full run with AI summaries: `python3 start.py --refresh`

`.env` is gitignored — your key never leaves your machine (GitHub Actions uses
a repo secret instead, see §5).

## 4. Hosted API vs. local Ollama — the tradeoff

| | `hosted` (default) | `ollama` |
|---|---|---|
| Runs at 6 AM unattended | ✅ yes — in GitHub's cloud, PC can be off | ❌ only while your computer is awake |
| Cost | $0 on Gemini free tier | $0 |
| Privacy | article text sent to the API | fully local |
| Quality | strong (gemini-2.5-flash) | depends on local model |

**Switch modes:** edit `config/config.yaml` → `llm.mode: hosted` ⇄ `ollama`
(or one-off: `python -m pipeline.run --mode ollama`).

For Ollama: install from <https://ollama.com>, then `ollama pull llama3.1:8b`
(or any model; set its name in config). The summarizer talks to Ollama's
OpenAI-compatible API at `localhost:11434` — no key needed.

The `hosted` block works with **any** OpenAI-compatible provider — to use a
different one, change `base_url`, `model`, and `api_key_env` in config.
(Heads-up: Anthropic and OpenAI have **no free API tier** — Gemini is the $0 path.)

## 5. The 6 AM Central scheduled run

### Option A — GitHub Actions + Pages (recommended: fully automatic, $0)

1. Push this repo to GitHub (public repo = unlimited free Actions minutes;
   private also fine — this uses ~150 of the 2,000 free monthly minutes).
2. Repo **Settings → Secrets and variables → Actions → New repository secret**:
   name `GEMINI_API_KEY`, value = your key.
3. Repo **Settings → Pages**: Source = "Deploy from a branch", Branch = `main`,
   folder = `/docs`. Your app goes live at `https://<you>.github.io/<repo>/`.
4. Done. `.github/workflows/digest.yml` runs daily at 6 AM Central — it
   registers both 11:00 and 12:00 UTC crons and a guard step picks whichever
   is 6 AM in `America/Chicago`, so CST/CDT changes are handled automatically.
5. Test it now: repo **Actions → Daily digest → Run workflow**.

Notes: GitHub cron can start a few minutes late (normal). If the repo has no
activity for 60 days, GitHub pauses scheduled workflows and emails you —
clicking "Enable" resumes it (the daily commits normally prevent this).

### Option B — local scheduler (for the Ollama path)

```powershell
python scripts/run_local_scheduler.py
```

Keeps running and fires the pipeline daily at the time in `config.yaml`
(`run.hour_local`, Central by default). Works identically on Windows/macOS;
your machine must be awake at 6 AM. To auto-start it at login, add it to
Windows Task Scheduler ("At log on" → `pythonw scripts/run_local_scheduler.py`)
or macOS Login Items.

## 6. Add / remove sources & tune topics

Everything lives in **`config/config.yaml`** (commented inline):

- **Add a source:** copy any `sources:` block, set `name`, `type: rss`, `url`.
  Use `trust_boost` to help it pass the relevance filter, `require_keywords: true`
  for broad feeds, `fetch_fulltext: false` for paywalled/abstract-only sites.
- **Remove:** delete the block or add `enabled: false`.
- **Topics:** edit `filtering.tiers` keywords/weights and `min_score`.
  Higher `min_score` = stricter digest.
- Sources are isolated — one being down logs a warning and never breaks the run
  (failures are listed in the app footer).

### Source caveats (known at build time)

- **HHS** and **Mayo Clinic News Network** use aggressive bot protection and may
  refuse automated requests — they're included but skip gracefully when blocked.
- **Reuters Health** (feeds retired) and **Modern Healthcare** (paywalled) have no
  legal free feeds — Healthcare Dive and Fierce Healthcare cover that beat instead.
- Journal feeds (JAMA, NEJM, Health Affairs) are abstract-only; summaries for
  those are built from title + abstract with a deep link to the article page.

## Project layout

```
config/config.yaml        ← the one config file: sources, keywords, LLM, run time
pipeline/                 ← collector → summarizer → store (+ run.py orchestrator)
docs/                     ← the PWA (named docs/ because GitHub Pages serves it)
docs/data/latest.json     ← today's batch (replaced each run)
data/seen.json            ← dedupe registry (14-day retention)
scripts/                  ← icon generator, local scheduler
.github/workflows/        ← the 6 AM CT cloud schedule
```

## Where money could sneak in (currently $0 everywhere)

- **LLM**: Gemini free tier covers ~35 articles/day comfortably. Switching
  `base_url` to Anthropic/OpenAI bills their per-token rates.
- **GitHub Actions**: free (public repo) or within the free 2,000 min/month (private).
- **GitHub Pages**: free. No servers, no databases, nothing else to pay for.
