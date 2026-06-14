/* Vital — Healthcare News
   Vanilla-JS implementation of the Vital design handoff: Today / Discover /
   Pulse / Saved tabs, slide-in Reader, and the "Ask this article" sheet.
   Data comes from the daily pipeline batch (data/latest.json). */

"use strict";

const CENTRAL_TZ = "America/Chicago";

/* ============================== icons =================================== */
/* 24x24 line icons, stroke = currentColor — ported from the handoff set. */

function icon(name, size = 24, stroke = 2) {
  const paths = {
    today: '<path d="M4 5h16M4 12h16M4 19h10"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5 5-2z" fill="currentColor" stroke="none"/>',
    pulse: '<path d="M3 12h3l2.5-7 4 14L16 9l1.5 3H21"/>',
    bookmark: '<path d="M6 4h12v16l-6-4-6 4V4z"/>',
    bookmarkFill: '<path d="M6 4h12v16l-6-4-6 4V4z" fill="currentColor"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/>',
    document: '<path d="M7 3h7l5 5v13a0 0 0 01 0 0H7a1 1 0 01-1-1V4a1 1 0 011-1z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/>',
    trash: '<path d="M4 7h16M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2M6 7l1 13a1 1 0 001 1h8a1 1 0 001-1l1-13"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    share: '<path d="M12 15V3M8 7l4-4 4 4"/><path d="M5 12v7a1 1 0 001 1h12a1 1 0 001-1v-7"/>',
    send: '<path d="M5 12l14-7-5 14-3-5-6-2z"/>',
    play: '<path d="M7 4l13 8-13 8V4z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/>',
    seekBack: '<path d="M21 5l-8 7 8 7z" fill="currentColor" stroke="none"/><path d="M13 5l-8 7 8 7z" fill="currentColor" stroke="none"/>',
    seekFwd: '<path d="M3 5l8 7-8 7z" fill="currentColor" stroke="none"/><path d="M11 5l8 7-8 7z" fill="currentColor" stroke="none"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M16 7h5v5"/>',
  };
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", stroke);
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.innerHTML = paths[name] || "";
  return svg;
}

/* The AI sparkle — 4-point star + twinkle, filled. */
function sparkle(size = 24) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "currentColor");
  svg.innerHTML =
    '<path d="M12 2c.4 4.6 2.4 6.6 7 7-4.6.4-6.6 2.4-7 7-.4-4.6-2.4-6.6-7-7 4.6-.4 6.6-2.4 7-7z"/>' +
    '<path d="M19 14c.2 2 .9 2.8 3 3-2.1.2-2.8.9-3 3-.2-2-.9-2.8-3-3 2.1-.2 2.8-.9 3-3z" opacity="0.7"/>';
  return svg;
}

/* ============================== helpers ================================= */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function shortTopic(name) {
  return name === "Healthcare Administration" ? "Administration"
       : name === "Policy & Regulation" ? "Policy"
       : name;
}

/* tone alternates clay/teal for visual variety, like the handoff data */
function toneFor(article) {
  return state.toneMap.get(article.url) || "clay";
}

