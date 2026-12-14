import React, { useMemo, useRef, useState } from "react";
import Avatar from "./Avatar.jsx";
import { formatTime } from "../utils.js";
import { folderDialogs, unreadOf } from "../folders.js";

const THEMES = [
  { k: "auto", label: "Auto" },
  { k: "light", label: "Clair" },
  { k: "dark", label: "Sombre" },
];

export default function Sidebar({
  me,
  dialogs,
  loading,
  activeId,
  presence,
  theme,
  onTheme,
  onOpen,
  onLogout,
  folders,
  archived,
  onLoadArchive,
  onAction,
}) {
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(false);
  const [folderId, setFolderId] = useState("all"); // "all" | id d'un dossier
  const [view, setView] = useState("main"); // main | archive
  const [dmenu, setDmenu] = useState(null); // discussion dont le menu est ouvert
  const pressTimer = useRef(null);
  const longPressed = useRef(false);

  const currentFolder = folders.find((f) => f.id === folderId) || null;
  // Si le dossier sélectionné a été supprimé, on revient à « Toutes »
  const effectiveFolder = folderId !== "all" && !currentFolder ? null : currentFolder;

  const baseList = useMemo(() => {
    if (view === "archive") return (archived || []).map((d) => ({ ...d, archivedNow: true }));
    if (effectiveFolder) return folderDialogs(effectiveFolder, dialogs);
    return dialogs;
  }, [view, archived, effectiveFolder, dialogs]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return baseList;
    const source = view === "archive" ? baseList : dialogs;
    return source.filter((d) => d.title.toLowerCase().includes(s));
  }, [baseList, dialogs, q, view]);

  const tabs = useMemo(
    () => [
      { id: "all", title: "Toutes", badge: unreadOf(dialogs) },
      ...folders.map((f) => ({
        id: f.id,
        title: `${f.emoticon ? f.emoticon + " " : ""}${f.title}`,
        badge: unreadOf(folderDialogs(f, dialogs)),
      })),
    ],
    [folders, dialogs]
  );

  const myName = me ? [me.firstName, me.lastName].filter(Boolean).join(" ") : "";
  const archivedUnread = unreadOf(archived || []);

  function openArchive() {
    setView("archive");
    setQ("");
    if (archived === null) onLoadArchive();
  }

  function startPress(d) {
    longPressed.current = false;
    clearTimeout(pressTimer.current);
    pressTimer.current = setTimeout(() => {
      longPressed.current = true;
      setDmenu(d);
    }, 500);
  }
  const endPress = () => clearTimeout(pressTimer.current);

  function choose(d) {
    if (longPressed.current) {
      longPressed.current = false;
      return;
    }
    onOpen(d);
  }

  return (
    <aside className="sidebar">
      <header className="sidebar-head">
        {view === "archive" ? (
          <>
            <button className="icon-btn" onClick={() => setView("main")} aria-label="Retour">
              ←
            </button>
            <b className="grow">Discussions archivées</b>
          </>
        ) : (
          <>
            <button className="icon-btn" onClick={() => setMenu((m) => !m)} aria-label="Menu">
              ☰
            </button>
            <input className="search" placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} />
          </>
        )}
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

      {view === "main" && folders.length > 0 && (
        <nav className="folder-tabs">
          {tabs.map((t) => (
            <button
              key={t.id}
              className={(effectiveFolder ? effectiveFolder.id : "all") === t.id ? "on" : ""}
              onClick={() => setFolderId(t.id)}
            >
              {t.title}
              {t.badge > 0 && <span className="tab-badge">{t.badge > 99 ? "99+" : t.badge}</span>}
            </button>
          ))}
        </nav>
      )}

      <div className="dialogs">
        {view === "main" && !effectiveFolder && !q && (
          <button className="dialog archive-row" onClick={openArchive}>
            <span className="archive-ico">📦</span>
            <span className="dialog-title">Discussions archivées</span>
            {archivedUnread > 0 && <span className="badge muted-badge">{archivedUnread}</span>}
          </button>
        )}

        {loading && <p className="muted pad">Chargement des discussions…</p>}
        {view === "archive" && archived === null && <p className="muted pad">Chargement…</p>}
        {!loading && !list.length && (view !== "archive" || archived !== null) && (
          <p className="muted pad">{view === "archive" ? "Aucune discussion archivée." : "Aucune discussion."}</p>
        )}

        {list.map((d) => {
          const typing = presence.typing[d.id];
          const pinned = d.folderPinned ?? d.pinned;
          return (
            <div key={d.id} className="dialog-wrap">
              <button
                className={`dialog ${activeId === d.id ? "active" : ""}`}
                onClick={() => choose(d)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setDmenu(d);
                }}
                onTouchStart={() => startPress(d)}
                onTouchEnd={endPress}
                onTouchMove={endPress}
              >
                <Avatar entity={d.entity} title={d.title} />
                <div className="dialog-body">
                  <div className="row">
                    <span className="dialog-title">
                      {d.title}
                      {d.muted ? " 🔕" : ""}
                    </span>
                    <span className="dialog-time">
                      {pinned && view !== "archive" ? "📌 " : ""}
                      {formatTime(d.date)}
                    </span>
                  </div>
                  <div className="row">
                    <span className={`dialog-preview ${typing ? "typing" : ""}`}>{typing ? "écrit…" : d.preview}</span>
                    {d.unread > 0 && <span className={`badge ${d.muted ? "muted-badge" : ""}`}>{d.unread > 99 ? "99+" : d.unread}</span>}
                  </div>
                </div>
              </button>
              <button className="dialog-more" onClick={() => setDmenu(d)} aria-label="Actions">
                ⋯
              </button>
            </div>
          );
        })}
      </div>

      {dmenu && (
        <>
          <div className="menu-backdrop" onClick={() => setDmenu(null)} />
          <div className="dsheet">
            <div className="dsheet-title">{dmenu.title}</div>
            {view !== "archive" && (
              <button
                onClick={() => {
                  onAction(dmenu, "pin");
                  setDmenu(null);
                }}
              >
                {dmenu.pinned ? "📌 Désépingler" : "📌 Épingler"}
              </button>
            )}
            <button
              onClick={() => {
                onAction(dmenu, "mute");
                setDmenu(null);
              }}
            >
              {dmenu.muted ? "🔔 Activer les notifications" : "🔕 Mettre en sourdine"}
            </button>
            <button
              onClick={() => {
                onAction(dmenu, "archive");
                setDmenu(null);
              }}
            >
              {view === "archive" ? "📤 Désarchiver" : "📦 Archiver"}
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
