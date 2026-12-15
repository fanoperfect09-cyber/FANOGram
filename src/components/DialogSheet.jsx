import React, { useEffect, useState } from "react";
import Avatar from "./Avatar.jsx";
import { inFolder } from "../folders.js";

const MUTES = [
  { label: "1 heure", s: 3600 },
  { label: "8 heures", s: 8 * 3600 },
  { label: "2 jours", s: 2 * 86400 },
  { label: "Pour toujours", s: -1 },
];

// Menu d'actions d'une discussion (épingler, sourdine, lu/non lu, archiver, dossiers, quitter)
export default function DialogSheet({ dialog: d, folders, onAction, onClose }) {
  const [view, setView] = useState("menu"); // menu | mute | folders | delete
  const [newName, setNewName] = useState("");
  const [forAll, setForAll] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const run = (type, arg) => {
    onClose();
    onAction(type, d, arg);
  };

  const leaveLabel = d.isBroadcast ? "Quitter le canal" : d.isGroup ? "Quitter le groupe" : "Supprimer la discussion";
  const hasUnread = d.unread > 0 || d.unreadMark;

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          {view !== "menu" && (
            <button type="button" className="icon-btn" onClick={() => setView("menu")} aria-label="Retour">
              ←
            </button>
          )}
          <Avatar entity={d.entity} title={d.title} size={36} />
          <b className="sheet-title">{d.title}</b>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>

        {view === "menu" && (
          <div className="sheet-list">
            <button type="button" onClick={() => run("pin", !d.pinned)}>
              {d.pinned ? "📌 Désépingler" : "📌 Épingler en haut"}
            </button>
            {d.muted ? (
              <button type="button" onClick={() => run("mute", 0)}>
                🔔 Réactiver les notifications
              </button>
            ) : (
              <button type="button" onClick={() => setView("mute")}>
                🔕 Mettre en sourdine…
              </button>
            )}
            {hasUnread ? (
              <button type="button" onClick={() => run("read")}>
                ✓ Marquer comme lu
              </button>
            ) : (
              <button type="button" onClick={() => run("unread")}>
                ● Marquer comme non lu
              </button>
            )}
            <button type="button" onClick={() => run("archive", !d.archived)}>
              {d.archived ? "📤 Désarchiver" : "🗄️ Archiver"}
            </button>
            <button type="button" onClick={() => setView("folders")}>
              📁 Dossiers…
            </button>
            <button type="button" className="danger" onClick={() => setView("delete")}>
              🗑️ {leaveLabel}
            </button>
          </div>
        )}

        {view === "mute" && (
          <div className="sheet-list">
            <p className="sheet-hint">Ne plus recevoir de notifications pendant :</p>
            {MUTES.map((m) => (
              <button key={m.s} type="button" onClick={() => run("mute", m.s)}>
                🔕 {m.label}
              </button>
            ))}
          </div>
        )}

        {view === "folders" && (
          <div className="sheet-list">
            {folders.length === 0 && <p className="sheet-hint">Vous n’avez pas encore de dossier.</p>}
            {folders.map((f) => {
              const inside = inFolder(f, d);
              return (
                <button key={f.id} type="button" onClick={() => run("folder", { folder: f, inside: !inside })}>
                  {inside ? "☑" : "☐"} {f.emoticon} {f.title}
                </button>
              );
            })}
            <div className="sheet-new">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nouveau dossier (12 lettres max)"
                maxLength={12}
              />
              <button
                type="button"
                className="pv-btn"
                disabled={!newName.trim()}
                onClick={() => run("newFolder", newName.trim())}
              >
                Créer
              </button>
            </div>
          </div>
        )}

        {view === "delete" && (
          <div className="sheet-list">
            <p className="sheet-hint">
              {d.isUser
                ? "La discussion disparaîtra de votre liste et son historique sera effacé de votre côté."
                : d.isBroadcast
                ? "Vous ne recevrez plus les publications de ce canal."
                : "Vous quitterez ce groupe et la discussion disparaîtra de votre liste."}
            </p>
            {d.isUser && (
              <label className="pv-check">
                <input type="checkbox" checked={forAll} onChange={(e) => setForAll(e.target.checked)} />
                <span>Supprimer aussi pour {d.title}</span>
              </label>
            )}
            <div className="sheet-actions">
              <button type="button" className="pv-btn ghost" onClick={() => setView("menu")}>
                Annuler
              </button>
              <button type="button" className="pv-btn danger-fill" onClick={() => run("leave", forAll)}>
                {d.isUser ? "Supprimer" : "Quitter"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