function relTime(iso) {
  if (!iso) return "today";
  const mins = (Date.now() - new Date(iso).getTime()) / 6e4;
  if (mins < 60) return `${Math.max(1, Math.round(mins))}m`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / (60 * 24))}d`;
}

function fmtKickerDate(iso) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CENTRAL_TZ, weekday: "long", month: "long", day: "numeric",
  }).formatToParts(new Date(iso));
  const get = (t) => (parts.find((p) => p.type === t) || {}).value || "";
  return `${get("weekday")} · ${get("month")} ${get("day")}`;
}

function fmtUpdated(iso) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: CENTRAL_TZ, hour: "numeric", minute: "2-digit",
  }).format(new Date(iso));
}

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: CENTRAL_TZ, hour: "numeric", hour12: false,
  }).format(new Date()));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/* ============================== state =================================== */

const state = {
  batch: null,
  articles: [],          // flattened, score order preserved within categories
  topics: [],            // category names present
  tab: "today",
  topic: "For You",
  saved: new Set(JSON.parse(localStorage.getItem("vital-saved") || "[]")),
  toneMap: new Map(),
  openArticle: null,
  pulse: { playing: false, elapsed: 0, total: 0, segments: [], segIndex: 0,
           timer: null, gen: 0, audio: null, manifest: null },
  search: "",
  webSearch: { query: "", status: "idle", results: [], overview: "", error: "", seq: 0 },
  research: { query: "", mode: "quick", format: "report", status: "idle",
              report: "", sources: [], generated_at: null, error: "", seq: 0 },
  reports: JSON.parse(localStorage.getItem("vital-reports") || "[]"),
};

function persistSaved() {
  localStorage.setItem("vital-saved", JSON.stringify([...state.saved]));
}

function toggleSave(article) {
  if (state.saved.has(article.url)) state.saved.delete(article.url);
  else state.saved.add(article.url);
  persistSaved();
  renderScreen(false);
  syncReaderSave();
}

const HEADERS = {
  today: () => ({ kicker: `Vital News · ${fmtKickerDate(state.batch.generated_at)}`, title: greeting() }),
  discover: () => ({ kicker: "Explore", title: "Discover" }),
  pulse: () => ({ kicker: "Daily", title: "Pulse" }),
  search: () => ({ kicker: "Live web", title: "Search" }),
  research: () => ({ kicker: "Synthesized", title: "Research" }),
  saved: () => ({ kicker: "Library", title: "Saved" }),
};

const TABS = [
  { id: "today", label: "Today", icon: "today" },
  { id: "discover", label: "Discover", icon: "compass" },
  { id: "pulse", label: "Pulse", icon: "pulse" },
  { id: "search", label: "Search", icon: "search" },
  { id: "research", label: "Research", icon: "document" },
  { id: "saved", label: "Saved", icon: "bookmark" },
];

/* ============================ shared atoms ============================== */

function topicLabel(article, tappable = true) {
  const tone = toneFor(article);
  const cls = "topic-label" + (tone === "teal" ? " teal" : "");
  if (!tappable) return el("span", cls, shortTopic(article.category));
  /* tapping a topic tag runs a live web search for that topic */
  const btn = el("button", cls + " tl-tap", shortTopic(article.category));
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    runWebSearch(article.category);
  });
  return btn;
}

function photo({ caption, height, round, tone, extraClass }) {
  const ph = el("div", "photo" + (tone === "teal" ? " teal" : "") + (extraClass ? " " + extraClass : ""));
  if (height) ph.style.height = height + "px";
  if (round) ph.style.borderRadius = round + "px";
  if (caption) {
    const cap = el("div", "caption");
    cap.appendChild(el("span", "dot"));
    cap.appendChild(el("span", "", caption));
    ph.appendChild(cap);
  }
  return ph;
}

function metaRow(article) {
  const meta = el("div", "meta-row");
  meta.appendChild(el("span", "src", article.source));
  meta.appendChild(el("span", "sep", "·"));
  meta.appendChild(el("span", "", relTime(article.published)));
  return meta;
}

function aiBadge(label) {
  const badge = el("div", "ai-badge");
  badge.appendChild(sparkle(14));
  badge.appendChild(el("span", "", label));
  return badge;
}

function keyPointsCard(points) {
  const card = el("div", "keypoints");
  card.appendChild(aiBadge("What you need to know"));
  const list = el("div", "kp-list");
  for (const p of points) {
    const item = el("div", "kp-item");
    item.appendChild(el("span", "bullet"));
    item.appendChild(el("span", "", p));
    list.appendChild(item);
  }
  card.appendChild(list);
  return card;
}

function saveButton(article, small) {
  const btn = el("button", "save-btn" + (state.saved.has(article.url) ? " saved" : ""));
  btn.setAttribute("aria-label", "Save story");
  btn.appendChild(state.saved.has(article.url)
    ? icon("bookmarkFill", small ? 18 : 20)
    : icon("bookmark", small ? 18 : 20, 1.8));
  btn.addEventListener("click", (e) => { e.stopPropagation(); toggleSave(article); });
  return btn;
}

function sectionTitle(kicker, title) {
  const wrap = el("div");
  if (kicker) wrap.appendChild(el("span", "section-title-kicker", kicker));
  wrap.appendChild(el("h2", "section-title", title));
  return wrap;
}

/* ============================== Today =================================== */

function briefingHero() {
  const hero = el("button", "hero");
  hero.appendChild(el("div", "glow"));
  const inner = el("div", "hero-inner");

  const kick = el("div", "hero-kicker");
  kick.appendChild(sparkle(15));
  kick.appendChild(el("span", "", "Your morning briefing"));
  inner.appendChild(kick);

  const n = Math.min(state.articles.length, 10);
  inner.appendChild(el("div", "hero-line",
    `${n} stories, synthesized for you in a five-minute read.`));

  const foot = el("div", "hero-foot");
  const pill = el("span", "play-pill");
  pill.appendChild(icon(state.pulse.playing ? "pause" : "play", 15));
  pill.appendChild(document.createTextNode(state.pulse.playing ? " Playing briefing" : " Play briefing"));
  foot.appendChild(pill);
  foot.appendChild(el("span", "hero-updated",
    `Updated ${fmtUpdated(state.batch.generated_at)}`));
  inner.appendChild(foot);

  hero.appendChild(inner);
  hero.addEventListener("click", () => {
    goTab("pulse");
    if (!state.pulse.playing) togglePulse();
  });
  return hero;
}

function chipRow() {
  const row = el("div", "chip-row no-sb");
  for (const t of ["For You", ...state.topics]) {
    const chip = el("button", "chip" + (state.topic === t ? " on" : ""),
      t === "For You" ? t : shortTopic(t));
    chip.addEventListener("click", () => {
      state.topic = t;
      renderScreen(false);
    });
    row.appendChild(chip);
  }
  return row;
}

function leadCard(article) {
  const card = el("div", "lead-card");
  card.appendChild(photo({
    caption: article.source, height: 208, round: 18, tone: toneFor(article),
  }));
  const body = el("div");
  body.style.marginTop = "14px";
  body.appendChild(topicLabel(article));
  body.appendChild(el("h2", "", article.headline || article.title));
  if (article.why_it_matters) body.appendChild(el("p", "dek", article.why_it_matters));
  const foot = el("div", "lead-foot");
  foot.appendChild(metaRow(article));
  foot.appendChild(saveButton(article));
  body.appendChild(foot);
  card.appendChild(body);
  card.addEventListener("click", () => openReader(article));
  return card;
}

function rowCard(article) {
  const card = el("div", "row-card");
  const main = el("div", "row-main");
  main.appendChild(topicLabel(article));
  main.appendChild(el("h3", "", article.headline || article.title));
  const foot = el("div", "row-foot");
  foot.appendChild(metaRow(article));
  foot.appendChild(saveButton(article, true));
  main.appendChild(foot);
  card.appendChild(main);
  card.appendChild(photo({ tone: toneFor(article), extraClass: "thumb" }));
  card.addEventListener("click", () => openReader(article));
  return card;
}

function homeScreen() {
  const home = el("div", "home");

  const heroWrap = el("div", "pad-x");
  heroWrap.appendChild(briefingHero());
  home.appendChild(heroWrap);

  home.appendChild(chipRow());

  const feed = state.topic === "For You"
    ? state.articles
    : state.articles.filter((a) => a.category === state.topic);

  const leadWrap = el("div", "pad-x");
  if (feed.length) {
    leadWrap.appendChild(leadCard(feed[0]));
  } else {
    leadWrap.appendChild(el("p", "empty-note", "No stories in this topic yet."));
  }
  home.appendChild(leadWrap);

  if (feed.length > 1) {
    const rest = el("div", "pad-x");
    for (const article of feed.slice(1)) {
      const hr = el("div", "hairline");
      hr.style.margin = "4px 0 20px";
      rest.appendChild(hr);
      rest.appendChild(rowCard(article));
      rest.appendChild(Object.assign(el("div"), { style: "height:20px" }));
    }
    home.appendChild(rest);
  }
  return home;
}

/* ============================= Discover ================================= */

function pulseMeter(value, tone) {
  const meter = el("div", "pulse-meter" + (tone === "teal" ? " teal" : ""));
  const heights = [0.4, 0.7, 1, 0.6, 0.85];
  heights.forEach((h, i) => {
    const bar = el("span", i < Math.round((value / 100) * 5) ? "lit" : "");
    bar.style.height = (4 + h * 12 * (value / 100) + 4) + "px";
    meter.appendChild(bar);
  });
  return meter;
}

function clusterCard(cluster, i) {
  const tone = i % 2 ? "teal" : "clay";
  const card = el("button", "cluster-card" + (tone === "teal" ? " teal" : ""));

  const top = el("div", "cl-top");
  const count = el("span", "cl-count");
  count.appendChild(icon("trend", 14));
  count.appendChild(document.createTextNode(` ${cluster.count} ${cluster.count === 1 ? "story" : "stories"}`));
  top.appendChild(count);
  const maxCount = Math.max(...state.batch.clusters.map((c) => c.count), 1);
  top.appendChild(pulseMeter(Math.round((cluster.count / maxCount) * 100), tone));
  card.appendChild(top);

  card.appendChild(el("h3", "", shortTopic(cluster.label)));

  const synth = el("div", "cl-synth");
  const spark = el("span", "spark");
  spark.appendChild(sparkle(15));
  synth.appendChild(spark);
  synth.appendChild(el("p", "", cluster.synth));
  card.appendChild(synth);

  const foot = el("div", "cl-foot");
  const sources = el("div", "cl-sources");
  for (const s of cluster.sources.slice(0, 4)) {
    const av = el("span", "src-avatar", s[0]);
    av.title = s;
    sources.appendChild(av);
  }
  sources.appendChild(el("span", "cl-outlets",
    `${cluster.sources.length} ${cluster.sources.length === 1 ? "outlet" : "outlets"}`));
  foot.appendChild(sources);
  const arrow = el("span", "cl-arrow");
  arrow.appendChild(icon("arrowRight", 18));
  foot.appendChild(arrow);
  card.appendChild(foot);

  card.addEventListener("click", () => {
    state.topic = cluster.label;
    goTab("today");
  });
  return card;
}

function discoverScreen() {
  const screen = el("div", "discover");

  /* search */
  const searchWrap = el("div", "pad-x");
  const bar = el("div", "search-bar");
  bar.appendChild(icon("search", 19));
  const input = el("input");
  input.placeholder = "Search stories, topics, sources";
  input.value = state.search;
  input.addEventListener("input", () => {
    state.search = input.value;
    results.replaceChildren(...searchResults());
  });
  bar.appendChild(input);
  searchWrap.appendChild(bar);
  screen.appendChild(searchWrap);

  /* live search results */
  const results = el("div", "pad-x");
  results.replaceChildren(...searchResults());
  screen.appendChild(results);

  /* clusters */
  const clustersWrap = el("div", "pad-x");
  clustersWrap.appendChild(sectionTitle("Synthesized by Vital AI", "Trending clusters"));
  const list = el("div", "cluster-list");
  (state.batch.clusters || []).forEach((c, i) => list.appendChild(clusterCard(c, i)));
  if (!state.batch.clusters || !state.batch.clusters.length) {
    list.appendChild(el("p", "empty-note", "Clusters arrive with the next morning run."));
  }
  clustersWrap.appendChild(list);
  screen.appendChild(clustersWrap);

  /* topics */
  const topicsWrap = el("div", "pad-x");
  topicsWrap.style.paddingBottom = "8px";
  topicsWrap.appendChild(sectionTitle(null, "Browse by topic"));
  const grid = el("div", "topic-grid");
  state.topics.forEach((t, i) => {
    const tile = el("button", "topic-tile" + (i % 2 ? " teal" : ""));
    tile.appendChild(el("span", "", shortTopic(t)));
    const arrow = el("span", "t-arrow");
    arrow.appendChild(icon("arrowRight", 16));
    tile.appendChild(arrow);
    tile.addEventListener("click", () => {
      state.topic = t;
      goTab("today");
    });
    grid.appendChild(tile);
  });
  topicsWrap.appendChild(grid);
  screen.appendChild(topicsWrap);

  return screen;
}

function searchResults() {
  const q = state.search.trim().toLowerCase();
  if (!q) return [];
  const hits = state.articles.filter((a) =>
    (a.headline || a.title).toLowerCase().includes(q) ||
    a.source.toLowerCase().includes(q) ||
    a.category.toLowerCase().includes(q)).slice(0, 8);
  const nodes = [sectionTitle(null, hits.length ? "Results" : "No matches")];
  hits.forEach((a, i) => {
    if (i > 0) {
      const hr = el("div", "hairline");
      hr.style.margin = "18px 0";
      nodes.push(hr);
    } else {
      nodes.push(Object.assign(el("div"), { style: "height:14px" }));
    }
    nodes.push(rowCard(a));
  });
  return nodes;
}

/* =============================== Pulse ================================== */
/* The audio briefing has two engines:

   1. Narrated audio (preferred): the pipeline pre-generates the briefing
      with a Gemini TTS voice (data/briefing.mp3 + briefing.json manifest of
      per-story timestamps). A real <audio> element gives sample-accurate
      play/pause/seek.

   2. On-device speech (fallback, when no audio file matches today's batch):
      the Web Speech API reads the same summaries with the best installed
      system voice. SpeechSynthesis has no native seek, so each story is a
      "segment" with an estimated duration; rewind/forward re-synthesize the
      current segment from an estimated word offset. */

const synth = ("speechSynthesis" in window) ? window.speechSynthesis : null;
const PULSE_WPM = 165;     // estimated speaking rate, drives the seek bar
const PULSE_SKIP = 15;     // seconds per rewind/forward tap

/* Prefer the high-quality system voices (iOS "Enhanced"/"Premium" Siri-class
   voices, Chrome's Google voices) over the robotic default. */
let pulseVoice = null;
function pickPulseVoice() {
  if (!synth) return null;
  const voices = synth.getVoices()
    .filter((v) => v.lang && v.lang.toLowerCase().startsWith("en"));
  const score = (v) => {
    const n = v.name.toLowerCase();
    return (/premium/.test(n) ? 5 : 0) + (/enhanced/.test(n) ? 4 : 0) +
           (/natural|neural/.test(n) ? 4 : 0) + (/siri/.test(n) ? 3 : 0) +
           (/google/.test(n) ? 2 : 0) +
           (v.lang.toLowerCase() === "en-us" ? 1 : 0) + (v.localService ? 1 : 0);
  };
  return voices.sort((a, b) => score(b) - score(a))[0] || null;
}
if (synth) {
  pulseVoice = pickPulseVoice();
  if (typeof synth.addEventListener === "function") {
    synth.addEventListener("voiceschanged", () => { pulseVoice = pickPulseVoice(); });
  }
}

function briefingFeed() {
  return state.articles.slice(0, 10);
}

function fmtClock(s) {
  s = Math.max(0, Math.round(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/* ---- engine 1: pre-narrated audio file ---- */

function setupBriefingAudio(manifest) {
  const p = state.pulse;
  const audio = new Audio("data/" + manifest.audio);
  audio.preload = "metadata";
  p.audio = audio;
  p.manifest = manifest;
  p.segments = manifest.segments || [];
  p.total = manifest.duration || 1;

  audio.addEventListener("loadedmetadata", () => {
    if (isFinite(audio.duration) && audio.duration > 0) p.total = audio.duration;
    updatePulseUI();
  });
  audio.addEventListener("timeupdate", () => {
    p.elapsed = audio.currentTime;
    p.segIndex = audioSegmentIndex(p.elapsed);
    updatePulseUI();
  });
  audio.addEventListener("ended", () => {
    p.playing = false;
    p.elapsed = p.total;
    updatePulseUI();
  });
  audio.addEventListener("error", () => {
    /* audio file missing/broken — drop back to the speech engine */
    p.audio = null;
    p.manifest = null;
    p.playing = false;
    p.segments = [];
    p.total = 0;
    p.elapsed = 0;
    updatePulseUI();
  });
}

function audioSegmentIndex(t) {
  const segs = state.pulse.segments;
  let idx = 0;
  for (let i = 0; i < segs.length; i++) {
    if (t >= segs[i].start) idx = i;
  }
  return idx;
}

/* Which story row to highlight: audio segments carry the article URL
   (intro/outro have none); speech segments are the stories themselves. */
function activeFeedIndex() {
  const p = state.pulse;
  if (!p.audio) return p.segIndex;
  const seg = p.segments[p.segIndex];
  if (!seg || !seg.url) return -1;
  return briefingFeed().findIndex((a) => a.url === seg.url);
}

/* ---- engine 2: on-device speech synthesis ---- */

function buildPulseSegments() {
  let t = 0;
  return briefingFeed().map((article) => {
    const text = [article.headline || article.title, article.why_it_matters]
      .filter(Boolean).join(". ");
    const words = text.split(/\s+/).filter(Boolean).length;
    const duration = Math.max(4, (words / PULSE_WPM) * 60);
    const seg = { article, text, start: t, duration };
    t += duration;
    return seg;
  });
}

function ensurePulseSegments() {
  const p = state.pulse;
  if (p.audio || p.segments.length || !state.articles.length) return;
  p.segments = buildPulseSegments();
  p.total = Math.max(1, p.segments.reduce((sum, s) => sum + s.duration, 0));
}

function segmentAt(elapsed) {
  const segs = state.pulse.segments;
  for (let i = 0; i < segs.length; i++) {
    if (elapsed < segs[i].start + segs[i].duration || i === segs.length - 1) {
      return { index: i, seg: segs[i], offset: Math.max(0, elapsed - segs[i].start) };
    }
  }
  return { index: 0, seg: segs[0], offset: 0 };
}

function stopSpeech() {
  state.pulse.gen += 1;
  if (synth) synth.cancel();
}

function speakFrom(elapsed) {
  const p = state.pulse;
  ensurePulseSegments();
  if (!synth || !p.segments.length) return;

  elapsed = Math.max(0, Math.min(elapsed, p.total));
  stopSpeech();
  const myGen = p.gen;

  const { index, seg, offset } = segmentAt(elapsed);
  p.segIndex = index;
  p.elapsed = elapsed;

  /* estimate a character offset within the segment text to "seek" into it */
  const frac = seg.duration > 0 ? offset / seg.duration : 0;
  let charIdx = Math.min(seg.text.length, Math.round(frac * seg.text.length));
  while (charIdx > 0 && charIdx < seg.text.length && !/\s/.test(seg.text[charIdx - 1])) charIdx--;
  const spoken = seg.text.slice(charIdx).trim() || seg.text;

  const utter = new SpeechSynthesisUtterance(spoken);
  utter.rate = 1;
  if (pulseVoice) utter.voice = pulseVoice;
  utter.onboundary = (e) => {
    if (myGen !== p.gen || !p.playing || typeof e.charIndex !== "number") return;
    const f = Math.min(1, (charIdx + e.charIndex) / Math.max(1, seg.text.length));
    p.elapsed = seg.start + f * seg.duration;
    updatePulseUI();
  };
  const advance = () => {
    if (myGen !== p.gen || !p.playing) return;
    if (index < p.segments.length - 1) {
      speakFrom(seg.start + seg.duration);
    } else {
      p.playing = false;
      p.elapsed = p.total;
      clearInterval(p.timer);
      updatePulseUI();
    }
  };
  utter.onend = advance;
  utter.onerror = (e) => {
    if (e.error !== "canceled" && e.error !== "interrupted") advance();
  };
  synth.speak(utter);
}

function startPulseTicker() {
  const p = state.pulse;
  clearInterval(p.timer);
  p.timer = setInterval(() => {
    if (!p.playing) return;
    const seg = p.segments[p.segIndex];
    if (seg) p.elapsed = Math.min(seg.start + seg.duration - 0.05, p.elapsed + 1);
    updatePulseUI();
  }, 1000);
}

/* ---- shared controls (branch per engine) ---- */

function togglePulse() {
  const p = state.pulse;
  if (p.audio) {
    if (p.playing) {
      p.playing = false;
      p.audio.pause();
    } else {
      if (p.elapsed >= p.total - 0.25) p.audio.currentTime = 0;
      p.playing = true;
      p.audio.play().catch(() => { p.playing = false; updatePulseUI(); });
    }
    updatePulseUI();
    return;
  }
  ensurePulseSegments();
  if (!synth || !p.segments.length) return;
  if (p.playing) {
    p.playing = false;
    stopSpeech();
    clearInterval(p.timer);
  } else {
    if (p.elapsed >= p.total) { p.elapsed = 0; p.segIndex = 0; }
    p.playing = true;
    speakFrom(p.elapsed);
    startPulseTicker();
  }
  updatePulseUI();
}

function seekPulseTo(target) {
  const p = state.pulse;
  if (p.audio) {
    target = Math.max(0, Math.min(p.total, target));
    p.audio.currentTime = target;
    p.elapsed = target;
    p.segIndex = audioSegmentIndex(target);
    updatePulseUI();
    return;
  }
  ensurePulseSegments();
  if (!p.segments.length) return;
  target = Math.max(0, Math.min(p.total, target));
  if (p.playing) speakFrom(target);
  else {
    p.elapsed = target;
    p.segIndex = segmentAt(target).index;
  }
  updatePulseUI();
}

function seekPulse(deltaSeconds) {
  seekPulseTo(state.pulse.elapsed + deltaSeconds);
}

function pulseScreen() {
  ensurePulseSegments();
  const screen = el("div");
  const feed = briefingFeed();
  const { total } = state.pulse;

  /* player card */
  const playerWrap = el("div", "pad-x");
  playerWrap.style.paddingBottom = "4px";
  const player = el("div", "player");

  const kick = el("div", "hero-kicker");
  kick.appendChild(sparkle(15));
  kick.appendChild(el("span", "", "Daily Pulse"));
  player.appendChild(kick);

  player.appendChild(el("div", "p-title", "Your audio briefing"));
  const voiceNote = state.pulse.audio
    ? ` · AI voice (${state.pulse.manifest.voice})`
    : synth ? " · on-device voice" : " · voice unavailable in this browser";
  player.appendChild(el("div", "p-sub",
    `${fmtKickerDate(state.batch.generated_at).replace(" · ", ", ")} · ${feed.length} stories${voiceNote}`));

  const wave = el("div", "waveform");
  for (let i = 0; i < 42; i++) {
    const bar = el("span");
    bar.style.height = (8 + (Math.sin(i * 1.3) * 0.5 + 0.5) * 26) + "px";
    bar.style.animationDelay = (i * 0.04) + "s";
    bar.dataset.i = i;
    wave.appendChild(bar);
  }
  player.appendChild(wave);

  const controls = el("div", "p-controls");

  const buttons = el("div", "p-buttons");

  const backBtn = el("button", "p-skip");
  backBtn.setAttribute("aria-label", `Rewind ${PULSE_SKIP} seconds`);
  backBtn.appendChild(icon("seekBack", 26));
  backBtn.appendChild(el("span", "amt", String(PULSE_SKIP)));
  backBtn.addEventListener("click", () => seekPulse(-PULSE_SKIP));
  buttons.appendChild(backBtn);

  const playBtn = el("button", "p-play");
  playBtn.setAttribute("aria-label", state.pulse.playing ? "Pause briefing" : "Play briefing");
  playBtn.appendChild(icon(state.pulse.playing ? "pause" : "play", 22));
  playBtn.addEventListener("click", togglePulse);
  buttons.appendChild(playBtn);

  const fwdBtn = el("button", "p-skip");
  fwdBtn.setAttribute("aria-label", `Forward ${PULSE_SKIP} seconds`);
  fwdBtn.appendChild(icon("seekFwd", 26));
  fwdBtn.appendChild(el("span", "amt", String(PULSE_SKIP)));
  fwdBtn.addEventListener("click", () => seekPulse(PULSE_SKIP));
  buttons.appendChild(fwdBtn);

  controls.appendChild(buttons);

  const track = el("div", "p-track");
  const barHit = el("div", "p-bar-hit");
  const barOuter = el("div", "p-bar");
  const fill = el("div", "fill");
  barOuter.appendChild(fill);
  barHit.appendChild(barOuter);
  barHit.addEventListener("click", (e) => {
    const rect = barOuter.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekPulseTo(frac * state.pulse.total);
  });
  track.appendChild(barHit);
  const times = el("div", "p-times");
  times.appendChild(el("span", "", "0:00"));
  times.appendChild(el("span", "", `-${fmtClock(total)}`));
  track.appendChild(times);
  controls.appendChild(track);
  player.appendChild(controls);

  playerWrap.appendChild(player);
  screen.appendChild(playerWrap);

  /* transcript list */
  const listWrap = el("div", "pad-x");
  listWrap.style.padding = "20px 20px 8px";
  listWrap.appendChild(sectionTitle(null, "In this briefing"));
  const list = el("div");
  list.style.marginTop = "8px";
  feed.forEach((a, i) => {
    const item = el("button", "pulse-item");
    item.dataset.i = i;
    item.appendChild(el("span", "idx", String(i + 1).padStart(2, "0")));
    const main = el("div", "pi-main");
    const top = el("div", "pi-top");
    top.appendChild(topicLabel(a));
    top.appendChild(el("span", "now-tag", "● NOW")).hidden = true;
    main.appendChild(top);
    main.appendChild(el("h4", "", a.headline || a.title));
    main.appendChild(el("div", "pi-meta", `${a.source} · ${relTime(a.published)}`));
    item.appendChild(main);
    item.addEventListener("click", () => openReader(a));
    list.appendChild(item);
  });
  listWrap.appendChild(list);
  screen.appendChild(listWrap);

  requestAnimationFrame(updatePulseUI);
  return screen;
}

function updatePulseUI() {
  if (state.tab !== "pulse") return;
  const p = state.pulse;
  const screen = document.getElementById("screen");

  const playBtn = screen.querySelector(".p-play");
  if (playBtn) {
    playBtn.replaceChildren(icon(p.playing ? "pause" : "play", 22));
    playBtn.setAttribute("aria-label", p.playing ? "Pause briefing" : "Play briefing");
  }

  const fill = screen.querySelector(".p-bar .fill");
  if (fill) fill.style.width = (p.elapsed / p.total * 100) + "%";

  const times = screen.querySelectorAll(".p-times span");
  if (times.length === 2) {
    times[0].textContent = fmtClock(p.elapsed);
    times[1].textContent = `-${fmtClock(p.total - p.elapsed)}`;
  }

  screen.querySelectorAll(".waveform span").forEach((bar) => {
    const i = Number(bar.dataset.i);
    bar.classList.toggle("played", (i / 42) < (p.elapsed / p.total));
    bar.classList.toggle("wave-bar", p.playing);
  });

  const active = activeFeedIndex();
  screen.querySelectorAll(".pulse-item").forEach((item) => {
    const on = Number(item.dataset.i) === active && p.playing;
    item.classList.toggle("now", on);
    const tag = item.querySelector(".now-tag");
    if (tag) tag.hidden = !on;
  });
}

/* =============================== Saved ================================== */

function savedScreen() {
  const items = state.articles.filter((a) => state.saved.has(a.url));
  if (!items.length) {
    const empty = el("div", "saved-empty");
    const glyph = el("div", "glyph");
    glyph.appendChild(icon("bookmark", 26, 1.6));
    empty.appendChild(glyph);
    empty.appendChild(el("h3", "", "Nothing saved yet"));
    empty.appendChild(el("p", "", "Tap the bookmark on any story to keep it here for later."));
    return empty;
  }
  const wrap = el("div", "pad-x");
  items.forEach((a, i) => {
    if (i > 0) {
      const hr = el("div", "hairline");
      hr.style.margin = "20px 0";
      wrap.appendChild(hr);
    }
    wrap.appendChild(rowCard(a));
  });
  return wrap;
}

/* =============================== Search ================================= */
/* Live search across PubMed (NCBI E-utilities) and Google News RSS — both
   free and keyless. The browser can't fetch cross-origin RSS/XML, so the
   local server's /api/search proxy queries both, merges, dedupes, and
   scopes every query to healthcare. A Gemini overview paragraph loads after
   the results; if it fails, the results stand alone. */

const SEARCH_SUGGESTIONS = ["Medicare policy", "hospital staffing", "value-based care"];

async function runWebSearch(query) {
  query = (query || "").trim();
  if (!query) return;
  const ws = state.webSearch;
  ws.query = query;
  ws.status = "loading";
  ws.results = [];
  ws.overview = "";
  ws.error = "";
  const seq = ++ws.seq;
  if (state.tab !== "search") goTab("search");
  else renderScreen(false);

  let payload;
  try {
    const resp = await fetch(`api/search?q=${encodeURIComponent(query)}`,
      { cache: "no-store" });
    payload = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(payload.message ||
        "Search is unavailable right now — try again in a moment.");
    }
  } catch (err) {
    if (seq !== ws.seq) return;
    ws.status = "error";
    ws.error = err.message || "Couldn't reach search.";
    if (state.tab === "search") renderScreen(false);
    return;
  }
  if (seq !== ws.seq) return;

  ws.results = (payload.results || []).filter((r) => r.title && r.url);
  ws.status = ws.results.length ? "done" : "empty";
  if (state.tab === "search") renderScreen(false);

  if (ws.results.length) fetchOverview(query, ws.results, seq);
}

async function fetchOverview(query, results, seq) {
  const ws = state.webSearch;
  try {
    const resp = await fetch("api/overview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({
        query,
        items: results.slice(0, 8).map((r) => ({ title: r.title, snippet: r.snippet })),
      }),
    });
    if (!resp.ok) return;             // overview is best-effort
    const data = await resp.json();
    if (seq !== ws.seq || !data.text) return;
    ws.overview = data.text;
    if (state.tab === "search") renderScreen(false);
  } catch (e) { /* skip silently per spec */ }
}

function queryWords(query) {
  return query.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
}

function relevanceFor(query, r) {
  const words = queryWords(query);
  if (!words.length) return "medium";
  const title = r.title.toLowerCase();
  const hits = words.filter((w) => title.includes(w)).length;
  return hits >= Math.ceil(words.length / 2) ? "high" : "medium";
}

/* Build the snippet with query terms wrapped in <mark> — DOM nodes only,
   never innerHTML, since this is third-party text. */
function highlightedSnippet(text, query) {
  const p = el("p", "ws-snippet");
  const words = queryWords(query);
  if (!words.length || !text) {
    p.textContent = text || "";
    return p;
  }
  const re = new RegExp(`(${words.map((w) =>
    w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  for (const part of text.split(re)) {
    if (re.test(part)) {
      re.lastIndex = 0;
      p.appendChild(el("mark", "ws-hl", part));
    } else {
      p.appendChild(document.createTextNode(part));
    }
    re.lastIndex = 0;
  }
  return p;
}

function searchResultCard(r, i) {
  const card = el("button", "ws-card ws-in");
  card.style.animationDelay = (Math.min(i, 12) * 0.05) + "s";

  const top = el("div", "ws-top");
  top.appendChild(el("span", "ws-src", r.source));
  const rel = relevanceFor(state.webSearch.query, r);
  top.appendChild(el("span", `rel-chip ${rel}`, rel === "high" ? "Strong match" : "Match"));
  card.appendChild(top);

  card.appendChild(el("h3", "", r.title));
  card.appendChild(highlightedSnippet(r.snippet, state.webSearch.query));

  const meta = el("div", "ws-meta");
  meta.appendChild(el("span", "", r.age || relTime(r.published)));
  card.appendChild(meta);

  card.addEventListener("click", () => openReader({
    source: r.source,
    url: r.url,
    title: r.title,
    headline: r.title,
    published: r.published,
    category: "Search",
    excerpt: r.snippet,
    takeaways: [],
    why_it_matters: "",
    related_links: [],
  }));
  return card;
}

function searchScreen() {
  const ws = state.webSearch;
  const screen = el("div", "ws pad-x");

  /* input row */
  const bar = el("div", "search-bar ws-bar");
  bar.appendChild(icon("search", 19));
  const input = el("input");
  input.placeholder = "Search healthcare news…";
  input.value = ws.query;
  input.enterKeyHint = "search";
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") runWebSearch(input.value);
  });
  bar.appendChild(input);
  const go = el("button", "ws-go", "Search");
  go.addEventListener("click", () => runWebSearch(input.value));
  bar.appendChild(go);
  screen.appendChild(bar);

  const body = el("div", "ws-body");
  screen.appendChild(body);

  if (ws.status === "idle") {
    body.appendChild(el("p", "ws-hint",
      "Search live healthcare coverage. Sources: PubMed + Google News."));
    const sugg = el("div", "ws-suggest");
    for (const s of SEARCH_SUGGESTIONS) {
      const chip = el("button", "chip", s);
      chip.addEventListener("click", () => runWebSearch(s));
      sugg.appendChild(chip);
    }
    body.appendChild(sugg);

  } else if (ws.status === "loading") {
    for (let i = 0; i < 3; i++) {
      const sk = el("div", "ws-skel");
      sk.appendChild(el("div", "l w40"));
      sk.appendChild(el("div", "l w90"));
      sk.appendChild(el("div", "l w75"));
      body.appendChild(sk);
    }

  } else if (ws.status === "error") {
    const err = el("div", "ws-state");
    err.appendChild(el("h3", "", "Search hit a snag"));
    err.appendChild(el("p", "", ws.error));
    body.appendChild(err);

  } else if (ws.status === "empty") {
    const none = el("div", "ws-state");
    none.appendChild(el("h3", "", "No results"));
    none.appendChild(el("p", "",
      `Nothing matched “${ws.query}”. Try fewer or broader words.`));
    body.appendChild(none);

  } else {
    if (ws.overview) {
      const ov = el("div", "ws-overview ws-in");
      ov.appendChild(aiBadge("AI Overview"));
      ov.appendChild(el("p", "", ws.overview));
      body.appendChild(ov);
    }
    ws.results.forEach((r, i) => body.appendChild(searchResultCard(r, i)));
  }
  return screen;
}

