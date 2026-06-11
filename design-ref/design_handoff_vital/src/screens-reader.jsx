// screens-reader.jsx — full article reader + "Ask this article" chat
function answerFor(article, q) {
  const ql = q.toLowerCase();
  if (/(fund|who paid|conflict|sponsor)/.test(ql))
    return `The piece doesn't name a sponsor directly, but for a study this size you'd want to check the disclosure section. ${article.source} typically notes funding at the foot of the original paper. Watch for industry backing where the result favors a specific product.`;
  if (/(evidence|strong|reliable|trust|how good)/.test(ql))
    return `Reasonably strong for a single study: ${article.keyPoints[0].toLowerCase()} The usual caveats apply — one trial isn't replication, and effect sizes often shrink in the real world. I'd treat it as a credible signal, not a settled verdict.`;
  if (/(catch|limitation|downside|risk|weak)/.test(ql))
    return `The catch is in the last point: ${article.keyPoints[article.keyPoints.length - 1].toLowerCase()} That's where the headline meets reality.`;
  if (/(eli5|simple|explain|mean)/.test(ql))
    return `In plain terms: ${article.dek} The rest of the article is the evidence and the fine print behind that one sentence.`;
  // default: synthesize from key points
  return `Here's the gist. ${article.keyPoints.map(p => "• " + p).join("\n")}\n\nWant me to go deeper on any of these?`;
}

function AskSheet({ article, open, onClose }) {
  const [msgs, setMsgs] = React.useState([]);
  const [val, setVal] = React.useState("");
  const [thinking, setThinking] = React.useState(false);
  const scrollRef = React.useRef(null);

  React.useEffect(() => { if (!open) { setMsgs([]); setVal(""); setThinking(false); } }, [open]);
  React.useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [msgs, thinking]);

  const ask = (q) => {
    if (!q.trim() || thinking) return;
    setMsgs((m) => [...m, { role: "user", text: q }]);
    setVal("");
    setThinking(true);
    setTimeout(() => {
      setThinking(false);
      setMsgs((m) => [...m, { role: "ai", text: answerFor(article, q) }]);
    }, 950 + Math.random() * 500);
  };

  return (
    <div style={{
      position: "absolute", inset: 0, zIndex: 80, pointerEvents: open ? "auto" : "none",
    }}>
      <div onClick={onClose} style={{
        position: "absolute", inset: 0, background: "rgba(0,0,0,0.32)",
        opacity: open ? 1 : 0, transition: "opacity .3s",
      }} />
      <div style={{
        position: "absolute", left: 0, right: 0, bottom: 0,
        background: "var(--paper)", borderRadius: "26px 26px 0 0",
        transform: open ? "translateY(0)" : "translateY(101%)",
        transition: "transform .38s cubic-bezier(.32,.72,0,1)",
        maxHeight: "82%", display: "flex", flexDirection: "column",
        boxShadow: "0 -12px 40px rgba(0,0,0,0.18)",
        border: "1px solid var(--line)", borderBottom: "none",
      }}>
        <div style={{ display: "flex", justifyContent: "center", paddingTop: 10 }}>
          <div style={{ width: 38, height: 5, borderRadius: 999, background: "var(--line)" }} />
        </div>
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "12px 18px 12px 20px",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9, color: "var(--clay)" }}>
            <Ic.sparkle size={18} />
            <span style={{ fontFamily: "var(--sans)", fontWeight: 700, fontSize: 16, color: "var(--ink)", whiteSpace: "nowrap" }}>
              Ask this article
            </span>
          </div>
          <button onClick={onClose} style={{
            border: "none", background: "var(--paper-2)", width: 32, height: 32,
            borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer", color: "var(--ink-2)",
          }}><Ic.close size={17} /></button>
        </div>

        <div ref={scrollRef} style={{ flex: 1, overflowY: "auto", padding: "4px 20px 8px" }}>
          {msgs.length === 0 && (
            <div style={{
              fontFamily: "var(--sans)", fontSize: 14.5, lineHeight: 1.55,
              color: "var(--ink-2)", padding: "8px 2px 16px",
            }}>
              I've read the full article. Ask anything — the evidence, the funding, the caveats — and I'll answer from the text.
            </div>
          )}
          {msgs.map((m, i) => <Bubble key={i} m={m} />)}
          {thinking && <Thinking />}
        </div>

        <div style={{ padding: "0 16px 8px" }}>
          <div style={{ display: "flex", gap: 7, overflowX: "auto", paddingBottom: 10 }} className="no-sb">
            {VITAL_ASK_SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => ask(s)} style={{
                flexShrink: 0, border: "1px solid var(--clay-line)", background: "var(--clay-soft)",
                color: "var(--clay)", borderRadius: 999, padding: "7px 13px", cursor: "pointer",
                fontFamily: "var(--sans)", fontSize: 13, fontWeight: 600, whiteSpace: "nowrap",
              }}>{s}</button>
            ))}
          </div>
        </div>

        <div style={{
          display: "flex", gap: 10, padding: "10px 16px calc(16px + env(safe-area-inset-bottom))",
          borderTop: "1px solid var(--line)", alignItems: "center",
        }}>
          <input
            value={val}
            onChange={(e) => setVal(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && ask(val)}
            placeholder="Ask a question…"
            style={{
              flex: 1, border: "1px solid var(--line)", borderRadius: 999,
              padding: "12px 16px", fontFamily: "var(--sans)", fontSize: 15,
              background: "var(--paper-2)", color: "var(--ink)", outline: "none",
            }}
          />
          <button onClick={() => ask(val)} disabled={!val.trim()} style={{
            width: 44, height: 44, borderRadius: 999, border: "none",
            background: val.trim() ? "var(--clay)" : "var(--paper-2)",
            color: val.trim() ? "#fff" : "var(--ink-3)", cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
            transition: "background .2s",
          }}><Ic.send size={19} /></button>
        </div>
      </div>
    </div>
  );
}

