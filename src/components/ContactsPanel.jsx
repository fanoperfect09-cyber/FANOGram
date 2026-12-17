import React, { useEffect, useMemo, useState } from "react";
import { entityName, getContacts, searchPublic, statusText } from "../telegram.js";
import Avatar from "./Avatar.jsx";
import { Icon } from "./Icons.jsx";

// « Nouvelle discussion » : contacts + recherche mondiale par nom ou @pseudo
export default function ContactsPanel({ onBack, onOpen, onNew }) {
  const [contacts, setContacts] = useState(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState([]);

  useEffect(() => {
    const s = q.trim().replace(/^@/, "");
    if (s.length < 3) {
      setFound([]);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      searchPublic(s)
        .then((r) => alive && setFound(r))
        .catch(() => alive && setFound([]));
    }, 450);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);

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
        <b>Nouvelle discussion</b>
      </header>
      <div className="pad-x">
        <input className="search full" placeholder="Nom, numéro ou @pseudo" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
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
        {contacts && !list.length && !found.length && <p className="muted pad">Aucun contact trouvé.</p>}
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
        {found.length > 0 && <h3 className="sec">Résultats de la recherche</h3>}
        {found
          .filter((e) => !list.some((u) => String(u.id) === String(e.id) && e.className === "User"))
          .slice(0, 15)
          .map((e) => (
            <button key={`${e.className}${e.id}`} className="dialog" onClick={() => onOpen(e)}>
              <Avatar entity={e} title={entityName(e)} size={44} />
              <div className="dialog-body">
                <div className="dialog-title">{entityName(e)}</div>
                <div className="dialog-preview">{e.username ? `@${e.username}` : e.className === "User" ? "Utilisateur" : "Canal ou groupe"}</div>
              </div>
            </button>
          ))}
      </div>
    </div>
  );
}