/* ============================== Research =============================== */
/* Enter a healthcare topic; the local /api/research proxy gathers credible
   sources (PubMed, Google News, Federal Register, curated RSS) and Gemini
   synthesizes a written, inline-cited report. Reports save to localStorage.
   Mirrors the Search tab's status state machine + seq guard. */

const RESEARCH_SUGGESTIONS = ["Medicare Advantage trends",
                             "nurse burnout interventions", "AI in diagnostics"];
const RESEARCH_FORMATS = [["report", "Report"], ["summary", "Summary"],
                          ["conversational", "Conversational"]];
const RESEARCH_PROGRESS = [
  "Searching PubMed and the news…",
  "Gathering credible sources…",
  "Reading the evidence…",
  "Synthesizing your report…",
  "Adding citations…",
];

function persistReports() {
  localStorage.setItem("vital-reports", JSON.stringify(state.reports));
}

async function runResearch() {
  const r = state.research;
  const query = r.query.trim();
  if (!query || r.status === "loading") return;
  r.status = "loading";
  r.report = "";
  r.sources = [];
  r.error = "";
  const seq = ++r.seq;
  renderScreen(false);
  startResearchProgress();

  let payload;
  try {
    const resp = await fetch("api/research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ query, mode: r.mode, format: r.format }),
    });
    payload = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(payload.message ||
        "Research is unavailable right now — try again in a moment.");
    }
  } catch (err) {
    if (seq !== r.seq) return;
    stopResearchProgress();
    r.status = "error";
    r.error = err.message || "Couldn't generate the report.";
    if (state.tab === "research") renderScreen(false);
    return;
  }
  if (seq !== r.seq) return;
  stopResearchProgress();

  if (!payload.report || !(payload.sources || []).length) {
    r.status = "empty";
    if (state.tab === "research") renderScreen(false);
    return;
  }
  r.report = payload.report;
  r.sources = payload.sources;
  r.generated_at = payload.generated_at;
  r.status = "done";
  if (state.tab === "research") renderScreen(false);
}

