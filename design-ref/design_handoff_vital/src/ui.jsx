// ui.jsx — shared visual atoms for Vital
const toneVar = (t) => (t === "teal" ? "var(--teal)" : "var(--clay)");
const toneSoft = (t) => (t === "teal" ? "var(--teal-soft)" : "var(--clay-soft)");

// Mono uppercase category label
function TopicLabel({ topic, tone = "clay", style }) {
  return (
    <span style={{
      fontFamily: "var(--mono)", fontSize: 11, fontWeight: 600,
      letterSpacing: "0.14em", textTransform: "uppercase",
      color: toneVar(tone), ...style,
    }}>{topic}</span>
  );
}

// Striped placeholder image with mono caption
function Photo({ label, height = 200, round = 16, tone = "clay", style }) {
  return (
    <div style={{
      height, borderRadius: round, position: "relative", overflow: "hidden",
      background: "var(--paper-2)",
      backgroundImage: "repeating-linear-gradient(135deg, transparent 0 11px, var(--hair) 11px 12px)",
      border: "1px solid var(--line)", ...style,
    }}>
      <div style={{
        position: "absolute", left: 12, bottom: 11, display: "flex",
        alignItems: "center", gap: 7,
      }}>
        <span style={{ width: 6, height: 6, borderRadius: 999, background: toneVar(tone) }} />
        <span style={{
          fontFamily: "var(--mono)", fontSize: 10.5, letterSpacing: "0.06em",
          textTransform: "uppercase", color: "var(--ink-3)",
        }}>{label}</span>
      </div>
    </div>
  );
}

// source • time • read meta
function MetaRow({ source, time, read, style }) {
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap",
      fontFamily: "var(--sans)", fontSize: 13, color: "var(--ink-2)", ...style,
    }}>
      <span style={{ fontWeight: 600, color: "var(--ink)" }}>{source}</span>
      <span style={{ color: "var(--ink-3)" }}>·</span>
      <span>{time}</span>
      {read != null && (<>
        <span style={{ color: "var(--ink-3)" }}>·</span>
        <span>{read} min read</span>
      </>)}
    </div>
  );
}

// Small AI badge
function AIBadge({ label = "AI Summary", style }) {
  return (
    <div style={{
      display: "inline-flex", alignItems: "center", gap: 6,
      color: "var(--clay)", ...style,
    }}>
      <Ic.sparkle size={14} />
      <span style={{
        fontFamily: "var(--mono)", fontSize: 10.5, fontWeight: 600,
        letterSpacing: "0.12em", textTransform: "uppercase",
      }}>{label}</span>
    </div>
  );
}

// AI key-points card — used in feed (collapsed) and reader (open)
function KeyPoints({ points, open = true, onToggle, compact = false }) {
  return (
    <div style={{
      borderRadius: 18, padding: compact ? "14px 16px" : "18px 18px 16px",
      background: "var(--clay-soft)",
      border: "1px solid var(--clay-line)",
    }}>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        cursor: onToggle ? "pointer" : "default",
      }} onClick={onToggle}>
        <AIBadge label={compact ? "Key points" : "What you need to know"} />
        {onToggle && (
          <span style={{
            transform: open ? "rotate(90deg)" : "none", transition: "transform .25s",
            color: "var(--clay)", display: "flex",
          }}><Ic.chevron size={16} /></span>
        )}
      </div>
      <div style={{
        display: "grid",
        gridTemplateRows: open ? "1fr" : "0fr",
        transition: "grid-template-rows .32s cubic-bezier(.4,0,.2,1)",
      }}>
        <div style={{ overflow: "hidden" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 11, paddingTop: 13 }}>
            {points.map((p, i) => (
              <div key={i} style={{ display: "flex", gap: 11 }}>
                <span style={{
                  flexShrink: 0, marginTop: 7, width: 5, height: 5, borderRadius: 999,
                  background: "var(--clay)",
                }} />
                <span style={{
                  fontFamily: "var(--sans)", fontSize: 14.5, lineHeight: 1.5,
                  color: "var(--ink)",
                }}>{p}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Round icon button
function IconBtn({ icon, onClick, active, size = 40, style }) {
  return (
    <button onClick={onClick} style={{
      width: size, height: size, borderRadius: 999, border: "1px solid var(--line)",
      background: active ? "var(--ink)" : "var(--paper)", color: active ? "var(--paper)" : "var(--ink)",
      display: "flex", alignItems: "center", justifyContent: "center",
      cursor: "pointer", flexShrink: 0, transition: "transform .15s, background .2s, color .2s",
      WebkitTapHighlightColor: "transparent", ...style,
    }}
      onMouseDown={(e) => (e.currentTarget.style.transform = "scale(0.92)")}
      onMouseUp={(e) => (e.currentTarget.style.transform = "scale(1)")}
      onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
    >{icon}</button>
  );
}

Object.assign(window, { toneVar, toneSoft, TopicLabel, Photo, MetaRow, AIBadge, KeyPoints, IconBtn });
