// screens-home.jsx — Today feed
function BriefingHero({ onOpen }) {
  return (
    <button onClick={onOpen} style={{
      width: "100%", textAlign: "left", border: "none", cursor: "pointer",
      borderRadius: 24, padding: 20, color: "var(--paper)",
      background: "var(--ink)", position: "relative", overflow: "hidden",
      display: "block", WebkitTapHighlightColor: "transparent",
    }}>
      <div style={{
        position: "absolute", right: -40, top: -40, width: 180, height: 180,
        borderRadius: 999, background: "var(--clay)", opacity: 0.22, filter: "blur(8px)",
      }} />
      <div style={{ position: "relative" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, color: "var(--clay-bright)" }}>
          <Ic.sparkle size={15} />
          <span style={{
            fontFamily: "var(--mono)", fontSize: 11, fontWeight: 600,
            letterSpacing: "0.14em", textTransform: "uppercase",
          }}>Your morning briefing</span>
        </div>
        <div style={{
          fontFamily: "var(--serif)", fontSize: 25, lineHeight: 1.15, marginTop: 12,
          fontWeight: 500, letterSpacing: "-0.01em", maxWidth: "92%",
        }}>Six stories, synthesized for you in a five-minute read.</div>
        <div style={{
          display: "flex", alignItems: "center", gap: 12, marginTop: 18,
        }}>
          <span style={{
            display: "inline-flex", alignItems: "center", gap: 8,
            background: "var(--clay)", color: "#fff", borderRadius: 999,
            padding: "9px 16px 9px 14px", fontFamily: "var(--sans)",
            fontSize: 14, fontWeight: 600, whiteSpace: "nowrap",
          }}><Ic.play size={15} /> Play briefing</span>
          <span style={{
            fontFamily: "var(--sans)", fontSize: 13, color: "var(--on-ink-soft)",
          }}>Updated 6:40 AM</span>
        </div>
      </div>
    </button>
  );
}

function ChipRow({ topics, active, onPick }) {
  return (
    <div style={{
      display: "flex", gap: 8, overflowX: "auto", padding: "0 20px",
      scrollbarWidth: "none", WebkitOverflowScrolling: "touch",
    }} className="no-sb">
      {["For You", ...topics].map((t) => {
        const on = active === t;
        return (
          <button key={t} onClick={() => onPick(t)} style={{
            flexShrink: 0, border: "1px solid " + (on ? "var(--ink)" : "var(--line)"),
            background: on ? "var(--ink)" : "transparent",
            color: on ? "var(--paper)" : "var(--ink-2)",
            borderRadius: 999, padding: "8px 15px", cursor: "pointer",
            fontFamily: "var(--sans)", fontSize: 13.5, fontWeight: 600,
            whiteSpace: "nowrap", transition: "background .2s, color .2s",
            WebkitTapHighlightColor: "transparent",
          }}>{t}</button>
        );
      })}
    </div>
  );
}

function LeadCard({ a, saved, onSave, onOpen }) {
  return (
    <div onClick={() => onOpen(a)} style={{ cursor: "pointer" }}>
      <Photo label={a.image} tone={a.tone} height={208} round={18} />
      <div style={{ marginTop: 14 }}>
        <TopicLabel topic={a.topic} tone={a.tone} />
        <h2 style={{
          fontFamily: "var(--serif)", fontSize: 26, lineHeight: 1.12,
          fontWeight: 500, letterSpacing: "-0.015em", margin: "9px 0 0",
          color: "var(--ink)", textWrap: "pretty",
        }}>{a.title}</h2>
        <p style={{
          fontFamily: "var(--serif)", fontSize: 16, lineHeight: 1.45,
          color: "var(--ink-2)", margin: "10px 0 0", fontStyle: "italic",
        }}>{a.dek}</p>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 14 }}>
          <MetaRow source={a.source} time={a.time} read={a.read} />
          <SaveButton saved={saved} onSave={(e) => { e.stopPropagation(); onSave(a.id); }} />
        </div>
      </div>
    </div>
  );
}

function RowCard({ a, saved, onSave, onOpen }) {
  return (
    <div onClick={() => onOpen(a)} style={{
      display: "flex", gap: 14, cursor: "pointer", alignItems: "flex-start",
    }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <TopicLabel topic={a.topic} tone={a.tone} />
        <h3 style={{
          fontFamily: "var(--serif)", fontSize: 18.5, lineHeight: 1.2,
          fontWeight: 500, letterSpacing: "-0.01em", margin: "8px 0 0",
          color: "var(--ink)", textWrap: "pretty",
        }}>{a.title}</h3>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 11 }}>
          <MetaRow source={a.source} time={a.time} read={a.read} />
          <SaveButton saved={saved} onSave={(e) => { e.stopPropagation(); onSave(a.id); }} small />
        </div>
      </div>
      <Photo label="" tone={a.tone} height={84} round={12} style={{ width: 84, flexShrink: 0 }} />
    </div>
  );
}

function SaveButton({ saved, onSave, small }) {
  const s = small ? 18 : 20;
  return (
    <button onClick={onSave} style={{
      border: "none", background: "none", cursor: "pointer", padding: 4,
      color: saved ? "var(--clay)" : "var(--ink-3)", display: "flex",
      WebkitTapHighlightColor: "transparent",
    }}>
      {saved ? <Ic.bookmarkFill size={s} /> : <Ic.bookmark size={s} stroke={1.8} />}
    </button>
  );
}

function HomeScreen({ feed, active, onPick, saved, onSave, onOpen, onBriefing }) {
  const [lead, ...rest] = feed;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22, paddingBottom: 8 }}>
      <div style={{ padding: "0 20px" }}>
        <BriefingHero onOpen={onBriefing} />
      </div>
      <ChipRow topics={VITAL_TOPICS} active={active} onPick={onPick} />
      <div style={{ padding: "0 20px" }}>
        {lead
          ? <LeadCard a={lead} saved={saved.has(lead.id)} onSave={onSave} onOpen={onOpen} />
          : <Empty />}
      </div>
      {rest.length > 0 && (
        <div style={{ padding: "0 20px", display: "flex", flexDirection: "column" }}>
          {rest.map((a, i) => (
            <React.Fragment key={a.id}>
              <div style={{ height: 1, background: "var(--line)", margin: "4px 0 20px" }} />
              <RowCard a={a} saved={saved.has(a.id)} onSave={onSave} onOpen={onOpen} />
              <div style={{ height: 20 }} />
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

function Empty() {
  return (
    <div style={{
      padding: "48px 0", textAlign: "center", color: "var(--ink-3)",
      fontFamily: "var(--sans)", fontSize: 15,
    }}>No stories in this topic yet.</div>
  );
}

Object.assign(window, { HomeScreen });
