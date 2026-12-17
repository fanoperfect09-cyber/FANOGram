import React, { useEffect, useMemo, useState } from "react";
import { Star } from "./Icons.jsx";
import {
  addMember,
  canManage,
  entityName,
  getContacts,
  getInviteLink,
  getMembers,
  removeMember,
  renameChat,
  setAdmin,
  statusText,
} from "../telegram.js";
import { humanError } from "../utils.js";
import Avatar from "./Avatar.jsx";

// Étape 7 : outils de groupe — membres, ajout/retrait, administrateurs, lien d'invitation, nom, quitter.
export default function GroupTools({ dialog, onOpenEntity, onLeave, onRenamed }) {
  const e = dialog.entity;
  const admin = canManage(e);
  const showMembers = dialog.isGroup || admin; // la liste des abonnés d'un canal n'est visible que par ses administrateurs
  const [members, setMembers] = useState(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [adding, setAdding] = useState(false);
  const [leaveAsk, setLeaveAsk] = useState(false);

  const load = () =>
    getMembers(e, 200)
      .then(setMembers)
      .catch(() => setMembers([]));

  useEffect(() => {
    if (showMembers) load();
  }, [dialog.id]);

  const note = (t) => {
    setMsg(t);
    setErr("");
    setTimeout(() => setMsg(""), 2500);
  };

  async function run(fn, okText) {
    setErr("");
    try {
      await fn();
      if (okText) note(okText);
    } catch (ex) {
      setErr(humanError(ex));
    }
  }

  async function copyLink() {
    await run(async () => {
      const link = await getInviteLink(e);
      if (!link) throw new Error("Impossible de créer le lien (droits insuffisants).");
      if (navigator.share && window.innerWidth <= 760) {
        try {
          await navigator.share({ title: dialog.title, url: link });
          return;
        } catch {}
      }
      await navigator.clipboard.writeText(link);
      note("Lien d'invitation copié");
    });
  }

  async function rename() {
    const name = window.prompt("Nouveau nom", dialog.title);
    if (!name || !name.trim() || name.trim() === dialog.title) return;
    await run(async () => {
      await renameChat(e, name.trim());
      onRenamed?.(name.trim());
    }, "Nom modifié");
  }

  async function remove(m) {
    if (!window.confirm(`Retirer ${entityName(m.user)} de « ${dialog.title} » ?`)) return;
    await run(async () => {
      await removeMember(e, m.user);
      await load();
    }, "Membre retiré");
  }

  async function toggleAdmin(m) {
    const make = m.role !== "admin";
    if (!window.confirm(make ? `Nommer ${entityName(m.user)} administrateur ?` : `Retirer les droits d'administrateur à ${entityName(m.user)} ?`)) return;
    await run(async () => {
      await setAdmin(e, m.user, make);
      await load();
    }, make ? "Administrateur nommé" : "Droits retirés");
  }

  return (
    <div className="group-tools">
      {msg && <div className="note bar">{msg}</div>}
      {err && <div className="error bar">{err}</div>}

      <button className="set-row" onClick={copyLink}>
        <span className="set-ico">🔗</span>
        <span className="grow">Lien d'invitation</span>
      </button>
      {(dialog.isGroup || admin) && (
        <button className="set-row" onClick={() => setAdding(true)}>
          <span className="set-ico">➕</span>
          <span className="grow">Ajouter des membres</span>
        </button>
      )}
      {admin && (
        <button className="set-row" onClick={rename}>
          <span className="set-ico">✏️</span>
          <span className="grow">Modifier le nom</span>
        </button>
      )}

      {showMembers && (
        <>
          <h3 className="sec">Membres{members ? ` (${members.length}${members.length >= 200 ? "+" : ""})` : ""}</h3>
          {members === null && <p className="muted pad small">Chargement…</p>}
          {members?.map((m) => (
            <div key={String(m.user.id)} className="member-row">
              <button className="member-main" onClick={() => !m.user.self && onOpenEntity?.(m.user)}>
                <Avatar entity={m.user} title={entityName(m.user)} size={38} />
                <span className="grow">
                  <b>{entityName(m.user)}</b>
                  {m.user.self && <span className="tag">vous</span>}
                  {m.role === "creator" && <span className="tag">créateur</span>}
                  {m.role === "admin" && <span className="tag">admin</span>}
                  <small className="muted block">{m.user.bot ? "bot" : statusText(m.user.status) || "vu il y a longtemps"}</small>
                </span>
              </button>
              {admin && !m.user.self && m.role !== "creator" && (
                <span className="member-actions">
                  {e.className === "Chat" || e.className === "Channel" ? (
                    <button className="link-btn" onClick={() => toggleAdmin(m)} title="Administrateur">
                      {m.role === "admin" ? <Star size={16} variant="gold" /> : "☆"}
                    </button>
                  ) : null}
                  <button className="link-btn danger" onClick={() => remove(m)} title="Retirer">
                    ✕
                  </button>
                </span>
              )}
            </div>
          ))}
        </>
      )}

      <button className="set-row danger" onClick={() => setLeaveAsk(true)}>
        <span className="set-ico">🚪</span>
        <span className="grow">{dialog.isBroadcast ? "Quitter le canal" : "Quitter le groupe"}</span>
      </button>

      {leaveAsk && (
        <div className="overlay" onClick={() => setLeaveAsk(false)}>
          <div className="modal pad" onClick={(ev) => ev.stopPropagation()}>
            <b>{dialog.isBroadcast ? "Quitter ce canal ?" : "Quitter ce groupe ?"}</b>
            <p className="muted">La discussion disparaîtra de votre liste.</p>
            <div className="sheet-actions">
              <button className="pv-btn ghost" onClick={() => setLeaveAsk(false)}>
                Annuler
              </button>
              <button
                className="pv-btn danger-fill"
                onClick={() => {
                  setLeaveAsk(false);
                  onLeave?.(false);
                }}
              >
                Quitter
              </button>
            </div>
          </div>
        </div>
      )}

      {adding && (
        <AddMembers
          dialog={dialog}
          existing={members || []}
          onClose={() => setAdding(false)}
          onAdd={async (user) => {
            await addMember(e, user);
            await load();
          }}
        />
      )}
    </div>
  );
}

function AddMembers({ dialog, existing, onClose, onAdd }) {
  const [contacts, setContacts] = useState(null);
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [done, setDone] = useState([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    getContacts()
      .then((l) => setContacts(l.sort((a, b) => entityName(a).localeCompare(entityName(b), "fr"))))
      .catch(() => setContacts([]));
  }, []);

  const inside = useMemo(() => new Set(existing.map((m) => String(m.user.id))), [existing]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (contacts || []).filter((u) => !inside.has(String(u.id)) && (!s || entityName(u).toLowerCase().includes(s)));
  }, [contacts, q, inside]);

  async function add(u) {
    setBusyId(String(u.id));
    setErr("");
    try {
      await onAdd(u);
      setDone((d) => [...d, String(u.id)]);
    } catch (ex) {
      setErr(humanError(ex));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(ev) => ev.stopPropagation()}>
        <div className="modal-head">
          <b>Ajouter à « {dialog.title} »</b>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        <input className="search modal-search" placeholder="Rechercher un contact" value={q} onChange={(ev) => setQ(ev.target.value)} />
        {err && <p className="error pad">{err}</p>}
        <div className="modal-list">
          {contacts === null && <p className="muted pad">Chargement…</p>}
          {contacts && !list.length && <p className="muted pad">Aucun contact à ajouter.</p>}
          {list.map((u) => {
            const added = done.includes(String(u.id));
            return (
              <button key={String(u.id)} className="dialog" disabled={added || busyId === String(u.id)} onClick={() => add(u)}>
                <Avatar entity={u} title={entityName(u)} size={38} />
                <span className="dialog-title grow">{entityName(u)}</span>
                <span className={`check ${added ? "on" : ""}`}>{added ? "✓" : busyId === String(u.id) ? "…" : "＋"}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
