// icons.jsx — minimal line icon set for Vital. Stroke = currentColor.
const Ic = {};

function mk(name, content, vb = "0 0 24 24") {
  Ic[name] = ({ size = 24, stroke = 2, fill = "none", style, ...rest }) => (
    <svg width={size} height={size} viewBox={vb} fill={fill}
      stroke="currentColor" strokeWidth={stroke} strokeLinecap="round"
      strokeLinejoin="round" style={style} {...rest}>
      {content}
    </svg>
  );
}

mk("today", <><path d="M4 5h16M4 12h16M4 19h10" /></>);
mk("compass", <><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5 5-2z" fill="currentColor" stroke="none" /></>);
mk("pulse", <><path d="M3 12h3l2.5-7 4 14L16 9l1.5 3H21" /></>);
mk("bookmark", <><path d="M6 4h12v16l-6-4-6 4V4z" /></>);
mk("bookmarkFill", <><path d="M6 4h12v16l-6-4-6 4V4z" fill="currentColor" /></>);
mk("search", <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4-4" /></>);
mk("back", <><path d="M15 5l-7 7 7 7" /></>);
mk("share", <><path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v7a1 1 0 001 1h12a1 1 0 001-1v-7" /></>);
mk("send", <><path d="M5 12l14-7-5 14-3-5-6-2z" /></>);
mk("play", <><path d="M7 4l13 8-13 8V4z" fill="currentColor" stroke="none" /></>);
mk("pause", <><rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" /><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" /></>);
mk("clock", <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>);
mk("plus", <><path d="M12 5v14M5 12h14" /></>);
mk("close", <><path d="M6 6l12 12M18 6L6 18" /></>);
mk("arrowUp", <><path d="M12 19V5M6 11l6-6 6 6" /></>);
mk("arrowRight", <><path d="M5 12h14M13 6l6 6-6 6" /></>);
mk("chevron", <><path d="M9 6l6 6-6 6" /></>);
mk("dot", <><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" /></>);
mk("layers", <><path d="M12 3l9 5-9 5-9-5 9-5z" /><path d="M3 13l9 5 9-5" /></>);
mk("trend", <><path d="M3 17l6-6 4 4 8-8" /><path d="M16 7h5v5" /></>);
mk("globe", <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.5 2.5 15 0 18M12 3c-2.5 2.5-2.5 15 0 18" /></>);

// AI sparkle — a 4-point star + small twinkle
function Sparkle({ size = 24, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={style}>
      <path d="M12 2c.4 4.6 2.4 6.6 7 7-4.6.4-6.6 2.4-7 7-.4-4.6-2.4-6.6-7-7 4.6-.4 6.6-2.4 7-7z" />
      <path d="M19 14c.2 2 .9 2.8 3 3-2.1.2-2.8.9-3 3-.2-2-.9-2.8-3-3 2.1-.2 2.8-.9 3-3z" opacity="0.7" />
    </svg>
  );
}
Ic.sparkle = ({ size = 24, style }) => <Sparkle size={size} style={style} />;

Object.assign(window, { Ic });
