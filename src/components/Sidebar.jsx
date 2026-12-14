import React, { useMemo, useState } from "react";
import Avatar from "./Avatar.jsx";
import { formatTime } from "../utils.js";

const THEMES = [
  { k: "auto", label: "Auto" },
  { k: "light", label: "Clair" },
  { k: "dark", label: "Sombre" },
];

export default function Sidebar({ me, dialogs, loading, activeId, presence, theme, onTheme, onOpen, onLogout }) {
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(false);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return dialogs;
    return dialogs.filter((d) => d.title.toLowerCase().includes(s));
  }, [dialogs, q]);

  const myName = me ? [me.firstName, me.lastName].filter(Boolean).join(" ") : "";

  return (
    <aside className="sidebar">
      <header className="sidebar-head">
        <button className="icon-btn" onClick={() => setMenu((m) => !m)} aria-label="Menu">
          ☰
        </button>
        <input className="search" placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} />
        {menu && (
          <>
            <div className="menu-backdrop" onClick={() => setMenu(false)} />
            <div className="menu">
              <div className="menu-user">
                {myName || "Mon compte"}
                {me?.username && <small>@{me.username}</small>}
              </div>
              <div className="menu-label">Thème</div>
              <div className="seg">
                {THEMES.map((t) => (
                  <button key={t.k} className={theme === t.k ? "on" : ""} onClick={() => onTheme(t.k)}>
                    {t.label}
                  </button>
                ))}
              </div>
              <button className="danger" onClick={onLogout}>
                Se déconnecter
              </button>
            </div>
          </>
        )}
      </header>

      <div className="dialogs">
        {loading && <p className="muted pad">Chargement des discussions…</p>}
        {!loading && !list.length && <p className="muted pad">Aucune discussion.</p>}
        {list.map((d) => {
          const typing = presence.typing[d.id];
          return (
            <button
              key={d.id}
              className={`dialog ${activeId === d.id ? "active" : ""}`}
              onClick={() => onOpen(d)}
            >
              <Avatar entity={d.entity} title={d.title} />
              <div className="dialog-body">
                <div className="row">
                  <span className="dialog-title">{d.pinned ? "📌 " : ""}{d.title}</span>
                  <span className="dialog-time">{formatTime(d.date)}</span>
                </div>
                <div className="row">
                  <span className={`dialog-preview ${typing ? "typing" : ""}`}>{typing ? "écrit…" : d.preview}</span>
                  {d.unread > 0 && <span className="badge">{d.unread > 99 ? "99+" : d.unread}</span>}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
