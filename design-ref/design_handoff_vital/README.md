# Handoff: Vital — AI-Native Healthcare News App

## Overview
**Vital** is a mobile-first healthcare news reading app with AI woven into the reading
experience: AI-generated key-point summaries on every article, an "Ask this article"
contextual chat, AI-synthesized topic clusters, and a daily audio-style briefing ("Pulse").
The design is warm, editorial, and calm — serif headlines, paper-toned neutrals, one
confident accent color, and a clinical teal as a secondary signal color.

This package documents four screens (Today, Discover, Pulse, Saved) plus a full-screen
article Reader with an Ask sheet, dark mode, and three themeable accent/typography options.

---

## About the Design Files
The files in this bundle are **design references created in HTML/React-via-Babel** — runnable
prototypes that show the intended look and behavior. **They are not production code to copy
verbatim.** The Babel-in-the-browser setup, the multi-file `window`-global wiring, the iPhone
bezel frame, and the inline-style approach are all prototyping conveniences, not architectural
recommendations.

**Your task:** recreate these designs in the target codebase's existing environment, using its
established patterns and libraries. If the app is React Native / Expo, build native components.
If it's a React web app, use its component library and CSS solution (CSS Modules, Tailwind,
styled-components — whatever is already there). If no environment exists yet, choose the most
appropriate framework for a mobile news app and implement there. Translate the inline styles
into the codebase's styling system and the `window`-global components into real imports.

The iPhone frame (`ios-frame.jsx`) is **scaffolding for the prototype only** — do not port it.
On a real device the app fills the screen; the status bar and home indicator are the OS's.

---

## Fidelity
**High-fidelity (hifi).** Final colors, typography, spacing, radii, and interactions are all
specified below and in the source. Recreate the UI pixel-faithfully using the codebase's
libraries. Exact hex values, font families, and sizes are given in the Design Tokens section.

---

## Design Tokens

### Color — Light theme (default)
| Token | Hex | Use |
|---|---|---|
| `paper` | `#FAF8F3` | App background, cards |
| `paper-2` | `#F2ECE1` | Recessed surfaces, avatars, search bar |
| `paper-90` | `rgba(250,248,243,0.86)` | Blurred nav/header overlays |
| `ink` | `#1C1814` | Primary text, dark hero cards |
| `ink-2` | `#6F665B` | Secondary text, deks |
| `ink-3` | `#A89E90` | Tertiary text, inactive icons |
| `line` | `rgba(28,24,20,0.10)` | Hairline dividers, borders |
| `hair` | `rgba(28,24,20,0.05)` | Placeholder image stripes |
| `teal` | `#2E7B6E` | Secondary signal color (alt topics/clusters) |

### Color — Dark theme
| Token | Hex |
|---|---|
| `paper` | `#14110C` |
| `paper-2` | `#211C15` |
| `paper-90` | `rgba(20,17,12,0.82)` |
| `ink` | `#F3EEE5` |
| `ink-2` | `#A89E8F` |
| `ink-3` | `#6E6557` |
| `line` | `rgba(243,238,229,0.12)` |
| `hair` | `rgba(243,238,229,0.06)` |
| `teal` | `#5FB3A3` |

### Accent color (`--clay`) — user-themeable, default **Clay**
| Name | Hex |
|---|---|
| Clay (default) | `#C15E3B` |
| Teal | `#2E7B6E` |
| Indigo | `#5856CE` |
| Plum | `#9C4A7C` |

**Derived accent tints** (computed with CSS `color-mix`, recompute per accent + theme):
- `clay-soft` = accent mixed **13%** into `paper` — AI summary card fill, suggestion chips
- `clay-line` = accent mixed **30%** into `paper` — AI card border, Ask pill border
- `clay-bright` = accent mixed **68–78%** with white — accent text on dark hero cards
- `teal-soft` = teal mixed **13%** into `paper`
- On dark `ink` hero cards: secondary text = `paper` at 60% alpha; faint tracks = `paper` at 22% alpha

