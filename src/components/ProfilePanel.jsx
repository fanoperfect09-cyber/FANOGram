import React, { useEffect, useState } from "react";
import { getProfileInfo, loadThumb, searchMessages, statusText, downloadFile } from "../telegram.js";
import Avatar from "./Avatar.jsx";
import GroupTools from "./GroupTools.jsx";

const TABS = [
  { k: "photos", label: "Photos" },
  { k: "files", label: "Fichiers" },
  { k: "links", label: "Liens" },
];

function Thumb({ message, onOpen }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let alive = true;
    loadThumb(message).then((u) => alive && setSrc(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [message.id]);
  return (
    <button className="thumb" onClick={() => onOpen(message)}>
      {src ? <img src={src} alt="" /> : <span className="muted">…</span>}
    </button>
  );
}

export default function ProfilePanel({ dialog, onClose, onOpenImage, onOpenEntity, onLeave }) {
  const e = dialog.entity;
  const isGroupish = e.className === "Chat" || e.className === "Channel";
  const [info, setInfo] = useState(null);
  const [tab, setTab] = useState("photos");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getProfileInfo(e).then(setInfo);
  }, [dialog.id]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setItems([]);
    searchMessages(e, { kind: tab, limit: 60 })
      .then((r) => alive && setItems(r))
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [dialog.id, tab]);

  const status = e.className === "User" ? (e.bot ? "bot" : statusText(e.status)) : "";
  const kind = dialog.isChannel ? "Canal" : dialog.isGroup ? "Groupe" : "";

  return (
    <aside className="panel">
      <header className="panel-head">
        <button className="icon-btn" onClick={onClose} aria-label="Fermer">
          ✕
        </button>
        <b>Informations</b>
      </header>
      <div className="panel-body">
        <div className="profile-top">
          <Avatar entity={e} title={dialog.title} size={96} />
          <h2>{dialog.title}</h2>
          <div className="muted">
            {status || kind}
            {info?.members ? ` · ${info.members} membres` : ""}
          </div>
        </div>

        <dl className="profile-info">
          {info?.about && (
            <>
              <dt>{e.className === "User" ? "Bio" : "Description"}</dt>
              <dd>{info.about}</dd>
            </>
          )}
          {info?.username && (
            <>
              <dt>Pseudo</dt>
              <dd>@{info.username}</dd>
            </>
          )}
          {info?.phone && (
            <>
              <dt>Téléphone</dt>
              <dd>+{info.phone}</dd>
            </>
          )}
        </dl>

        {isGroupish && <GroupTools dialog={dialog} onOpenEntity={onOpenEntity} onLeave={onLeave} />}

        <div className="tabs">
          {TABS.map((t) => (
            <button key={t.k} className={tab === t.k ? "on" : ""} onClick={() => setTab(t.k)}>
              {t.label}
            </button>
          ))}
        </div>

        {loading && <p className="muted pad">Chargement…</p>}
        {!loading && !items.length && <p className="muted pad">Rien à afficher.</p>}

        {tab === "photos" && (
          <div className="thumb-grid">
            {items.map((m) => (
              <Thumb key={m.id} message={m} onOpen={onOpenImage} />
            ))}
          </div>
        )}
        {tab === "files" &&
          items.map((m) => (
            <button key={m.id} className="file wide" onClick={() => downloadFile(m)}>
              <span>📎</span>
              <span>{m.file?.name || "Fichier"}</span>
            </button>
          ))}
        {tab === "links" &&
          items.map((m) => {
            const url = (m.message || "").match(/https?:\/\/[^\s]+/)?.[0];
            return url ? (
              <a key={m.id} className="file wide" href={url} target="_blank" rel="noreferrer noopener">
                <span>🔗</span>
                <span className="clip">{url}</span>
              </a>
            ) : null;
          })}
      </div>
    </aside>
  );
}
