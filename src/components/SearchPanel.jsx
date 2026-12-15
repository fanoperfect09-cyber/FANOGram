import React, { useEffect, useState } from "react";
import { searchMessages } from "../telegram.js";
import { formatTime } from "../utils.js";

export default function SearchPanel({ dialog, onClose, onPick, initialQuery = "" }) {
  const [q, setQ] = useState(initialQuery);
  const [res, setRes] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) {
      setRes([]);
      return;
    }
    let alive = true;
    setLoading(true);
    const t = setTimeout(() => {
      searchMessages(dialog.entity, { query: s, limit: 40 })
        .then((r) => alive && setRes(r))
        .catch(() => {})
        .finally(() => alive && setLoading(false));
    }, 350);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, dialog.id]);

  return (
    <aside className="panel">
      <header className="panel-head">
        <button className="icon-btn" onClick={onClose} aria-label="Fermer">
          ✕
        </button>
        <input className="search" autoFocus placeholder="Rechercher dans la discussion" value={q} onChange={(e) => setQ(e.target.value)} />
      </header>
      <div className="panel-body">
        {loading && <p className="muted pad">Recherche…</p>}
        {!loading && q.trim().length >= 2 && !res.length && <p className="muted pad">Aucun résultat.</p>}
        {res.map((m) => (
          <button key={m.id} className="result" onClick={() => onPick(m.id)}>
            <div className="row">
              <b>{m.out ? "Moi" : m.sender?.firstName || m.sender?.title || dialog.title}</b>
              <span className="dialog-time">{formatTime(m.date)}</span>
            </div>
            <div className="dialog-preview">{m.message}</div>
          </button>
        ))}
      </div>
    </aside>
  );
}