let _researchProgressTimer = null;
function startResearchProgress() {
  let i = 0;
  _researchProgressTimer = setInterval(() => {
    i = (i + 1) % RESEARCH_PROGRESS.length;
    const node = document.querySelector(".rs-progress-msg");
    if (node) node.textContent = RESEARCH_PROGRESS[i];
  }, 2200);
}
function stopResearchProgress() {
  clearInterval(_researchProgressTimer);
  _researchProgressTimer = null;
}

/* Re-synthesize in a new format. The server reuses its cached sources for the
   same (query, mode), so this doesn't re-fetch sources. */
function switchResearchFormat(fmt) {
  const r = state.research;
  if (r.format === fmt) return;
  r.format = fmt;
  if (r.status === "done" || r.status === "loading") runResearch();
  else renderScreen(false);
}

/* Render report text into DOM: blank-line-separated blocks become section
   headers (short, no trailing period) or paragraphs; "- " lines become
   bullets. [n] tokens become tappable citation chips. Never innerHTML. */
function isHeaderLine(line) {
  const t = line.replace(/^#{1,3}\s+/, "").replace(/\*/g, "").trim();
  return /^#{1,3}\s+/.test(line) ||
    (t.length > 0 && t.length <= 60 && !/[.?!:]$/.test(t) && !/\[\d+\]/.test(t));
}

function renderReportBody(text) {
  const wrap = el("div", "rs-report");
  for (const raw of text.split(/\n{2,}/)) {
    let lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;

    /* a heading on its own line, even with only a single line break before the
       body (Gemini isn't consistent about blank lines) */
    if (lines.length > 1 && isHeaderLine(lines[0]) && !/^[-*•]\s+/.test(lines[0])) {
      wrap.appendChild(el("h3", "rs-h",
        lines[0].replace(/^#{1,3}\s+/, "").replace(/\*/g, "")));
      lines = lines.slice(1);
    }
    renderReportLines(wrap, lines);
  }
  return wrap;
}

function renderReportLines(wrap, lines) {
  if (!lines.length) return;
  if (lines.every((l) => /^[-*•]\s+/.test(l))) {
    const ul = el("div", "rs-bullets");
    for (const line of lines) {
      const item = el("div", "rs-bullet");
      item.appendChild(el("span", "rs-dot"));
      const span = el("span");
      appendWithCitations(span, line.replace(/^[-*•]\s+/, ""));
      item.appendChild(span);
      ul.appendChild(item);
    }
    wrap.appendChild(ul);
    return;
  }
  if (lines.length === 1 && isHeaderLine(lines[0])) {
    wrap.appendChild(el("h3", "rs-h",
      lines[0].replace(/^#{1,3}\s+/, "").replace(/\*/g, "")));
    return;
  }
  const p = el("p", "rs-p");
  appendWithCitations(p, lines.join(" ").replace(/\*\*/g, ""));
  wrap.appendChild(p);
}

/* Split a run of text on [n] / [n][m] markers, appending text nodes and
   tappable citation chips that jump to the matching source card. */
function appendWithCitations(parent, text) {
  const re = /\[(\d+)\]/g;
  let last = 0, m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
    const n = Number(m[1]);
    const chip = el("button", "rs-cite", String(n));
    chip.setAttribute("aria-label", `Jump to source ${n}`);
    chip.addEventListener("click", () => jumpToSource(n));
    parent.appendChild(chip);
    last = re.lastIndex;
  }
  if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
}

function jumpToSource(n) {
  const card = document.querySelector(`.rs-source[data-id="${n}"]`);
  if (!card) return;
  card.scrollIntoView({ behavior: "smooth", block: "center" });
  card.classList.remove("flash");
  void card.offsetWidth;
  card.classList.add("flash");
}

function researchSourceCard(s) {
  const card = el("a", "rs-source ws-card");
  card.dataset.id = s.id;
  card.href = s.url;
  card.target = "_blank";
  card.rel = "noopener";
  const top = el("div", "ws-top");
  const srcWrap = el("div", "rs-srcwrap");
  srcWrap.appendChild(el("span", "rs-num", String(s.id)));
  srcWrap.appendChild(el("span", "ws-src", s.source));
  top.appendChild(srcWrap);
  if (s.date) top.appendChild(el("span", "rs-date", relTime(s.date)));
  card.appendChild(top);
  card.appendChild(el("h3", "", s.title));
  if (s.snippet) card.appendChild(el("p", "ws-snippet", s.snippet));
  return card;
}

function saveCurrentReport() {
  const r = state.research;
  if (r.status !== "done" || !r.report) return;
  const entry = {
    id: Date.now(),
    topic: r.query.trim(),
    format: r.format,
    mode: r.mode,
    report: r.report,
    sources: r.sources,
    generated_at: r.generated_at,
  };
  state.reports.unshift(entry);
  persistReports();
  renderScreen(false);
}

function openSavedReport(entry) {
  const r = state.research;
  r.query = entry.topic;
  r.mode = entry.mode;
  r.format = entry.format;
  r.report = entry.report;
  r.sources = entry.sources;
  r.generated_at = entry.generated_at;
  r.status = "done";
  r.seq++;          // invalidate any in-flight request
  renderScreen(true);
  document.getElementById("scroll-area").scrollTop = 0;
}

function deleteSavedReport(id) {
  state.reports = state.reports.filter((e) => e.id !== id);
  persistReports();
  renderScreen(false);
}

function researchScreen() {
  const r = state.research;
  const screen = el("div", "rs pad-x");

  /* topic input */
  const bar = el("div", "search-bar ws-bar");
  bar.appendChild(icon("document", 18, 1.8));
  const input = el("input");
  input.placeholder = "Research any healthcare topic…";
  input.value = r.query;
  input.enterKeyHint = "go";
  input.addEventListener("input", () => { r.query = input.value; });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") runResearch(); });
  bar.appendChild(input);
  const go = el("button", "ws-go", "Generate");
  go.addEventListener("click", () => { r.query = input.value; runResearch(); });
  bar.appendChild(go);
  screen.appendChild(bar);

  /* controls: mode toggle + format selector */
  const controls = el("div", "rs-controls");

  const modeRow = el("div", "rs-seg");
  for (const [val, label] of [["quick", "Quick"], ["deep", "Deep"]]) {
    const b = el("button", "rs-seg-btn" + (r.mode === val ? " on" : ""), label);
    b.addEventListener("click", () => {
      if (r.mode === val) return;
      r.mode = val;
      renderScreen(false);          // mode change applies to the next run
    });
    modeRow.appendChild(b);
  }
  controls.appendChild(modeRow);

  const fmtRow = el("div", "rs-formats no-sb");
  for (const [val, label] of RESEARCH_FORMATS) {
    const b = el("button", "chip" + (r.format === val ? " on" : ""), label);
    b.addEventListener("click", () => switchResearchFormat(val));
    fmtRow.appendChild(b);
  }
  controls.appendChild(fmtRow);
  screen.appendChild(controls);

  const body = el("div", "rs-body");
  screen.appendChild(body);

  if (r.status === "idle") {
    body.appendChild(el("p", "ws-hint",
      "Get a written, fully-sourced report synthesized from PubMed, the news, "
      + "and federal sources."));
    const sugg = el("div", "ws-suggest");
    for (const s of RESEARCH_SUGGESTIONS) {
      const chip = el("button", "chip", s);
      chip.addEventListener("click", () => { r.query = s; runResearch(); });
      sugg.appendChild(chip);
    }
    body.appendChild(sugg);
    appendSavedReports(screen);

  } else if (r.status === "loading") {
    const load = el("div", "rs-loading");
    const spark = el("span", "rs-spark");
    spark.appendChild(sparkle(22));
    load.appendChild(spark);
    load.appendChild(el("div", "rs-progress-msg", RESEARCH_PROGRESS[0]));
    body.appendChild(load);
    const skel = el("div", "ws-skel");
    skel.appendChild(el("div", "l w40"));
    skel.appendChild(el("div", "l w90"));
    skel.appendChild(el("div", "l w75"));
    skel.appendChild(el("div", "l w90"));
    body.appendChild(skel);

  } else if (r.status === "error") {
    const err = el("div", "ws-state");
    err.appendChild(el("h3", "", "Research hit a snag"));
    err.appendChild(el("p", "", r.error));
    body.appendChild(err);
    appendSavedReports(screen);

  } else if (r.status === "empty") {
    const none = el("div", "ws-state");
    none.appendChild(el("h3", "", "No sources found"));
    none.appendChild(el("p", "",
      `Couldn't find enough on “${r.query}”. Try a broader topic.`));
    body.appendChild(none);
    appendSavedReports(screen);

  } else {  /* done */
    const head = el("div", "rs-report-head");
    head.appendChild(aiBadge(`${r.mode === "deep" ? "Deep" : "Quick"} research`));
    head.appendChild(el("h2", "rs-topic", r.query.trim()));
    const meta = el("div", "rs-report-meta");
    meta.appendChild(el("span", "", `${r.sources.length} sources`));
    if (r.generated_at) {
      meta.appendChild(el("span", "sep", "·"));
      meta.appendChild(el("span", "", relTime(r.generated_at) + " ago"));
    }
    head.appendChild(meta);
    body.appendChild(head);

    body.appendChild(renderReportBody(r.report));

    const saveBtn = el("button", "rs-save", "Save report");
    saveBtn.addEventListener("click", saveCurrentReport);
    body.appendChild(saveBtn);

    const srcWrap = el("div", "rs-sources");
    srcWrap.appendChild(sectionTitle("Cited", `Sources (${r.sources.length})`));
    const list = el("div", "rs-source-list");
    r.sources.forEach((s) => list.appendChild(researchSourceCard(s)));
    srcWrap.appendChild(list);
    body.appendChild(srcWrap);

    appendSavedReports(screen);
  }
  return screen;
}

function appendSavedReports(screen) {
  if (!state.reports.length) return;
  const wrap = el("div", "rs-saved");
  wrap.appendChild(sectionTitle("Library", "Saved reports"));
  const list = el("div", "rs-saved-list");
  for (const entry of state.reports) {
    const card = el("button", "rs-saved-card");
    const main = el("div", "rs-saved-main");
    main.appendChild(el("h4", "", entry.topic));
    const badges = el("div", "rs-badges");
    badges.appendChild(el("span", "rs-badge mode", entry.mode));
    badges.appendChild(el("span", "rs-badge fmt", entry.format));
    if (entry.generated_at) badges.appendChild(el("span", "rs-date",
      relTime(entry.generated_at) + " ago"));
    main.appendChild(badges);
    card.appendChild(main);
    const del = el("span", "rs-del");
    del.setAttribute("role", "button");
    del.setAttribute("aria-label", "Delete report");
    del.appendChild(icon("trash", 18, 1.8));
    del.addEventListener("click", (e) => {
      e.stopPropagation();
      deleteSavedReport(entry.id);
    });
    card.appendChild(del);
    card.addEventListener("click", () => openSavedReport(entry));
    list.appendChild(card);
  }
  wrap.appendChild(list);
  screen.appendChild(wrap);
}

/* =============================== Reader ================================= */

function openReader(article) {
  state.openArticle = article;
  const wrap = document.getElementById("reader-wrap");
  wrap.hidden = false;
  wrap.replaceChildren(readerScreen(article));
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add("in")));
}

function closeReader() {
  const wrap = document.getElementById("reader-wrap");
  wrap.classList.remove("in");
  setTimeout(() => {
    wrap.hidden = true;
    wrap.replaceChildren();
    state.openArticle = null;
  }, 360);
}

function syncReaderSave() {
  const article = state.openArticle;
  if (!article) return;
  const btn = document.querySelector(".reader .rt-save");
  if (!btn) return;
  const saved = state.saved.has(article.url);
  btn.classList.toggle("active", saved);
  btn.replaceChildren(saved ? icon("bookmarkFill", 18) : icon("bookmark", 18, 1.8));
}

function readerScreen(article) {
  const reader = el("div", "reader");

  /* top bar */
  const top = el("div", "reader-top");
  const row = el("div", "rt-row");
  const backBtn = el("button", "icon-btn");
  backBtn.appendChild(icon("back", 20));
  backBtn.addEventListener("click", closeReader);
  row.appendChild(backBtn);

  const actions = el("div", "rt-actions");
  const shareBtn = el("button", "icon-btn");
  shareBtn.appendChild(icon("share", 18));
  shareBtn.addEventListener("click", () => {
    const payload = { title: article.headline || article.title, url: article.url };
    if (navigator.share) navigator.share(payload).catch(() => {});
    else navigator.clipboard && navigator.clipboard.writeText(article.url);
  });
  actions.appendChild(shareBtn);

  const saveBtn = el("button", "icon-btn rt-save" + (state.saved.has(article.url) ? " active" : ""));
  saveBtn.appendChild(state.saved.has(article.url)
    ? icon("bookmarkFill", 18) : icon("bookmark", 18, 1.8));
  saveBtn.addEventListener("click", () => toggleSave(article));
  actions.appendChild(saveBtn);
  row.appendChild(actions);
  top.appendChild(row);

  const track = el("div", "progress-track");
  const fill = el("div", "fill");
  track.appendChild(fill);
  top.appendChild(track);
  reader.appendChild(top);

  /* body */
  const scroll = el("div", "reader-scroll");
  scroll.addEventListener("scroll", () => {
    const max = scroll.scrollHeight - scroll.clientHeight;
    fill.style.width = (max > 0 ? Math.min(1, scroll.scrollTop / max) * 100 : 0) + "%";
  });
  const body = el("div", "reader-body");

  const head = el("div");
  head.appendChild(topicLabel(article, false));
  head.appendChild(el("h1", "", article.headline || article.title));
  if (article.why_it_matters) head.appendChild(el("p", "dek", article.why_it_matters));
  const metaWrap = el("div");
  metaWrap.style.marginTop = "15px";
  metaWrap.appendChild(metaRow(article));
  metaWrap.appendChild(el("div", "byline", `Summarized by AI · published ${relTime(article.published)} ago`));
  head.appendChild(metaWrap);
  body.appendChild(head);

  body.appendChild(photo({
    caption: article.source, height: 220, round: 18, tone: toneFor(article),
  }));

  if (article.takeaways && article.takeaways.length) {
    body.appendChild(keyPointsCard(article.takeaways));
  }

  /* body paragraphs: the source's own published excerpt */
  const excerpt = (article.excerpt || "").trim();
  if (excerpt && excerpt !== article.why_it_matters) {
    body.appendChild(el("p", "para", excerpt));
  }

  const original = el("a", "read-original");
  original.href = article.url;
  original.target = "_blank";
  original.rel = "noopener";
  original.appendChild(document.createTextNode("Read the full story "));
  original.appendChild(icon("arrowRight", 16));
  body.appendChild(original);

  if (article.related_links && article.related_links.length) {
    const deeper = el("div", "go-deeper");
    deeper.appendChild(sectionTitle(null, "Go deeper"));
    for (const rl of article.related_links) {
      const a = el("a");
      a.href = rl.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.appendChild(document.createTextNode(rl.text));
      const arr = el("span", "t-arrow");
      arr.appendChild(icon("arrowRight", 14));
      a.appendChild(arr);
      deeper.appendChild(a);
    }
    body.appendChild(deeper);
  }

  const foot = el("div", "reader-foot");
  foot.appendChild(document.createTextNode(
    "Key points generated by AI from the source text. Original reporting at "));
  const srcLink = el("a", "", article.source);
  srcLink.href = article.url;
  srcLink.target = "_blank";
  srcLink.rel = "noopener";
  foot.appendChild(srcLink);
  foot.appendChild(document.createTextNode("."));
  body.appendChild(foot);

  scroll.appendChild(body);
  reader.appendChild(scroll);

  /* Ask pill + sheet */
  const pillWrap = el("div", "ask-pill-wrap");
  const pill = el("button", "ask-pill");
  pill.appendChild(sparkle(19));
  pill.appendChild(el("span", "ap-label", "Ask about this article"));
  const arrow = el("span", "ap-arrow");
  arrow.appendChild(icon("arrowUp", 18));
  pill.appendChild(arrow);
  pillWrap.appendChild(pill);
  reader.appendChild(pillWrap);

  const ask = askSheet(article, () => pillWrap.classList.remove("hidden"));
  pill.addEventListener("click", () => {
    pillWrap.classList.add("hidden");
    ask.open();
  });
  reader.appendChild(ask.root);

  return reader;
}

/* ============================= Ask sheet ================================ */

const ASK_SUGGESTIONS = [
  "Why does this matter?",
  "How strong is the evidence?",
  "What's the catch?",
];

/* Local, on-device answers synthesized from the article's key points —
   ported from the handoff prototype. */
function answerFor(article, q) {
  const ql = q.toLowerCase();
  const points = article.takeaways || [];
  const last = points[points.length - 1] || "";
  if (/(matter|why|important|care)/.test(ql) && article.why_it_matters)
    return `${article.why_it_matters}\n\nThat's the administrative lens — the full piece at ${article.source} has the details.`;
  if (/(fund|who paid|conflict|sponsor)/.test(ql))
    return `The summary doesn't name a sponsor directly — check the disclosure section of the original. ${article.source} typically notes funding at the foot of the piece. Watch for industry backing where the result favors a specific product.`;
  if (/(evidence|strong|reliable|trust|how good)/.test(ql) && points[0])
    return `From the key points: ${points[0]} The usual caveats apply — treat it as a credible signal, and read the original at ${article.source} before drawing conclusions.`;
  if (/(catch|limitation|downside|risk|weak)/.test(ql) && last)
    return `The catch is in the last point: ${last} That's where the headline meets reality.`;
  if (/(eli5|simple|explain|mean)/.test(ql))
    return `In plain terms: ${article.why_it_matters || points[0] || article.title}`;
  return `Here's the gist.\n${points.map((p) => "• " + p).join("\n")}\n\nWant me to go deeper on any of these?`;
}

function askSheet(article, onClosed) {
  const root = el("div", "ask-wrap");
  const scrim = el("div", "ask-scrim");
  root.appendChild(scrim);

  const sheet = el("div", "ask-sheet");
  const handle = el("div", "ask-handle");
  handle.appendChild(el("span"));
  sheet.appendChild(handle);

  const head = el("div", "ask-head");
  const title = el("div", "ah-title");
  title.appendChild(sparkle(18));
  title.appendChild(el("b", "", "Ask this article"));
  head.appendChild(title);
  const closeBtn = el("button", "ask-close");
  closeBtn.appendChild(icon("close", 17));
  head.appendChild(closeBtn);
  sheet.appendChild(head);

  const msgs = el("div", "ask-msgs no-sb");
  const emptyNote = el("div", "ask-empty",
    "I've read the key points of this story. Ask anything — the evidence, the caveats, why it matters — and I'll answer from the summary.");
  msgs.appendChild(emptyNote);
  sheet.appendChild(msgs);

  const suggestWrap = el("div", "ask-suggest-wrap");
  const suggest = el("div", "ask-suggest no-sb");
  for (const s of ASK_SUGGESTIONS) {
    const chip = el("button", "", s);
    chip.addEventListener("click", () => ask(s));
    suggest.appendChild(chip);
  }
  suggestWrap.appendChild(suggest);
  sheet.appendChild(suggestWrap);

  const inputRow = el("div", "ask-input-row");
  const input = el("input");
  input.placeholder = "Ask a question…";
  input.addEventListener("input", () => sendBtn.classList.toggle("ready", !!input.value.trim()));
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") ask(input.value); });
  inputRow.appendChild(input);
  const sendBtn = el("button", "ask-send");
  sendBtn.appendChild(icon("send", 19));
  sendBtn.addEventListener("click", () => ask(input.value));
  inputRow.appendChild(sendBtn);
  sheet.appendChild(inputRow);

  root.appendChild(sheet);

  let thinking = false;

  function bubble(role, text) {
    const row = el("div", "bubble-row " + role);
    const b = el("div", "bubble");
    if (role === "ai") b.appendChild(aiBadge("Vital AI"));
    b.appendChild(document.createTextNode(text));
    row.appendChild(b);
    return row;
  }

  function ask(q) {
    q = (q || "").trim();
    if (!q || thinking) return;
    emptyNote.remove();
    msgs.appendChild(bubble("user", q));
    input.value = "";
    sendBtn.classList.remove("ready");
    thinking = true;

    const think = el("div", "thinking");
    think.appendChild(aiBadge("Vital AI"));
    const dots = el("div", "dots");
    for (let i = 0; i < 3; i++) {
      const d = el("span", "vdot");
      d.style.animationDelay = (i * 0.16) + "s";
      dots.appendChild(d);
    }
    think.appendChild(dots);
    msgs.appendChild(think);
    msgs.scrollTop = msgs.scrollHeight;

    setTimeout(() => {
      think.remove();
      thinking = false;
      msgs.appendChild(bubble("ai", answerFor(article, q)));
      msgs.scrollTop = msgs.scrollHeight;
    }, 950 + Math.random() * 500);
  }

  function close() {
    root.classList.remove("open");
    if (onClosed) setTimeout(onClosed, 200);
  }
  scrim.addEventListener("click", close);
  closeBtn.addEventListener("click", close);

  return {
    root,
    open: () => root.classList.add("open"),
  };
}

/* ============================ shell / routing =========================== */

function goTab(id) {
  state.tab = id;
  document.getElementById("scroll-area").scrollTop = 0;
  renderHeader();
  renderTabbar();
  renderScreen(true);
}

function renderHeader() {
  const h = HEADERS[state.tab]();
  document.getElementById("header-kicker").textContent = h.kicker;
  document.getElementById("header-title").textContent = h.title;
}

function renderTabbar() {
  const bar = document.getElementById("tabbar");
  bar.replaceChildren();
  for (const tab of TABS) {
    const on = state.tab === tab.id;
    const btn = el("button", "tab-btn" + (on ? " on" : ""));
    btn.appendChild(icon(on && tab.icon === "bookmark" ? "bookmarkFill" : tab.icon,
      23, on ? 2.1 : 1.9));
    btn.appendChild(el("span", "", tab.label));
    btn.addEventListener("click", () => goTab(tab.id));
    bar.appendChild(btn);
  }
}

function renderScreen(animate) {
  const screen = document.getElementById("screen");
  screen.classList.remove("screen-anim");
  const build = {
    today: homeScreen,
    discover: discoverScreen,
    pulse: pulseScreen,
    search: searchScreen,
    research: researchScreen,
    saved: savedScreen,
  }[state.tab];
  screen.replaceChildren(build());
  if (animate) {
    void screen.offsetWidth; /* restart entrance animation */
    screen.classList.add("screen-anim");
  }
}

/* =============================== boot =================================== */

async function boot() {
  try {
    const resp = await fetch("data/latest.json", { cache: "no-store" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    state.batch = await resp.json();

    state.articles = state.batch.categories.flatMap((c) => c.articles);
    state.topics = state.batch.categories
      .filter((c) => c.articles.length)
      .map((c) => c.name);
    state.articles.forEach((a, i) =>
      state.toneMap.set(a.url, i % 2 ? "teal" : "clay"));

    /* narrated briefing: only use audio that was generated for THIS batch */
    try {
      const bresp = await fetch("data/briefing.json", { cache: "no-store" });
      if (bresp.ok) {
        const manifest = await bresp.json();
        if (manifest.audio && (manifest.segments || []).length &&
            manifest.batch_generated_at === state.batch.generated_at) {
          setupBriefingAudio(manifest);
        }
      }
    } catch (e) { /* no narrated audio — speech fallback handles it */ }

    renderHeader();
    renderTabbar();
    renderScreen(true);

    /* deep links: ?tab=pulse|discover|saved, ?story=N opens the reader */
    const params = new URLSearchParams(location.search);
    const tab = params.get("tab");
    if (tab && HEADERS[tab]) goTab(tab);
    const story = params.get("story");
    if (story !== null && state.articles[Number(story)]) {
      openReader(state.articles[Number(story)]);
      if (params.get("ask")) {
        setTimeout(() => {
          const pill = document.querySelector(".ask-pill");
          if (pill) pill.click();
        }, 600);
      }
    }
  } catch (err) {
    const note = document.getElementById("boot-status");
    if (note) {
      note.textContent = "Couldn't load today's digest. Run the pipeline to generate data/latest.json, then refresh.";
      note.classList.add("error");
    }
    console.error(err);
  }
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(console.error);
}

/* stop any in-progress briefing when the app is closed or backgrounded */
window.addEventListener("pagehide", () => {
  if (synth) synth.cancel();
  if (state.pulse.audio && state.pulse.playing) {
    state.pulse.audio.pause();
    state.pulse.playing = false;
  }
});

boot();