### Typography
| Role | Family | Notes |
|---|---|---|
| Headlines / body copy (serif) | **Newsreader** | themeable: Newsreader / Spectral / Domine. Request **without** the `opsz` axis (Google Fonts `opsz` variable build has a line-break/paint metric mismatch that causes overlap). |
| UI / labels / chat (sans) | **Hanken Grotesk** | weights 400/500/600/700 |
| Category labels, meta, mono accents | **JetBrains Mono** | weights 500/600, uppercase, letter-spacing ~0.12–0.14em |

**Type scale (px / line-height / weight / letter-spacing):**
- App title (h1): 30 / 1.0 / 500 / -0.02em — serif
- Article H1 (reader): 30 / 1.1 / 500 / -0.02em — serif
- Lead card H2: 26 / 1.12 / 500 / -0.015em — serif
- Hero card title: 25–27 / 1.15 / 500 / -0.01em — serif
- Section title: 22 / 1.0 / 500 / -0.015em — serif
- Cluster title: 22 / 1.15 / 500 / -0.015em — serif
- Row card H3: 18.5 / 1.2 / 500 / -0.01em — serif
- Reader body paragraph: 18 / 1.62 / 400 — serif
- Pulse list H4: 17 / 1.25 / 500 / -0.01em — serif (⚠️ **no** `text-wrap: pretty` here)
- Dek (italic): 16–17.5 / 1.45 / 400 italic — serif
- Body / UI text: 14–15 / 1.5–1.55 / 400–600 — sans
- Category label (mono): 11 / 600 / 0.14em / uppercase
- Meta mono: 10.5–13 / 500–600

### Spacing, radius, shadow
- Screen horizontal padding: **20px**
- Card inner padding: **18–22px**
- Gaps between feed sections: **20–22px**; between list rows: **20px** with a 1px `line` divider
- Border radius: hero/player cards **24px**, image/cluster cards **18–20px**, chips & pills **999px**, small thumbnails **12px**, avatars **999px**
- Bottom-sheet radius: **26px** top corners
- Shadows: bottom-sheet `0 -12px 40px rgba(0,0,0,0.18)`; floating Ask pill `0 8px 28px rgba(0,0,0,0.12)`
- Nav & headers use `backdrop-filter: blur(14–16px)` over `paper-90`

