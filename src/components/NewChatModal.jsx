import React, { useEffect, useMemo, useState } from "react";
import { createChannel, createGroup, entityName, getContacts } from "../telegram.js";
import Avatar from "./Avatar.jsx";
import { humanError } from "../utils.js";

export default function NewChatModal({ kind, onClose, onCreated }) {
  const isGroup = kind === "group";
  const [title, setTitle] = useState("");
  const [about, setAbout] = useState("");
  const [contacts, setContacts] = useState([]);
  const [picked, setPicked] = useState([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isGroup) getContacts().then(setContacts).catch(() => {});
  }, [isGroup]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? contacts.filter((u) => entityName(u).toLowerCase().includes(s)) : contacts;
  }, [contacts, q]);

  const toggle = (u) =>
    setPicked((p) => (p.some((x) => String(x.id) === String(u.id)) ? p.filter((x) => String(x.id) !== String(u.id)) : [...p, u]));

  async function create() {
    setBusy(true);
    setError("");
    try {
      const id = isGroup ? await createGroup(title.trim(), picked) : await createChannel(title.trim(), about.trim());
      onCreated(id);
    } catch (e) {
      setError(humanError(e));
      setBusy(false);
    }
  }

  const ok = title.trim() && (!isGroup || picked.length > 0);

  return (
    <div className="overlay" onClick={busy ? undefined : onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <b>{isGroup ? "Nouveau groupe" : "Nouveau canal"}</b>
          <button className="icon-btn" onClick={onClose} disabled={busy} aria-label="Fermer">
            ✕
          </button>
        </div>

        <input
          className="search modal-search"
          placeholder={isGroup ? "Nom du groupe" : "Nom du canal"}
          value={title}
          maxLength={128}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus
        />

        {!isGroup && (
          <input
            className="search modal-search"
            placeholder="Description (facultatif)"
            value={about}
            maxLength={255}
            onChange={(e) => setAbout(e.target.value)}
          />
        )}

        {isGroup && (
          <>
            <div className="chips">
              {picked.map((u) => (
                <button key={String(u.id)} className="chip" onClick={() => toggle(u)}>
                  {entityName(u).split(" ")[0]} ✕
                </button>
              ))}
            </div>
            <input className="search modal-search" placeholder="Rechercher des contacts" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="modal-list">
              {list.map((u) => {
                const on = picked.some((x) => String(x.id) === String(u.id));
                return (
                  <button key={String(u.id)} className="dialog" onClick={() => toggle(u)}>
                    <Avatar entity={u} title={entityName(u)} size={38} />
                    <span className="dialog-title grow">{entityName(u)}</span>
                    <span className={`check ${on ? "on" : ""}`}>{on ? "✓" : ""}</span>
                  </button>
                );
              })}
              {!list.length && <p className="muted pad">Aucun contact.</p>}
            </div>
          </>
        )}

        {error && <p className="error pad">{error}</p>}
        <div className="modal-actions">
          <button className="primary" disabled={!ok || busy} onClick={create}>
            {busy ? "Création…" : "Créer"}
          </button>
        </div>
      </div>
    </div>
  );
}
