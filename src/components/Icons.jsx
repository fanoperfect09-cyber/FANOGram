import React from "react";

const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

export function Icon({ name, size = 24 }) {
  const p = { ...base, width: size, height: size, "aria-hidden": true };
  switch (name) {
    case "menu":
      return (
        <svg {...p}>
          <path d="M4 6.5h16M4 12h16M4 17.5h16" />
        </svg>
      );
    case "pencil":
      return (
        <svg {...p}>
          <path d="M4 20l4.2-1 10.3-10.3a2.1 2.1 0 0 0-3-3L5.2 16 4 20z" />
          <path d="M14 7l3 3" />
        </svg>
      );
    case "chats":
      return (
        <svg {...p}>
          <path d="M20 12a8 8 0 0 1-11.5 7.2L4 20.5l1.3-4.3A8 8 0 1 1 20 12z" />
        </svg>
      );
    case "news":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="8.5" strokeDasharray="3.2 2.4" />
          <circle cx="12" cy="12" r="3.6" />
        </svg>
      );
    case "settings":
      return (
        <svg {...p}>
          <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
          <circle cx="16" cy="7" r="2.2" />
          <circle cx="8" cy="17" r="2.2" />
        </svg>
      );
    case "profile":
      return (
        <svg {...p}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      );
    case "promo":
      return (
        <svg {...p}>
          <path d="M4 10v4h3l7 4V6L7 10H4z" />
          <path d="M17.5 9a4 4 0 0 1 0 6" />
        </svg>
      );
    case "search":
      return (
        <svg {...p}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="M20 20l-4.2-4.2" />
        </svg>
      );
    case "more":
      return (
        <svg {...p} fill="currentColor" stroke="none">
          <circle cx="12" cy="5" r="1.9" />
          <circle cx="12" cy="12" r="1.9" />
          <circle cx="12" cy="19" r="1.9" />
        </svg>
      );
    case "back":
      return (
        <svg {...p}>
          <path d="M15 5l-7 7 7 7" />
        </svg>
      );
    case "close":
      return (
        <svg {...p}>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      );
    case "plus":
      return (
        <svg {...p}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case "camera":
      return (
        <svg {...p}>
          <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" />
          <circle cx="12" cy="13" r="3.5" />
        </svg>
      );
    case "chevron":
      return (
        <svg {...p}>
          <path d="M9 5l7 7-7 7" />
        </svg>
      );
    default:
      return null;
  }
}

// Étoile à facettes (style Telegram) : variant "premium" = dégradé violet-bleu-rose, "gold" = doré
const STAR = (() => {
  const cx = 12, cy = 12.8, R = 10.2, r = 4.5;
  const pt = (rad, deg) => [cx + rad * Math.cos((deg * Math.PI) / 180), cy + rad * Math.sin((deg * Math.PI) / 180)];
  const outer = [0, 1, 2, 3, 4].map((k) => pt(R, -90 + 72 * k));
  const inner = [0, 1, 2, 3, 4].map((k) => pt(r, -54 + 72 * k));
  const f = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  const outline = outer.map((o, k) => `${f(o)} ${f(inner[k])}`).join(" ");
  // une facette par branche : centre, creux précédent, pointe, creux suivant
  const facets = outer.map((o, k) => `${f([cx, cy])} ${f(inner[(k + 4) % 5])} ${f(o)} ${f(inner[k])}`);
  return { outline, facets };
})();

let starId = 0;
export function Star({ size = 24, variant = "premium" }) {
  const id = `st${++starId}`;
  const stops =
    variant === "gold"
      ? [["0", "#ffd84d"], ["1", "#f5a300"]]
      : [["0", "#6c93ff"], ["0.55", "#976fff"], ["1", "#df69d1"]];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ display: "inline-block", verticalAlign: "middle" }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          {stops.map(([o, c]) => (
            <stop key={o} offset={o} stopColor={c} />
          ))}
        </linearGradient>
      </defs>
      <polygon points={STAR.outline} fill={`url(#${id})`} stroke={`url(#${id})`} strokeWidth="2.2" strokeLinejoin="round" />
      {STAR.facets.map((p, k) => (
        <polygon key={k} points={p} fill={k % 2 ? "#000" : "#fff"} opacity={k % 2 ? 0.1 : 0.2} />
      ))}
    </svg>
  );
}