function Bubble({ m }) {
  const ai = m.role === "ai";
  return (
    <div style={{ display: "flex", justifyContent: ai ? "flex-start" : "flex-end", marginBottom: 12 }}>
      <div style={{
        maxWidth: "86%", padding: ai ? "0" : "11px 15px",
        borderRadius: 18, background: ai ? "transparent" : "var(--ink)",
        color: ai ? "var(--ink)" : "var(--paper)",
        fontFamily: "var(--sans)", fontSize: 14.5, lineHeight: 1.55,
        whiteSpace: "pre-wrap",
      }}>
        {ai && <div style={{ marginBottom: 6 }}><AIBadge label="Vital AI" /></div>}
        {m.text}
      </div>
    </div>
  );
}

function Thinking() {
  return (
    <div style={{ display: "flex", gap: 5, padding: "2px 2px 14px", alignItems: "center" }}>
      <AIBadge label="Vital AI" />
      <div style={{ display: "flex", gap: 4, marginLeft: 4 }}>
        {[0, 1, 2].map((i) => (
          <span key={i} className="vdot" style={{
            width: 6, height: 6, borderRadius: 999, background: "var(--clay)",
            animationDelay: i * 0.16 + "s",
          }} />
        ))}
      </div>
    </div>
  );
}

function ReaderScreen({ article, saved, onSave, onClose }) {
  const [progress, setProgress] = React.useState(0);
  const [ask, setAsk] = React.useState(false);
  const scrollRef = React.useRef(null);

  const onScroll = () => {
    const el = scrollRef.current; if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    setProgress(max > 0 ? Math.min(1, el.scrollTop / max) : 0);
  };

  return (
    <div style={{
      position: "absolute", inset: 0, background: "var(--paper)",
      display: "flex", flexDirection: "column", zIndex: 40,
    }}>
      {/* top bar */}
      <div style={{
        position: "relative", zIndex: 6, paddingTop: 56,
        background: "var(--paper-90)", backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
      }}>
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "6px 16px 12px",
        }}>
          <IconBtn icon={<Ic.back size={20} />} onClick={onClose} />
          <div style={{ display: "flex", gap: 9 }}>
            <IconBtn icon={<Ic.share size={18} />} />
            <IconBtn
              icon={saved ? <Ic.bookmarkFill size={18} /> : <Ic.bookmark size={18} stroke={1.8} />}
              onClick={() => onSave(article.id)}
              active={saved}
            />
          </div>
        </div>
        <div style={{ height: 2, background: "var(--line)" }}>
          <div style={{
            height: "100%", width: (progress * 100) + "%", background: "var(--clay)",
            transition: "width .1s linear",
          }} />
        </div>
      </div>

      {/* body */}
      <div ref={scrollRef} onScroll={onScroll} style={{ flex: 1, overflowY: "auto" }}>
        <div style={{ padding: "22px 22px 140px", display: "flex", flexDirection: "column", gap: 18 }}>
          <div>
            <TopicLabel topic={article.topic} tone={article.tone} />
            <h1 style={{
              fontFamily: "var(--serif)", fontSize: 30, lineHeight: 1.1,
              fontWeight: 500, letterSpacing: "-0.02em", margin: "11px 0 0",
              color: "var(--ink)", textWrap: "pretty",
            }}>{article.title}</h1>
            <p style={{
              fontFamily: "var(--serif)", fontSize: 17.5, lineHeight: 1.45,
              fontStyle: "italic", color: "var(--ink-2)", margin: "13px 0 0",
            }}>{article.dek}</p>
            <div style={{ marginTop: 15 }}>
              <MetaRow source={article.source} time={"Today · " + article.read + " min read"} />
              <div style={{
                fontFamily: "var(--sans)", fontSize: 13, color: "var(--ink-2)", marginTop: 4,
              }}>By {article.author}</div>
            </div>
          </div>

          <Photo label={article.image} tone={article.tone} height={220} round={18} />

          <KeyPoints points={article.keyPoints} open={true} />

          {article.body.map((p, i) => (
            <p key={i} style={{
              fontFamily: "var(--serif)", fontSize: 18, lineHeight: 1.62,
              color: "var(--ink)", margin: 0, textWrap: "pretty",
            }}>{p}</p>
          ))}

          <div style={{
            marginTop: 6, paddingTop: 18, borderTop: "1px solid var(--line)",
            fontFamily: "var(--sans)", fontSize: 13, color: "var(--ink-3)",
          }}>
            Reported by {article.author} for {article.source}.
          </div>
        </div>
      </div>

      {/* Ask pill */}
      <div style={{
        position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 50,
        padding: "0 18px 26px", pointerEvents: ask ? "none" : "auto",
        opacity: ask ? 0 : 1, transition: "opacity .2s",
      }}>
        <button onClick={() => setAsk(true)} style={{
          width: "100%", border: "1px solid var(--clay-line)", cursor: "pointer",
          background: "var(--paper-90)", backdropFilter: "blur(14px)",
          WebkitBackdropFilter: "blur(14px)",
          borderRadius: 999, padding: "13px 18px", display: "flex",
          alignItems: "center", gap: 11, color: "var(--clay)",
          boxShadow: "0 8px 28px rgba(0,0,0,0.12)",
          WebkitTapHighlightColor: "transparent",
        }}>
          <Ic.sparkle size={19} />
          <span style={{
            fontFamily: "var(--sans)", fontSize: 15, fontWeight: 600, color: "var(--ink)",
          }}>Ask about this article</span>
          <span style={{ marginLeft: "auto", color: "var(--ink-3)" }}><Ic.arrowUp size={18} /></span>
        </button>
      </div>

      <AskSheet article={article} open={ask} onClose={() => setAsk(false)} />
    </div>
  );
}

Object.assign(window, { ReaderScreen });
