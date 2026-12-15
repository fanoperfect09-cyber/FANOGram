import React, { useEffect, useMemo, useState } from "react";
import { entityName, getContacts, statusText } from "../telegram.js";
import Avatar from "./Avatar.jsx";
import { Icon } from "./Icons.jsx";

export default function ContactsPanel({ onBack, onOpen, onNew }) {
  const [contacts, setContacts] = useState(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    getContacts()
      .then((l) => setContacts(l.sort((a, b) => entityName(a).localeCompare(entityName(b), "fr"))))
      .catch(() => setContacts([]));
  }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!contacts) return [];
    return s ? contacts.filter((u) => entityName(u).toLowerCase().includes(s) || (u.username || "").includes(s)) : contacts;
  }, [contacts, q]);

  return (
    <div className="subpage">
      <header className="sub-head">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" size={22} />
        </button>
        <b>Contacts</b>
      </header>
      <div className="pad-x">
        <input className="search full" placeholder="Rechercher un contact" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="tab-scroll">
        {!q && (
          <>
            <button className="dialog" onClick={() => onNew("group")}>
              <span className="action-ico">👥</span>
              <span className="dialog-title">Nouveau groupe</span>
            </button>
            <button className="dialog" onClick={() => onNew("channel")}>
              <span className="action-ico">📢</span>
              <span className="dialog-title">Nouveau canal</span>
            </button>
          </>
        )}
        {contacts === null && <p className="muted pad">Chargement des contacts…</p>}
        {contacts && !list.length && <p className="muted pad">Aucun contact trouvé.</p>}
        {list.map((u) => (
          <button key={String(u.id)} className="dialog" onClick={() => onOpen(u)}>
            <Avatar entity={u} title={entityName(u)} size={44} />
            <div className="dialog-body">
              <div className="dialog-title">{entityName(u)}</div>
              <div className={`dialog-preview ${u.status?.className === "UserStatusOnline" ? "typing" : ""}`}>
                {u.bot ? "bot" : statusText(u.status) || "vu il y a longtemps"}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
