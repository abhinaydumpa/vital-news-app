// screens-more.jsx — Discover, Pulse, Saved
// ── DISCOVER ──────────────────────────────────────────────
function ClusterCard({ c }) {
  const [press, setPress] = React.useState(false);
  return (
    <div
      onMouseDown={() => setPress(true)}
      onMouseUp={() => setPress(false)}
      onMouseLeave={() => setPress(false)}
      style={{
        border: "1px solid var(--line)", borderRadius: 20, padding: 18,
        background: "var(--paper)", cursor: "pointer",
        transform: press ? "scale(0.985)" : "scale(1)", transition: "transform .15s",
        WebkitTapHighlightColor: "transparent",
      }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{
          display: "inline-flex", alignItems: "center", gap: 8,
          fontFamily: "var(--mono)", fontSize: 11, fontWeight: 600,
          letterSpacing: "0.1em", textTransform: "uppercase", color: toneVar(c.tone),
        }}><Ic.trend size={14} /> {c.count} stories</span>
        <PulseMeter v={c.pulse} tone={c.tone} />
      </div>
      <h3 style={{
        fontFamily: "var(--serif)", fontSize: 22, lineHeight: 1.15, fontWeight: 500,
        letterSpacing: "-0.015em", margin: "11px 0 0", color: "var(--ink)",
      }}>{c.label}</h3>
      <div style={{ display: "flex", gap: 7, marginTop: 12, marginBottom: 12 }}>
        <span style={{ color: "var(--clay)", flexShrink: 0, marginTop: 1 }}><Ic.sparkle size={15} /></span>
        <p style={{
          fontFamily: "var(--sans)", fontSize: 14, lineHeight: 1.5, margin: 0,
          color: "var(--ink-2)", textWrap: "pretty",
        }}>{c.synth}</p>
      </div>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        paddingTop: 12, borderTop: "1px solid var(--line)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {c.sources.slice(0, 4).map((s, i) => (
            <span key={s} title={s} style={{
              width: 26, height: 26, borderRadius: 999, flexShrink: 0,
              background: "var(--paper-2)", border: "1px solid var(--line)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "var(--mono)", fontSize: 11, fontWeight: 700, color: "var(--ink-2)",
              marginLeft: i === 0 ? 0 : -9,
            }}>{s[0]}</span>
          ))}
          <span style={{ fontFamily: "var(--sans)", fontSize: 12.5, color: "var(--ink-3)", marginLeft: 4 }}>
            {c.sources.length} outlets
          </span>
        </div>
        <span style={{ color: "var(--ink-3)" }}><Ic.arrowRight size={18} /></span>
      </div>
    </div>
  );
}

function PulseMeter({ v, tone }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 16 }}>
      {[0.4, 0.7, 1, 0.6, 0.85].map((h, i) => (
        <span key={i} style={{
          width: 3, borderRadius: 2,
          height: (4 + h * 12 * (v / 100) + 4) + "px",
          background: i < Math.round((v / 100) * 5) ? toneVar(tone) : "var(--line)",
        }} />
      ))}
    </div>
  );
}

