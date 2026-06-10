/* Healthcare News — renders data/latest.json into the category sections. */

const CENTRAL_TZ = "America/Chicago";

function formatCentral(iso) {
  const d = new Date(iso);
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: CENTRAL_TZ, hour: "numeric", minute: "2-digit",
  }).format(d);
  const day = new Intl.DateTimeFormat("en-US", {
    timeZone: CENTRAL_TZ, weekday: "short", month: "short", day: "numeric",
  }).format(d);
  return `${day}, ${time} CT`;
}

function formatPublished(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: CENTRAL_TZ, month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit",
  }).format(d) + " CT";
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function renderArticle(article) {
  const card = el("article", "card");

  const meta = el("div", "meta");
  meta.appendChild(el("span", "source", article.source));
  const pub = formatPublished(article.published);
  if (pub) meta.appendChild(el("span", "", pub));
  card.appendChild(meta);

  card.appendChild(el("h2", "", article.headline || article.title));

  if (article.takeaways && article.takeaways.length) {
    const ul = el("ul", "takeaways");
    for (const t of article.takeaways) ul.appendChild(el("li", "", t));
    card.appendChild(ul);
  }

  if (article.why_it_matters) {
    const why = el("p", "why");
    const label = el("strong", "", "Why it matters: ");
    why.appendChild(label);
    why.appendChild(document.createTextNode(article.why_it_matters));
    card.appendChild(why);
  }

  const links = el("div", "links");
  const read = el("a", "read-link", `Read at ${article.source} →`);
  read.href = article.url;
  read.target = "_blank";
  read.rel = "noopener";
  links.appendChild(read);

  for (const rl of article.related_links || []) {
    const a = el("a", "deep-link", rl.text || "Related");
    a.href = rl.url;
    a.target = "_blank";
    a.rel = "noopener";
    links.appendChild(a);
  }
  card.appendChild(links);
  return card;
}

async function load() {
  const app = document.getElementById("app");
  const status = document.getElementById("status");
  try {
    const resp = await fetch("data/latest.json", { cache: "no-store" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const batch = await resp.json();

    document.getElementById("updated").textContent =
      `Updated ${formatCentral(batch.generated_at)} · ${batch.article_count} articles`;

    app.innerHTML = "";
    if (!batch.article_count) {
      app.appendChild(el("p", "status", "No new articles today. Check back tomorrow."));
    }
    for (const cat of batch.categories) {
      if (!cat.articles.length) continue;
      const section = el("section");
      section.appendChild(el("h2", "section-header", cat.name));
      for (const article of cat.articles) {
        section.appendChild(renderArticle(article));
      }
      app.appendChild(section);
    }

    const failed = (batch.stats && batch.stats.sources_failed) || [];
    const note = document.getElementById("source-note");
    note.textContent = failed.length
      ? `Sources unavailable this morning: ${failed.join(", ")}`
      : "All sources collected successfully.";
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
