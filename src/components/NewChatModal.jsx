import React, { useEffect, useMemo, useState } from "react";
import Avatar from "./Avatar.jsx";
import { getContacts, searchPeople } from "../telegram.js";
import { humanError } from "../utils.js";

// Nouvelle discussion : mes contacts + recherche mondiale (nom ou @pseudo)
export default function NewChatModal({ onPick, onClose }) {
  const [contacts, setContacts] = useState(null);
  const [q, setQ] = useState("");
  const [global, setGlobal] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getContacts()
      .then(setContacts)
      .catch((e) => {
        setContacts([]);
        setError(humanError(e));
      });
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const s = q.trim();
    if (s.replace(/^@/, "").length < 3) {
      setGlobal([]);
      return;
    }
    let alive = true;
    setSearching(true);
    const t = setTimeout(() => {
      searchPeople(s)
        .then((r) => alive && setGlobal(r))
        .catch(() => alive && setGlobal([]))
        .finally(() => alive && setSearching(false));
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);

  const local = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^@/, "");
    if (!contacts) return [];
    if (!s) return contacts;
    return contacts.filter((c) => c.title.toLowerCase().includes(s) || (c.entity?.username || "").toLowerCase().includes(s));
  }, [contacts, q]);

  const others = global.filter((g) => !local.some((l) => l.id === g.id));

  const Row = ({ d }) => (
    <button type="button" className="person" onClick={() => onPick(d)}>
      <Avatar entity={d.entity} title={d.title} size={40} />
      <span className="person-body">
        <b>{d.title}</b>
        <small>
          {d.entity?.username ? `@${d.entity.username}` : d.isBroadcast ? "Canal" : d.isGroup ? "Groupe" : ""}
        </small>
      </span>
    </button>
  );

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal people-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <b>Nouvelle discussion</b>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        <input
          className="modal-search search"
          autoFocus
          placeholder="Rechercher un contact ou un @pseudo"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="modal-list">
          {error && <p className="muted pad small">{error}</p>}
          {contacts === null && <p className="muted pad">Chargement des contacts…</p>}
          {local.length > 0 && <div className="people-label">Contacts</div>}
          {local.map((d) => (
            <Row key={d.id} d={d} />
          ))}
          {contacts && !local.length && !q.trim() && <p className="muted pad">Aucun contact.</p>}
          {q.replace(/^@/, "").trim().length >= 3 && (
            <>
              <div className="people-label">Recherche mondiale</div>
              {searching && <p className="muted pad small">Recherche…</p>}
              {others.map((d) => (
                <Row key={d.id} d={d} />
              ))}
              {!searching && !others.length && <p className="muted pad small">Aucun autre résultat.</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