### Motion
- Screen entrance: 0.42s `cubic-bezier(.4,0,.2,1)`, translateY(10px)→0 (keep content at full opacity throughout — never fade from 0, so it's robust to throttled tabs)
- Reader push-in: translateX(100%)→0, 0.36s `cubic-bezier(.32,.72,0,1)`
- Ask sheet: translateY(101%)→0, 0.38s `cubic-bezier(.32,.72,0,1)`; scrim fades 0→0.32 alpha
- AI key-points expand/collapse: `grid-template-rows: 0fr→1fr`, 0.32s
- Pulse waveform bars: 0.9s ease-in-out scaleY loop, staggered 0.04s per bar
- "Thinking" dots: 1s loop, staggered 0.16s
- Respect `prefers-reduced-motion: reduce` (disable looping + entrance animations)
- All icon buttons: scale to 0.92 on press

---

## Screens / Views

### 1. Today (home feed)
- **Purpose:** Personalized daily feed; entry point to briefing and articles.
- **Layout:** Vertical scroll. Sticky blurred header (kicker date + "Good morning" + user avatar
  "N" pill). Then: **Briefing hero** (full-width dark `ink` card, 24px radius, accent blurred
  glow top-right, "Your morning briefing" mono kicker, 25px serif promo line, accent "Play
  briefing" pill + "Updated 6:40 AM"). Then a horizontally-scrolling **topic chip row**
  ("For You" + 8 topics; active chip = filled `ink`). Then a **lead story card** (208px
  placeholder image, topic label, 26px serif headline, italic dek, meta row + bookmark). Then
  **row cards** (text left, 84px square thumbnail right) separated by 1px dividers.
- **Tapping the hero** navigates to the Pulse tab. **Tapping any story** opens the Reader.
- **Topic chips** filter the feed by `article.topic`.

### 2. Reader (full-screen overlay)
- **Purpose:** Read a full article with AI assistance.
- **Layout:** Slides in from the right over the app. Blurred top bar: back button (left),
  share + bookmark icon buttons (right), with a 2px **reading-progress bar** (accent fill,
  tracks scroll). Body: topic label, 30px serif H1, italic dek, meta row + author byline,
  220px placeholder image, then the **AI key-points card** (see component below, expanded by
  default), then serif body paragraphs (18px / 1.62), then a source footer line.
- **Floating "Ask about this article" pill** pinned bottom (blurred, accent sparkle icon,
  up-arrow). Tapping opens the Ask sheet; the pill fades out while the sheet is open.

### 3. Ask sheet (bottom sheet over Reader)
- **Purpose:** Contextual Q&A about the current article.
- **Layout:** Bottom sheet (max-height 82%, 26px top radius, grab handle). Header: accent
  sparkle + "Ask this article" + close button. Scrollable message area (empty state explains
  the assistant has read the article). **Suggestion chips** ("Who funded this study?", "How
  strong is the evidence?", "What's the catch?") in a `clay-soft` pill style. Input row at
  bottom: rounded text field + circular accent send button (disabled/greyed when empty).
- **Messages:** user bubbles are right-aligned filled `ink`; AI replies are left-aligned, no
  bubble, prefixed by a small "Vital AI" mono badge. A 3-dot "thinking" indicator shows for
  ~1s before each AI reply.

### 4. Discover
- **Purpose:** Explore AI-clustered topics and browse categories.
- **Layout:** Search bar (pill, `paper-2`, magnifier + placeholder — visual only in prototype).
  "Trending clusters" section ("Synthesized by Vital AI" kicker): **cluster cards** (story
  count + trend icon, a 5-bar **pulse meter**, 22px serif label, AI synthesis sentence with
  sparkle, footer with overlapping source-initial avatars + "N outlets" + arrow). Then "Browse
  by topic": 2-column grid of topic tiles with alternating clay/teal arrows.

### 5. Pulse (daily briefing)
- **Purpose:** Audio-style daily briefing with synced transcript.
- **Layout:** Dark `ink` **player card** ("Daily Pulse" mono kicker, 27px serif "Your 5-minute
  briefing", date + story count, **animated 42-bar waveform**, circular accent play/pause,
  progress bar + mono time `0:00 / -5:00`). Below: "In this briefing" numbered list (mono
  index, topic label, serif H4 headline, source · minutes). When playing, the active item
  shows a "● NOW" accent marker and its index turns accent-colored; the highlight advances
  with elapsed time (5-min / 300s total). Tapping an item opens the Reader.

### 6. Saved
- **Purpose:** Bookmarked articles library.
- **Layout:** Reuses the Today **row card**. Empty state: bookmark glyph in a rounded
  `paper-2` tile, "Nothing saved yet" serif heading, helper text.

### Bottom navigation (all main screens)
- 4 tabs: **Today** (lines icon), **Discover** (compass), **Pulse** (pulse/EKG), **Saved**
  (bookmark — fills when active). Blurred bar over `paper-90`, top hairline. Active tab = accent
  color, label weight 700; inactive = `ink-3`. ~26px bottom padding for the home indicator.

---

## Interactions & Behavior
- **Navigation:** Tab bar swaps the main screen (resets scroll to top). Reader and Ask sheet are
  overlays on top of the current screen, not separate routes (back returns to the prior feed).
- **Bookmarking:** Toggling the bookmark on any card or in the Reader adds/removes the article
  from Saved. State is shared app-wide (a Set of article IDs). In production, persist this
  (localStorage / async storage / backend).
- **Topic filter:** "For You" shows all; any topic filters `articles` by exact `topic` match.
- **Ask answers:** In the prototype, answers are generated locally by keyword-matching the
  question (funding / evidence / catch / eli5) and synthesizing from the article's `keyPoints`.
  **In production, wire this to your real LLM/RAG endpoint** scoped to the article text. The
  ~1s "thinking" delay simulates latency — replace with real streaming.
- **Pulse playback:** A 300-second timer drives the progress bar, waveform fill, and "NOW"
  highlight. In production, bind to a real audio element's `timeupdate`.
- **Reading progress:** Computed from the reader scroll container's `scrollTop / (scrollHeight - clientHeight)`.

## State Management
- `activeTab`: 'today' | 'discover' | 'pulse' | 'saved'
- `activeTopic`: 'For You' | one of 8 topics
- `savedIds`: Set<string> of bookmarked article IDs (persist this)
- `openArticle`: the article object shown in the Reader, or null
- `readerVisible`: boolean driving the slide-in transform
- Reader-local: `scrollProgress` (0–1), `askOpen` (boolean)
- Ask-local: `messages[]` ({role:'user'|'ai', text}), `inputValue`, `isThinking`
- Pulse-local: `isPlaying`, `elapsedSeconds`, derived `activeIndex`
- Theme (from Tweaks, prototype-only): `dark` (bool), `accent` (Clay/Teal/Indigo/Plum),
  `serif` (Newsreader/Spectral/Domine). In production these map to your theming system; dark
  mode should follow OS preference by default.

## Data model
See `src/data.jsx`. **All content is invented/original** (fictional outlets like "MedDispatch",
"BioFront"; fictional authors). Replace with your real content source. Shapes:
```
Article { id, topic, tone:'clay'|'teal', title, dek, source, author, time, read(min),
          image(caption), keyPoints[3], body[paragraphs] }
Cluster { id, label, count, tone, synth, sources[], pulse(0–100) }
Topics:  string[8]
```
`tone` selects clay vs teal as the per-item accent (visual variety only).

## Assets
- **No bitmap images.** Article/cluster imagery is rendered as **diagonal-striped placeholders**
  with a mono caption describing the intended photo (e.g. "CT scan on a hospital monitor").
  Replace these with real photography — the placeholder component marks every slot and its
  intended subject.
- **Icons:** all custom inline SVG (24×24, `currentColor` stroke) in `src/icons.jsx` — today,
  compass, pulse, bookmark, search, back, share, send, play/pause, clock, plus, close, arrows,
  chevron, layers, trend, globe, and a custom AI **sparkle**. Swap for your icon library
  (Lucide/SF Symbols/etc.) keeping the sparkle as the "AI" signifier.
- **Fonts:** Newsreader, Spectral, Domine, Hanken Grotesk, JetBrains Mono — all Google Fonts.

## Files (in this bundle)
- `Vital — Healthcare News.html` — entry point: fonts, CSS theme tokens, script load order. **Open this to run the prototype.**
- `src/app.jsx` — app shell: header, bottom nav, routing, reader/transition orchestration, Tweaks panel, theme variables.
- `src/data.jsx` — all content (articles, clusters, topics).
- `src/icons.jsx` — inline SVG icon set + sparkle.
- `src/ui.jsx` — shared atoms: TopicLabel, Photo (placeholder), MetaRow, AIBadge, **KeyPoints** (AI summary card), IconBtn.
- `src/screens-home.jsx` — Today: BriefingHero, ChipRow, LeadCard, RowCard, SaveButton.
- `src/screens-reader.jsx` — Reader + AskSheet (incl. the local answer logic to replace with a real LLM call).
- `src/screens-more.jsx` — Discover, Pulse, Saved, SectionTitle.
- `src/ios-frame.jsx` — **prototype-only** iPhone bezel. Do not port.
- `src/tweaks-panel.jsx` — **prototype-only** theming panel. Do not port.

### How to run the prototype locally
Because it loads `.jsx` over `<script src>`, serve the folder (don't open via `file://`):
`cd design_handoff_vital && python3 -m http.server 8000` → open `http://localhost:8000/` and
click the HTML file. (Needs internet for the React/Babel/font CDNs.)
