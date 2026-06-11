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
    back: '<path d="M15 5l-7 7 7 7"/>',
    share: '<path d="M12 15V3M8 7l4-4 4 4"/><path d="M5 12v7a1 1 0 001 1h12a1 1 0 001-1v-7"/>',
    send: '<path d="M5 12l14-7-5 14-3-5-6-2z"/>',
    play: '<path d="M7 4l13 8-13 8V4z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/>',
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
  pulse: { playing: false, elapsed: 0, timer: null, total: 300 },
  search: "",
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
  today: () => ({ kicker: fmtKickerDate(state.batch.generated_at), title: greeting() }),
  discover: () => ({ kicker: "Explore", title: "Discover" }),
  pulse: () => ({ kicker: "Daily", title: "Pulse" }),
  saved: () => ({ kicker: "Library", title: "Saved" }),
};

const TABS = [
  { id: "today", label: "Today", icon: "today" },
  { id: "discover", label: "Discover", icon: "compass" },
  { id: "pulse", label: "Pulse", icon: "pulse" },
  { id: "saved", label: "Saved", icon: "bookmark" },
];

/* ============================ shared atoms ============================== */

function topicLabel(article) {
  const tone = toneFor(article);
  return el("span", "topic-label" + (tone === "teal" ? " teal" : ""),
    shortTopic(article.category));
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
  pill.appendChild(icon("play", 15));
  pill.appendChild(document.createTextNode(" Play briefing"));
  foot.appendChild(pill);
  foot.appendChild(el("span", "hero-updated",
    `Updated ${fmtUpdated(state.batch.generated_at)}`));
  inner.appendChild(foot);

  hero.appendChild(inner);
  hero.addEventListener("click", () => goTab("pulse"));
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

function briefingFeed() {
  return state.articles.slice(0, 10);
}

function fmtClock(s) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function pulseScreen() {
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

  player.appendChild(el("div", "p-title", "Your 5-minute briefing"));
  player.appendChild(el("div", "p-sub",
    `${fmtKickerDate(state.batch.generated_at).replace(" · ", ", ")} · ${feed.length} stories`));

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
  const playBtn = el("button", "p-play");
  playBtn.appendChild(icon(state.pulse.playing ? "pause" : "play", 22));
  playBtn.addEventListener("click", togglePulse);
  controls.appendChild(playBtn);

  const track = el("div", "p-track");
  const barOuter = el("div", "p-bar");
  const fill = el("div", "fill");
  barOuter.appendChild(fill);
  track.appendChild(barOuter);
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

function togglePulse() {
  const p = state.pulse;
  p.playing = !p.playing;
  clearInterval(p.timer);
  if (p.playing) {
    if (p.elapsed >= p.total) p.elapsed = 0;
    p.timer = setInterval(() => {
      p.elapsed += 1;
      if (p.elapsed >= p.total) {
        p.elapsed = p.total;
        p.playing = false;
        clearInterval(p.timer);
      }
      updatePulseUI();
    }, 1000);
  }
  updatePulseUI();
}

function updatePulseUI() {
  if (state.tab !== "pulse") return;
  const p = state.pulse;
  const feed = briefingFeed();
  const screen = document.getElementById("screen");

  const playBtn = screen.querySelector(".p-play");
  if (playBtn) playBtn.replaceChildren(icon(p.playing ? "pause" : "play", 22));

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

  const active = Math.min(feed.length - 1,
    Math.floor((p.elapsed / p.total) * feed.length));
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
  head.appendChild(topicLabel(article));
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

boot();
