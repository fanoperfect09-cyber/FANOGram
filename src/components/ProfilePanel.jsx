import React, { useEffect, useState } from "react";
import { getProfileInfo, loadThumb, searchMessages, statusText, downloadFile, getGroupMembers, getContacts, addGroupMembers, removeGroupMember, setGroupAdmin, getGroupInviteLink, entityName } from "../telegram.js";
import { humanError } from "../utils.js";
import Avatar from "./Avatar.jsx";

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

export default function ProfilePanel({ dialog, onClose, onOpenImage }) {
  const e = dialog.entity;
  const [info, setInfo] = useState(null);
  const [tab, setTab] = useState("photos");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [members, setMembers] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [selected, setSelected] = useState([]);
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberError, setMemberError] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const isGroup = dialog.isGroup;
  const canInvite = !!(e.creator || e.adminRights?.inviteUsers);
  const canRemove = !!(e.creator || e.adminRights?.banUsers);
  const canPromote = !!(e.creator || e.adminRights?.addAdmins);

  useEffect(() => {
    getProfileInfo(e).then(setInfo);
    if (isGroup) {
      getGroupMembers(e).then(setMembers).catch((err) => setMemberError(humanError(err)));
      getContacts().then(setContacts).catch(() => {});
    }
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

  async function refreshMembers() {
    const list = await getGroupMembers(e);
    setMembers(list);
    setInfo((old) => ({ ...(old || {}), members: list.length }));
  }
  async function manage(fn) {
    setMemberBusy(true); setMemberError("");
    try { await fn(); await refreshMembers(); }
    catch (err) { setMemberError(humanError(err)); }
    finally { setMemberBusy(false); }
  }
  const toggleContact = (u) => setSelected((old) => old.some((x) => String(x.id) === String(u.id)) ? old.filter((x) => String(x.id) !== String(u.id)) : [...old, u]);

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

        <div className="tabs">
          {TABS.map((t) => (
            <button key={t.k} className={tab === t.k ? "on" : ""} onClick={() => setTab(t.k)}>{t.label}</button>
          ))}
          {isGroup && <button className={tab === "members" ? "on" : ""} onClick={() => setTab("members")}>Membres</button>}
        </div>

        {tab === "members" && isGroup ? (
          <div className="group-management">
            <div className="row-between"><b>{members.length} membres</b><button className="small-btn" disabled={memberBusy} onClick={() => manage(refreshMembers)}>Actualiser</button></div>
            {canInvite && <>
              <button className="primary wide" disabled={memberBusy || !selected.length} onClick={() => manage(async () => { await addGroupMembers(e, selected); setSelected([]); })}>Ajouter {selected.length ? `(${selected.length})` : "des membres"}</button>
              <div className="muted small pad">Sélectionnez des contacts à ajouter</div>
              <div className="member-contact-list">
                {contacts.filter((u) => !members.some((m) => m.id === String(u.id))).map((u) => {
                  const active = selected.some((x) => String(x.id) === String(u.id));
                  return <button key={String(u.id)} className={`member-contact ${active ? "selected" : ""}`} onClick={() => toggleContact(u)}><span>{entityName(u)}</span><span>{active ? "✓" : "+"}</span></button>;
                })}
              </div>
              <button className="secondary wide" disabled={memberBusy} onClick={() => manage(async () => { const link = await getGroupInviteLink(e); setInviteLink(link); await navigator.clipboard?.writeText(link); })}>Créer / copier le lien d'invitation</button>
              {inviteLink && <p className="small break-word">{inviteLink}</p>}
            </>}
            {members.map((m) => <div className="member-row" key={m.id}><Avatar entity={m.user} title={m.name} size={36}/><div className="member-name"><b>{m.name}</b><span className="muted small">{m.role}</span></div>{!m.canManage && <div className="member-actions">{canPromote && <button className="small-btn" disabled={memberBusy} onClick={() => manage(() => setGroupAdmin(e, m.user, m.role !== "Administrateur"))}>{m.role === "Administrateur" ? "Rétrograder" : "Admin"}</button>}{canRemove && <button className="small-btn danger" disabled={memberBusy} onClick={() => window.confirm(`Retirer ${m.name} du groupe ?`) && manage(() => removeGroupMember(e, m.user))}>Retirer</button>}</div>}</div>)}
            {memberError && <p className="error pad">{memberError}</p>}
            {!members.length && <p className="muted pad">Aucun membre affiché ou accès refusé par Telegram.</p>}
          </div>
        ) : <>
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
            return url ? <a key={m.id} className="file wide" href={url} target="_blank" rel="noreferrer noopener"><span>🔗</span><span className="clip">{url}</span></a> : null;
          })}
        </>}
      </div>
    </aside>
  );
}
