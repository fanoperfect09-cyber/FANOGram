import React, { useEffect, useMemo, useRef, useState } from "react";
import Avatar from "./Avatar.jsx";
import { Icon } from "./Icons.jsx";
import { formatTime } from "../utils.js";
import { folderDialogs, unreadOf } from "../folders.js";
import { entityName, searchPublic } from "../telegram.js";
import { getDraft, useDrafts } from "../drafts.js";
import DialogSheet from "./DialogSheet.jsx";

const PAGE = 40; // nombre de discussions affichées à la fois (la liste s'allonge quand on défile)

// Contenu de l'onglet « Échanges » : dossiers, liste des discussions, archives, recherche
export default function Sidebar({
  dialogs,
  loading,
  activeId,
  presence,
  onOpen,
  folders,
  archived,
  onLoadArchive,
  onAction,
  q,
  view,
  onViewChange,
  onOpenEntity,
  onNewChat,
  banner,
}) {
  useDrafts(); // se met à jour quand un brouillon change
  const [folderId, setFolderId] = useState("all"); // "all" | id d'un dossier
  const [dmenu, setDmenu] = useState(null); // discussion dont le menu est ouvert
  const [global, setGlobal] = useState([]);
  const [shown, setShown] = useState(PAGE);
  const pressTimer = useRef(null);
  const longPressed = useRef(false);

  const currentFolder = folders.find((f) => f.id === folderId) || null;

  // Si le dossier affiché a été supprimé, on revient à « Toutes »
  useEffect(() => {
    if (folderId !== "all" && !currentFolder) setFolderId("all");
  }, [folders]);

  useEffect(() => {
    setShown(PAGE);
  }, [view, folderId, q]);

  // Archives : on charge la liste la première fois qu'on l'ouvre
  useEffect(() => {
    if (view === "archive" && archived === null) onLoadArchive();
  }, [view]);

  const baseList = useMemo(() => {
    if (view === "archive") return (archived || []).map((d) => ({ ...d, archivedNow: true }));
    if (currentFolder) return folderDialogs(currentFolder, dialogs);
    return dialogs;
  }, [view, archived, currentFolder, dialogs]);

  const query = q.trim().toLowerCase();
  const list = useMemo(() => {
    if (!query) return baseList;
    const source = view === "archive" ? baseList : dialogs;
    return source.filter((d) => d.title.toLowerCase().includes(query));
  }, [baseList, dialogs, query, view]);

  // Recherche publique (utilisateurs, groupes, canaux) quand on tape au moins 3 lettres
  useEffect(() => {
    const s = q.trim().replace(/^@/, "");
    if (s.length < 3 || view === "archive") {
      setGlobal([]);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      searchPublic(s)
        .then((r) => alive && setGlobal(r))
        .catch(() => alive && setGlobal([]));
    }, 450);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, view]);

  const globalList = useMemo(() => {
    const known = new Set(dialogs.map((d) => d.title));
    return global.filter((e) => !known.has(entityName(e))).slice(0, 12);
  }, [global, dialogs]);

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

  const archivedUnread = unreadOf(archived || []);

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
    <div className="chats-tab">
      {view === "archive" && (
        <header className="sub-head">
          <button className="icon-btn" onClick={() => onViewChange("main")} aria-label="Retour">
            <Icon name="back" size={22} />
          </button>
          <b>Discussions archivées</b>
        </header>
      )}

      {view === "main" && folders.length > 0 && (
        <nav className="folder-tabs">
          {tabs.map((t) => (
            <button
              key={t.id}
              className={(currentFolder ? currentFolder.id : "all") === t.id ? "on" : ""}
              onClick={() => setFolderId(t.id)}
            >
              {t.title}
              {t.badge > 0 && <span className="tab-badge">{t.badge > 99 ? "99+" : t.badge}</span>}
            </button>
          ))}
        </nav>
      )}

      <div
        className="dialogs"
        onScroll={(e) => {
          const el = e.currentTarget;
          if (shown < list.length && el.scrollHeight - el.scrollTop - el.clientHeight < 600) setShown((n) => n + PAGE);
        }}
      >
        {view === "main" && currentFolder && (
          <div className="folder-bar">
            <button className="link-btn" onClick={() => onAction("renameFolder", currentFolder)}>
              ✏️ Renommer
            </button>
            <button className="link-btn danger" onClick={() => onAction("deleteFolder", currentFolder)}>
              🗑️ Supprimer le dossier
            </button>
          </div>
        )}
        {view === "main" && !currentFolder && !query && banner}
        {view === "main" && !currentFolder && !query && (
          <button className="dialog archive-row" onClick={() => onViewChange("archive")}>
            <span className="archive-ico">📦</span>
            <span className="dialog-title">Discussions archivées</span>
            {archivedUnread > 0 && <span className="badge muted-badge">{archivedUnread}</span>}
          </button>
        )}

        {loading && <p className="muted pad">Chargement des discussions…</p>}
        {view === "archive" && archived === null && <p className="muted pad">Chargement…</p>}
        {!loading && !list.length && !globalList.length && (view !== "archive" || archived !== null) && (
          <p className="muted pad">
            {view === "archive" ? "Aucune discussion archivée." : query ? "Aucun résultat." : "Aucune discussion."}
          </p>
        )}

        {list.slice(0, shown).map((d) => {
          const typing = presence.typing[d.id];
          const pinned = d.folderPinned ?? d.pinned;
          const draft = d.id !== activeId ? getDraft(d.id) : "";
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
                    <span className={`dialog-preview ${typing ? "typing" : ""}`}>
                      {typing ? (
                        "écrit…"
                      ) : draft ? (
                        <>
                          <span className="draft-label">Brouillon : </span>
                          {draft}
                        </>
                      ) : (
                        d.preview
                      )}
                    </span>
                    {d.unread > 0 && (
                      <span className={`badge ${d.muted ? "muted-badge" : ""}`}>{d.unread > 99 ? "99+" : d.unread}</span>
                    )}
                  </div>
                </div>
              </button>
              <button className="dialog-more" onClick={() => setDmenu(d)} aria-label="Actions">
                ⋯
              </button>
            </div>
          );
        })}

        {globalList.length > 0 && (
          <>
            <h3 className="sec">Résultats de la recherche</h3>
            {globalList.map((e) => (
              <button key={`${e.className}${e.id}`} className="dialog" onClick={() => onOpenEntity(e)}>
                <Avatar entity={e} title={entityName(e)} size={44} />
                <div className="dialog-body">
                  <div className="dialog-title">{entityName(e)}</div>
                  <div className="dialog-preview">{e.username ? `@${e.username}` : e.className === "User" ? "Utilisateur" : "Canal ou groupe"}</div>
                </div>
              </button>
            ))}
          </>
        )}
      </div>

      {onNewChat && !query && (
        <button className="fab" onClick={onNewChat} aria-label="Nouvelle discussion" title="Nouvelle discussion">
          ✎
        </button>
      )}

      {dmenu && (
        <DialogSheet
          dialog={{ ...dmenu, archived: view === "archive" }}
          folders={folders}
          onAction={onAction}
          onClose={() => setDmenu(null)}
        />
      )}
    </div>
  );
}
