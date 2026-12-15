import React, { useEffect, useMemo, useRef, useState } from "react";
import Avatar from "./Avatar.jsx";
import DialogSheet from "./DialogSheet.jsx";
import NewChatModal from "./NewChatModal.jsx";
import { searchPeople } from "../telegram.js";
import { formatTime } from "../utils.js";
import { folderUnread, inFolder } from "../folders.js";

const THEMES = [
  { k: "auto", label: "Auto" },
  { k: "light", label: "Clair" },
  { k: "dark", label: "Sombre" },
];

function DialogRow({ d, active, typing, onOpen, onMenu }) {
  const timer = useRef(null);
  const longPressed = useRef(false);

  const startPress = () => {
    longPressed.current = false;
    timer.current = setTimeout(() => {
      longPressed.current = true;
      onMenu(d);
    }, 550);
  };
  const stopPress = () => clearTimeout(timer.current);

  return (
    <div
      role="button"
      tabIndex={0}
      className={`dialog ${active ? "active" : ""}`}
      onClick={() => {
        if (longPressed.current) {
          longPressed.current = false;
          return;
        }
        onOpen(d);
      }}
      onKeyDown={(e) => e.key === "Enter" && onOpen(d)}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(d);
      }}
      onTouchStart={startPress}
      onTouchEnd={stopPress}
      onTouchMove={stopPress}
      onTouchCancel={stopPress}
    >
      <Avatar entity={d.entity} title={d.title} />
      <div className="dialog-body">
        <div className="row">
          <span className="dialog-title">
            {d.pinned ? "📌 " : ""}
            {d.title}
            {d.muted ? " 🔇" : ""}
          </span>
          <span className="dialog-time">{formatTime(d.date)}</span>
        </div>
        <div className="row">
          <span className={`dialog-preview ${typing ? "typing" : ""}`}>{typing ? "écrit…" : d.preview}</span>
          {d.unread > 0 ? (
            <span className={`badge ${d.muted ? "muted-badge" : ""}`}>{d.unread > 99 ? "99+" : d.unread}</span>
          ) : d.unreadMark ? (
            <span className={`badge dot ${d.muted ? "muted-badge" : ""}`} aria-label="Marquée comme non lue" />
          ) : null}
          <button
            type="button"
            className="dialog-more"
            aria-label="Actions"
            onClick={(e) => {
              e.stopPropagation();
              onMenu(d);
            }}
          >
            ⋯
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Sidebar({
  me,
  dialogs,
  folders = [],
  loading,
  activeId,
  presence,
  theme,
  onTheme,
  onOpen,
  onOpenPeer,
  onAction,
  onLogout,
}) {
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(false);
  const [folderId, setFolderId] = useState("all");
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [newChat, setNewChat] = useState(false);
  const [global, setGlobal] = useState([]);

  const search = q.trim();
  const activeFolder = folders.find((f) => String(f.id) === String(folderId)) || null;
  // Si le dossier choisi disparaît (supprimé ailleurs), on revient à « Tous »
  useEffect(() => {
    if (folderId !== "all" && !activeFolder) setFolderId("all");
  }, [folders]);

  const archivedAll = useMemo(() => dialogs.filter((d) => d.archived), [dialogs]);
  const list = useMemo(() => {
    const s = search.toLowerCase();
    if (s) return dialogs.filter((d) => d.title.toLowerCase().includes(s));
    if (archiveOpen) return archivedAll;
    let base = dialogs.filter((d) => !d.archived);
    if (activeFolder) base = dialogs.filter((d) => inFolder(activeFolder, d));
    return base;
  }, [dialogs, search, archiveOpen, archivedAll, activeFolder]);

  // Recherche mondiale quand on tape au moins 3 lettres
  useEffect(() => {
    if (search.replace(/^@/, "").length < 3) {
      setGlobal([]);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      searchPeople(search)
        .then((r) => alive && setGlobal(r))
        .catch(() => alive && setGlobal([]));
    }, 450);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [search]);

  const globalOnly = global.filter((g) => !dialogs.some((d) => d.id === g.id));
  const archivedUnread = archivedAll.reduce((n, d) => (d.muted ? n : n + (d.unread || 0)), 0);
  const myName = me ? [me.firstName, me.lastName].filter(Boolean).join(" ") : "";
  const allUnread = dialogs.reduce((n, d) => (!d.archived && !d.muted ? n + (d.unread || 0) : n), 0);

  return (
    <aside className="sidebar">
      <header className="sidebar-head">
        {archiveOpen && !search ? (
          <button className="icon-btn" onClick={() => setArchiveOpen(false)} aria-label="Retour">
            ←
          </button>
        ) : (
          <button className="icon-btn" onClick={() => setMenu((m) => !m)} aria-label="Menu">
            ☰
          </button>
        )}
        {archiveOpen && !search ? (
          <b className="head-title">Discussions archivées</b>
        ) : (
          <input className="search" placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} />
        )}
        {menu && (
          <>
            <div className="menu-backdrop" onClick={() => setMenu(false)} />
            <div className="menu">
              <div className="menu-user">
                {myName || "Mon compte"}
                {me?.username && <small>@{me.username}</small>}
              </div>
              <button
                className="plain"
                onClick={() => {
                  setMenu(false);
                  setNewChat(true);
                }}
              >
                ✏️ Nouvelle discussion
              </button>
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

      {folders.length > 0 && !archiveOpen && !search && (
        <nav className="folder-tabs" aria-label="Dossiers">
          <button className={`folder-tab ${folderId === "all" ? "on" : ""}`} onClick={() => setFolderId("all")}>
            Tous{allUnread > 0 && <span className="tab-badge">{allUnread > 99 ? "99+" : allUnread}</span>}
          </button>
          {folders.map((f) => {
            const n = folderUnread(f, dialogs);
            return (
              <button
                key={f.id}
                className={`folder-tab ${String(folderId) === String(f.id) ? "on" : ""}`}
                onClick={() => setFolderId(String(f.id))}
              >
                {f.emoticon} {f.title}
                {n > 0 && <span className="tab-badge">{n > 99 ? "99+" : n}</span>}
              </button>
            );
          })}
        </nav>
      )}

      <div className="dialogs">
        {loading && <p className="muted pad">Chargement des discussions…</p>}
        {!loading && !archiveOpen && !search && !activeFolder && archivedAll.length > 0 && (
          <button className="dialog archive-row" onClick={() => setArchiveOpen(true)}>
            <span className="archive-ico">🗄️</span>
            <div className="dialog-body">
              <div className="row">
                <span className="dialog-title">Discussions archivées</span>
                {archivedUnread > 0 && <span className="badge muted-badge">{archivedUnread}</span>}
              </div>
              <div className="dialog-preview">{archivedAll.length} discussion{archivedAll.length > 1 ? "s" : ""}</div>
            </div>
          </button>
        )}
        {!loading && !list.length && !globalOnly.length && (
          <p className="muted pad">
            {search ? "Aucun résultat." : archiveOpen ? "Aucune discussion archivée." : activeFolder ? "Ce dossier est vide." : "Aucune discussion."}
          </p>
        )}
        {list.map((d) => (
          <DialogRow
            key={d.id}
            d={d}
            active={activeId === d.id}
            typing={presence.typing[d.id]}
            onOpen={onOpen}
            onMenu={setSheet}
          />
        ))}
        {search && globalOnly.length > 0 && (
          <>
            <div className="people-label">Recherche mondiale</div>
            {globalOnly.map((d) => (
              <button key={d.id} className="dialog" onClick={() => onOpenPeer(d)}>
                <Avatar entity={d.entity} title={d.title} />
                <div className="dialog-body">
                  <div className="dialog-title">{d.title}</div>
                  <div className="dialog-preview">
                    {d.entity?.username ? `@${d.entity.username}` : d.isBroadcast ? "Canal" : d.isGroup ? "Groupe" : ""}
                  </div>
                </div>
              </button>
            ))}
          </>
        )}
      </div>

      <button className="fab" onClick={() => setNewChat(true)} aria-label="Nouvelle discussion" title="Nouvelle discussion">
        ✏️
      </button>

      {sheet && (
        <DialogSheet
          dialog={dialogs.find((x) => x.id === sheet.id) || sheet}
          folders={folders}
          onAction={onAction}
          onClose={() => setSheet(null)}
        />
      )}
      {newChat && (
        <NewChatModal
          onClose={() => setNewChat(false)}
          onPick={(d) => {
            setNewChat(false);
            onOpenPeer(d);
          }}
        />
      )}
    </aside>
  );
}