function DiscoverScreen({ clusters }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div style={{ padding: "0 20px" }}>
        <div style={{
          display: "flex", alignItems: "center", gap: 11, padding: "13px 16px",
          border: "1px solid var(--line)", borderRadius: 999, background: "var(--paper-2)",
          color: "var(--ink-3)",
        }}>
          <Ic.search size={19} />
          <span style={{ fontFamily: "var(--sans)", fontSize: 15 }}>Search stories, topics, sources</span>
        </div>
      </div>

      <div style={{ padding: "0 20px" }}>
        <SectionTitle kicker="Synthesized by Vital AI" title="Trending clusters" />
        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 14 }}>
          {clusters.map((c) => <ClusterCard key={c.id} c={c} />)}
        </div>
      </div>

      <div style={{ padding: "0 20px 8px" }}>
        <SectionTitle title="Browse by topic" />
        <div style={{
          display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 14,
        }}>
          {VITAL_TOPICS.map((t, i) => (
            <div key={t} style={{
              border: "1px solid var(--line)", borderRadius: 16, padding: "16px 16px",
              display: "flex", alignItems: "center", justifyContent: "space-between",
              cursor: "pointer", background: "var(--paper)",
            }}>
              <span style={{ fontFamily: "var(--sans)", fontSize: 14.5, fontWeight: 600, color: "var(--ink)" }}>{t}</span>
              <span style={{ color: i % 2 ? "var(--teal)" : "var(--clay)" }}><Ic.arrowRight size={16} /></span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── PULSE (AI briefing) ───────────────────────────────────
function PulseScreen({ feed, onOpen }) {
  const [playing, setPlaying] = React.useState(false);
  const [idx, setIdx] = React.useState(0);
  const [elapsed, setElapsed] = React.useState(0);
  const total = 300; // 5 min
  React.useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setElapsed((e) => {
        if (e >= total) { setPlaying(false); return total; }
        return e + 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [playing]);
  React.useEffect(() => {
    setIdx(Math.min(feed.length - 1, Math.floor((elapsed / total) * feed.length)));
  }, [elapsed]);

  const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
      {/* player */}
      <div style={{ padding: "0 20px 4px" }}>
        <div style={{
          borderRadius: 24, padding: "22px 22px 20px", background: "var(--ink)",
          color: "var(--paper)", position: "relative", overflow: "hidden",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, color: "var(--clay-bright)" }}>
            <Ic.sparkle size={15} />
            <span style={{ fontFamily: "var(--mono)", fontSize: 11, fontWeight: 600, letterSpacing: "0.14em", textTransform: "uppercase" }}>
              Daily Pulse
            </span>
          </div>
          <div style={{ fontFamily: "var(--serif)", fontSize: 27, fontWeight: 500, marginTop: 10, letterSpacing: "-0.01em" }}>
            Your 5-minute briefing
          </div>
          <div style={{ fontFamily: "var(--sans)", fontSize: 13.5, color: "var(--on-ink-soft)", marginTop: 5 }}>
            Tuesday, June 10 · {feed.length} stories
          </div>

          {/* waveform */}
          <div style={{ display: "flex", alignItems: "center", gap: 3, height: 40, margin: "20px 0 14px" }}>
            {Array.from({ length: 42 }).map((_, i) => (
              <span key={i} className={playing ? "wave-bar" : ""} style={{
                flex: 1, borderRadius: 2, minWidth: 2,
                background: (i / 42) < (elapsed / total) ? "var(--clay)" : "var(--on-ink-faint)",
                height: (8 + (Math.sin(i * 1.3) * 0.5 + 0.5) * 26) + "px",
                animationDelay: (i * 0.04) + "s",
              }} />
            ))}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <button onClick={() => setPlaying((p) => !p)} style={{
              width: 52, height: 52, borderRadius: 999, border: "none", cursor: "pointer",
              background: "var(--clay)", color: "#fff", display: "flex",
              alignItems: "center", justifyContent: "center", flexShrink: 0,
            }}>{playing ? <Ic.pause size={22} /> : <Ic.play size={22} />}</button>
            <div style={{ flex: 1 }}>
              <div style={{ height: 4, borderRadius: 999, background: "var(--on-ink-faint)" }}>
                <div style={{ height: "100%", width: (elapsed / total * 100) + "%", background: "var(--paper)", borderRadius: 999 }} />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 7, fontFamily: "var(--mono)", fontSize: 11.5, color: "var(--on-ink-soft)" }}>
                <span>{fmt(elapsed)}</span><span>-{fmt(total - elapsed)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* transcript / items */}
      <div style={{ padding: "20px 20px 8px" }}>
        <SectionTitle title="In this briefing" />
        <div style={{ marginTop: 8 }}>
          {feed.map((a, i) => {
            const on = i === idx && playing;
            return (
              <div key={a.id} onClick={() => onOpen(a)} style={{
                display: "flex", gap: 14, padding: "16px 0", cursor: "pointer",
                borderBottom: i < feed.length - 1 ? "1px solid var(--line)" : "none",
                alignItems: "flex-start",
              }}>
                <span style={{
                  flexShrink: 0, width: 26, fontFamily: "var(--mono)", fontSize: 13,
                  fontWeight: 600, color: on ? "var(--clay)" : "var(--ink-3)", paddingTop: 2,
                }}>{String(i + 1).padStart(2, "0")}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <TopicLabel topic={a.topic} tone={a.tone} />
                    {on && <span style={{ fontFamily: "var(--mono)", fontSize: 10, color: "var(--clay)", letterSpacing: "0.1em" }}>● NOW</span>}
                  </div>
                  <h4 style={{
                    fontFamily: "var(--serif)", fontSize: 17, lineHeight: 1.25, fontWeight: 500,
                    margin: "7px 0 0", color: "var(--ink)", letterSpacing: "-0.01em",
                  }}>{a.title}</h4>
                  <div style={{ fontFamily: "var(--sans)", fontSize: 12.5, color: "var(--ink-3)", marginTop: 7 }}>
                    {a.source} · {a.read} min
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── SAVED ─────────────────────────────────────────────────
function SavedScreen({ items, saved, onSave, onOpen }) {
  if (items.length === 0) {
    return (
      <div style={{
        padding: "70px 40px", textAlign: "center", display: "flex",
        flexDirection: "column", alignItems: "center", gap: 14,
      }}>
        <div style={{
          width: 60, height: 60, borderRadius: 18, background: "var(--paper-2)",
          display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-3)",
        }}><Ic.bookmark size={26} stroke={1.6} /></div>
        <div style={{ fontFamily: "var(--serif)", fontSize: 21, fontWeight: 500, color: "var(--ink)" }}>
          Nothing saved yet
        </div>
        <div style={{ fontFamily: "var(--sans)", fontSize: 14.5, color: "var(--ink-2)", lineHeight: 1.5, maxWidth: 240 }}>
          Tap the bookmark on any story to keep it here for later.
        </div>
      </div>
    );
  }
  return (
    <div style={{ padding: "0 20px", display: "flex", flexDirection: "column" }}>
      {items.map((a, i) => (
        <React.Fragment key={a.id}>
          {i > 0 && <div style={{ height: 1, background: "var(--line)", margin: "20px 0" }} />}
          <RowCard a={a} saved={saved.has(a.id)} onSave={onSave} onOpen={onOpen} />
        </React.Fragment>
      ))}
    </div>
  );
}

function SectionTitle({ kicker, title }) {
  return (
    <div>
      {kicker && (
        <div style={{ marginBottom: 5 }}>
          <span style={{
            fontFamily: "var(--mono)", fontSize: 10.5, fontWeight: 600,
            letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--clay)",
          }}>{kicker}</span>
        </div>
      )}
      <h2 style={{
        fontFamily: "var(--serif)", fontSize: 22, fontWeight: 500,
        letterSpacing: "-0.015em", margin: 0, color: "var(--ink)",
      }}>{title}</h2>
    </div>
  );
}

Object.assign(window, { DiscoverScreen, PulseScreen, SavedScreen, SectionTitle });
