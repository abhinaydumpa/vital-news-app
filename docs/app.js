/* Healthcare News — calm reading interface.
   Headline feed with tap-to-expand summaries; category chips filter the feed. */

const CENTRAL_TZ = "America/Chicago";

/* ---------- formatting ---------- */

function fmtDateBig(iso) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: CENTRAL_TZ, weekday: "long", month: "long", day: "numeric",
  }).format(new Date(iso));
}

function fmtUpdated(iso) {
  const t = new Intl.DateTimeFormat("en-US", {
    timeZone: CENTRAL_TZ, hour: "numeric", minute: "2-digit",
  }).format(new Date(iso));
  return `${t} CT`;
}

function fmtWhen(iso, nowIso) {
  if (!iso) return "";
  const d = new Date(iso);
  const hours = (new Date(nowIso) - d) / 36e5;
  if (hours < 1) return "just in";
  if (hours < 24) return `${Math.round(hours)}h ago`;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: CENTRAL_TZ, month: "short", day: "numeric",
  }).format(d);
}

function shortCategory(name) {
  return name === "Healthcare Administration" ? "Administration"
       : name === "Policy & Regulation" ? "Policy"
       : name;
}

/* ---------- dom helpers ---------- */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/* ---------- rendering ---------- */

function renderRow(article, batch, index) {
  const row = el("article", "row settle");
  row.style.animationDelay = `${Math.min(index, 8) * 45}ms`;

  const head = el("button", "row-head");
  head.setAttribute("aria-expanded", "false");

  const meta = el("div", "row-meta");
  meta.appendChild(el("span", "src", article.source));
  const when = fmtWhen(article.published, batch.generated_at);
  if (when) {
    meta.appendChild(el("span", "dot", "·"));
    meta.appendChild(el("span", "when", when));
  }
  head.appendChild(meta);

  head.appendChild(el("h2", "", article.headline || article.title));

  const dekText = (article.takeaways && article.takeaways[0]) || "";
  if (dekText) head.appendChild(el("p", "dek", dekText));
  row.appendChild(head);

  // expandable detail
  const detail = el("div", "detail");
  const inner = el("div", "detail-inner");

  if (article.takeaways && article.takeaways.length) {
    const ul = el("ul", "takeaways");
    for (const t of article.takeaways) ul.appendChild(el("li", "", t));
    inner.appendChild(ul);
  }

  if (article.why_it_matters) {
    const why = el("div", "why");
    why.appendChild(el("b", "", "Why it matters"));
    why.appendChild(document.createTextNode(article.why_it_matters));
    inner.appendChild(why);
  }

  const links = el("div", "row-links");
  const read = el("a", "", "");
  read.append(`Read at ${article.source} `, Object.assign(el("span", "arr", "↗")));
  read.href = article.url;
  read.target = "_blank";
  read.rel = "noopener";
  links.appendChild(read);
  for (const rl of article.related_links || []) {
    const a = el("a", "deep", "");
    a.append(`${rl.text} `, Object.assign(el("span", "arr", "↗")));
    a.href = rl.url;
    a.target = "_blank";
    a.rel = "noopener";
    links.appendChild(a);
  }
  inner.appendChild(links);

  detail.appendChild(inner);
  row.appendChild(detail);

  head.addEventListener("click", () => {
    const open = row.classList.toggle("open");
    head.setAttribute("aria-expanded", String(open));
  });

  return row;
}

function renderFeed(batch, filter) {
  const app = document.getElementById("app");
  app.innerHTML = "";

  let index = 0;
  let shown = 0;
  for (const cat of batch.categories) {
    if (!cat.articles.length) continue;
    if (filter !== "All" && cat.name !== filter) continue;

    if (filter === "All") {
      const label = el("h2", "section-label settle");
      label.style.animationDelay = `${Math.min(index, 8) * 45}ms`;
      label.appendChild(el("em", "", "—"));
      label.appendChild(document.createTextNode(shortCategory(cat.name)));
      app.appendChild(label);
    }
    for (const article of cat.articles) {
      app.appendChild(renderRow(article, batch, index++));
      shown++;
    }
  }

  if (!shown) {
    app.appendChild(el("p", "status", "No new articles today. Check back tomorrow."));
  }
}

function renderChips(batch) {
  const bar = document.getElementById("chips");
  bar.innerHTML = "";
  const names = ["All", ...batch.categories
    .filter((c) => c.articles.length)
    .map((c) => c.name)];

  for (const name of names) {
    const chip = el("button", "chip", name === "All"
      ? `All ${batch.article_count}`
      : shortCategory(name));
    chip.setAttribute("aria-pressed", String(name === "All"));
    chip.addEventListener("click", () => {
      bar.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", "false"));
      chip.setAttribute("aria-pressed", "true");
      renderFeed(batch, name);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    bar.appendChild(chip);
  }
}

/* ---------- load ---------- */

async function load() {
  const status = document.getElementById("status");
  try {
    const resp = await fetch("data/latest.json", { cache: "no-store" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const batch = await resp.json();

    document.getElementById("date-big").textContent = fmtDateBig(batch.generated_at);
    const updated = document.getElementById("updated");
    updated.innerHTML = "";
    updated.appendChild(el("span", "live-dot"));
    updated.appendChild(document.createTextNode(
      `Updated ${fmtUpdated(batch.generated_at)} · ${batch.article_count} articles`));
    document.getElementById("topbar-updated").textContent = fmtUpdated(batch.generated_at);

    renderChips(batch);
    renderFeed(batch, "All");

    const failed = (batch.stats && batch.stats.sources_failed) || [];
    document.getElementById("source-note").textContent = failed.length
      ? `Unavailable this morning: ${failed.join(", ")}`
      : "";
  } catch (err) {
    status.textContent = "Couldn't load today's digest. Pull to refresh, or run the pipeline to generate data/latest.json.";
    status.classList.add("error");
    console.error(err);
  }
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(console.error);
}

load();
