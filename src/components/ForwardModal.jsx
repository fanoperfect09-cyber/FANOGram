import React, { useMemo, useState } from "react";
import Avatar from "./Avatar.jsx";

export default function ForwardModal({ dialogs, onPick, onClose }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? dialogs.filter((d) => d.title.toLowerCase().includes(s)) : dialogs;
  }, [dialogs, q]);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <b>Transférer à…</b>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        <input className="search modal-search" placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        <div className="modal-list">
          {list.map((d) => (
            <button key={d.id} className="dialog" onClick={() => onPick(d)}>
              <Avatar entity={d.entity} title={d.title} size={40} />
              <span className="dialog-title">{d.title}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
