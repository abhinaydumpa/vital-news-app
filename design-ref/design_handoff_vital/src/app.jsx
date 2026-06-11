// app.jsx — Vital shell: header, nav, routing, transitions, tweaks
const ACCENTS = {
  Clay:   "#C15E3B",
  Teal:   "#2E7B6E",
  Indigo: "#5856CE",
  Plum:   "#9C4A7C",
};
const SERIFS = {
  Newsreader: "'Newsreader', Georgia, serif",
  Spectral:   "'Spectral', Georgia, serif",
  Domine:     "'Domine', Georgia, serif",
};

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "dark": false,
  "accent": "Clay",
  "serif": "Newsreader"
}/*EDITMODE-END*/;

const TABS = [
  { id: "today", label: "Today", icon: "today" },
  { id: "discover", label: "Discover", icon: "compass" },
  { id: "pulse", label: "Pulse", icon: "pulse" },
  { id: "saved", label: "Saved", icon: "bookmark" },
];

const HEADERS = {
  today: { kicker: "Tuesday · June 10", title: "Good morning" },
  discover: { kicker: "Explore", title: "Discover" },
  pulse: { kicker: "Daily", title: "Pulse" },
  saved: { kicker: "Library", title: "Saved" },
};

function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const [tab, setTab] = React.useState("today");
  const [topic, setTopic] = React.useState("For You");
  const [saved, setSaved] = React.useState(() => new Set());
  const [openArticle, setOpenArticle] = React.useState(null);
  const [readerIn, setReaderIn] = React.useState(false);
  const scrollRef = React.useRef(null);

  // CSS variables from tweaks
  const vars = {
    "--clay": ACCENTS[t.accent] || ACCENTS.Clay,
    "--serif": SERIFS[t.serif] || SERIFS.Newsreader,
  };

  const toggleSave = (id) => {
    setSaved((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  const open = (a) => {
    setOpenArticle(a);
    setReaderIn(false);
    setTimeout(() => setReaderIn(true), 24);
  };
  const closeReader = () => {
    setReaderIn(false);
    setTimeout(() => setOpenArticle(null), 360);
  };

  const goTab = (id) => {
    setTab(id);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  const feed = topic === "For You"
    ? VITAL_ARTICLES
    : VITAL_ARTICLES.filter((a) => a.topic === topic);
  const savedItems = VITAL_ARTICLES.filter((a) => saved.has(a.id));

  const h = HEADERS[tab];

  return (
    <React.Fragment>
    <IOSDevice dark={t.dark}>
      <div className={"vital" + (t.dark ? " dark" : "")} style={{
        ...vars, height: "100%", display: "flex", flexDirection: "column",
        background: "var(--paper)", position: "relative", overflow: "hidden",
      }}>
        {/* header */}
        <div style={{
          paddingTop: 54, padding: "54px 20px 14px", flexShrink: 0,
          display: "flex", alignItems: "flex-end", justifyContent: "space-between",
          background: "var(--paper)", position: "relative", zIndex: 3,
        }}>
          <div>
            <div style={{
              fontFamily: "var(--mono)", fontSize: 11, fontWeight: 600,
              letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--clay)",
            }}>{h.kicker}</div>
            <h1 style={{
              fontFamily: "var(--serif)", fontSize: 30, fontWeight: 500,
              letterSpacing: "-0.02em", margin: "5px 0 0", color: "var(--ink)",
            }}>{h.title}</h1>
          </div>
          <div style={{
            width: 40, height: 40, borderRadius: 999, flexShrink: 0,
            background: "var(--ink)", color: "var(--paper)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "var(--sans)", fontWeight: 700, fontSize: 16,
          }}>N</div>
        </div>

        {/* scroll content */}
        <div ref={scrollRef} style={{ flex: 1, overflowY: "auto", minHeight: 0 }} className="no-sb">
          <div key={tab} className="screen-anim" style={{ paddingTop: 6, paddingBottom: 110 }}>
            {tab === "today" && (
              <HomeScreen feed={feed} active={topic} onPick={setTopic}
                saved={saved} onSave={toggleSave} onOpen={open}
                onBriefing={() => goTab("pulse")} />
            )}
            {tab === "discover" && <DiscoverScreen clusters={VITAL_CLUSTERS} />}
            {tab === "pulse" && <PulseScreen feed={VITAL_ARTICLES} onOpen={open} />}
            {tab === "saved" && <SavedScreen items={savedItems} saved={saved} onSave={toggleSave} onOpen={open} />}
          </div>
        </div>

        {/* bottom nav */}
        <div style={{
          position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 5,
          paddingBottom: 26, paddingTop: 8,
          background: "var(--paper-90)", backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)", borderTop: "1px solid var(--line)",
        }}>
          <div style={{ display: "flex", justifyContent: "space-around", alignItems: "center" }}>
            {TABS.map((tb) => {
              const on = tab === tb.id;
              const Icon = on && tb.icon === "bookmark" ? Ic.bookmarkFill : Ic[tb.icon];
              return (
                <button key={tb.id} onClick={() => goTab(tb.id)} style={{
                  border: "none", background: "none", cursor: "pointer",
                  display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
                  padding: "4px 14px", color: on ? "var(--clay)" : "var(--ink-3)",
                  transition: "color .2s", WebkitTapHighlightColor: "transparent",
                }}>
                  <Icon size={23} stroke={on ? 2.1 : 1.9} />
                  <span style={{
                    fontFamily: "var(--sans)", fontSize: 10.5, fontWeight: on ? 700 : 500,
                    letterSpacing: "0.01em",
                  }}>{tb.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* reader overlay (under device status bar z-10) */}
        {openArticle && (
          <div style={{
            position: "absolute", inset: 0, zIndex: 9,
            transform: readerIn ? "translateX(0)" : "translateX(100%)",
            transition: "transform .36s cubic-bezier(.32,.72,0,1)",
          }}>
            <ReaderScreen article={openArticle} saved={saved.has(openArticle.id)}
              onSave={toggleSave} onClose={closeReader} />
          </div>
        )}
      </div>

      {/* Tweaks */}
      <TweaksPanel>
        <TweakSection label="Theme" />
        <TweakToggle label="Dark mode" value={t.dark} onChange={(v) => setTweak("dark", v)} />
        <TweakColor label="Accent" value={ACCENTS[t.accent]}
          options={Object.values(ACCENTS)}
          onChange={(v) => setTweak("accent", Object.keys(ACCENTS).find((k) => ACCENTS[k] === v) || "Clay")} />
        <TweakSection label="Typography" />
        <TweakRadio label="Headline" value={t.serif}
          options={Object.keys(SERIFS)} onChange={(v) => setTweak("serif", v)} />
      </TweaksPanel>
    </IOSDevice>
    </React.Fragment>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
