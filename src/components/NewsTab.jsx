import React, { useMemo, useRef } from "react";
import Avatar from "./Avatar.jsx";
import { Icon } from "./Icons.jsx";
import { ago, formatTime } from "../utils.js";
import PromoSection from "./PromoSection.jsx";

export default function NewsTab({ me, groups, loading, dialogs, onOpenStory, onPickFile, onOpenDialog, onOpenEntity, onToast }) {
  const fileRef = useRef(null);
  const mineIdx = groups.findIndex((g) => g.mine);
  const mine = mineIdx >= 0 ? groups[mineIdx] : null;

  // Les canaux auxquels l'utilisateur est abonné, les plus récents d'abord
  const channels = useMemo(
    () => dialogs.filter((d) => d.isChannel && !d.isGroup).sort((a, b) => b.date - a.date).slice(0, 30),
    [dialogs]
  );

  return (
    <div className="tab-scroll">
      <input
        type="file"
        ref={fileRef}
        accept="image/*,video/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onPickFile(f);
        }}
      />

      <h3 className="sec">Statuts</h3>

      <div className="story-line">
        <button className={`ring small ${mine ? "seen" : "none"}`} onClick={() => (mine ? onOpenStory(mineIdx) : fileRef.current?.click())}>
          {me && <Avatar entity={me} title="Moi" size={46} />}
        </button>
        <div className="story-line-text" onClick={() => (mine ? onOpenStory(mineIdx) : fileRef.current?.click())}>
          <b>Mon statut</b>
          <small className="muted">{mine ? `${mine.items.length} statut(s) · ${ago(mine.items[mine.items.length - 1].date)}` : "Partagez une photo ou une vidéo (24 h)"}</small>
        </div>
        <button className="icon-btn" onClick={() => fileRef.current?.click()} aria-label="Ajouter un statut">
          <Icon name="camera" size={22} />
        </button>
      </div>

      {loading && <p className="muted pad">Chargement des statuts…</p>}
      {!loading && groups.filter((g) => !g.mine).length === 0 && (
        <p className="muted pad small">Aucun statut de vos contacts pour le moment.</p>
      )}

      {groups.map((g, i) =>
        g.mine ? null : (
          <button key={g.key} className="story-line" onClick={() => onOpenStory(i)}>
            <span className={`ring small ${g.unread ? "new" : "seen"}`}>
              <Avatar entity={g.entity} title={g.name} size={46} />
            </span>
            <div className="story-line-text">
              <b>{g.name}</b>
              <small className="muted">
                {g.items.length} statut(s) · {ago(g.items[g.items.length - 1].date)}
              </small>
            </div>
          </button>
        )
      )}

      <PromoSection onOpenEntity={onOpenEntity} onToast={onToast} />

      <h3 className="sec">Actualités des canaux</h3>
      {!channels.length && <p className="muted pad small">Abonnez-vous à des canaux pour voir leurs actualités ici.</p>}
      {channels.map((d) => (
        <button key={d.id} className="news-card" onClick={() => onOpenDialog(d)}>
          <Avatar entity={d.entity} title={d.title} size={42} />
          <div className="news-body">
            <div className="row">
              <b className="dialog-title">{d.title}</b>
              <span className="dialog-time">{formatTime(d.date)}</span>
            </div>
            <p>{d.preview || "—"}</p>
          </div>
          {d.unread > 0 && <span className="badge">{d.unread > 99 ? "99+" : d.unread}</span>}
        </button>
      ))}
    </div>
  );
}
