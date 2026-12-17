import React, { useEffect, useRef, useState } from "react";
import {
  clearAvatarCache,
  entityName,
  getProfileInfo,
  updateProfile,
  updateUsername,
  uploadProfilePhoto,
} from "../telegram.js";
import Avatar from "./Avatar.jsx";
import { Icon, Star } from "./Icons.jsx";
import { humanError } from "../utils.js";

export default function ProfileTab({ me, onUpdated, onOpenSaved, onOpenNews, onSettings, onPremium }) {
  const [info, setInfo] = useState(null);
  const [edit, setEdit] = useState(false);
  const [ver, setVer] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ firstName: "", lastName: "", about: "", username: "" });
  const fileRef = useRef(null);

  useEffect(() => {
    if (me) getProfileInfo(me).then(setInfo);
  }, [me?.id?.toString(), ver]);

  if (!me) return <p className="muted pad">Chargement…</p>;

  function startEdit() {
    setForm({
      firstName: me.firstName || "",
      lastName: me.lastName || "",
      about: info?.about || "",
      username: me.username || "",
    });
    setError("");
    setEdit(true);
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      await updateProfile({ firstName: form.firstName.trim(), lastName: form.lastName.trim(), about: form.about.trim() });
      const u = form.username.trim().replace(/^@/, "");
      if (u !== (me.username || "")) await updateUsername(u);
      await onUpdated();
      setVer((v) => v + 1);
      setEdit(false);
    } catch (e) {
      const m = e?.errorMessage || "";
      if (m.includes("USERNAME_NOT_MODIFIED") || m.includes("PROFILE_NOT_MODIFIED")) {
        setEdit(false);
      } else setError(humanError(e));
    } finally {
      setBusy(false);
    }
  }

  async function onPhoto(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true);
    setError("");
    try {
      await uploadProfilePhoto(f);
      clearAvatarCache(me);
      await onUpdated();
      setVer((v) => v + 1);
    } catch (err) {
      setError(humanError(err));
    } finally {
      setBusy(false);
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (edit)
    return (
      <div className="subpage">
        <header className="sub-head">
          <button className="icon-btn" onClick={() => setEdit(false)} aria-label="Retour">
            <Icon name="back" size={22} />
          </button>
          <b>Modifier le profil</b>
        </header>
        <div className="tab-scroll pad form">
          <label>Prénom</label>
          <input value={form.firstName} onChange={set("firstName")} maxLength={64} />
          <label>Nom (facultatif)</label>
          <input value={form.lastName} onChange={set("lastName")} maxLength={64} />
          <label>Bio</label>
          <input value={form.about} onChange={set("about")} maxLength={70} placeholder="Quelques mots sur vous" />
          <small className="muted">{form.about.length}/70</small>
          <label>Pseudo</label>
          <input value={form.username} onChange={set("username")} placeholder="votre_pseudo" autoCapitalize="none" />
          <small className="muted">5 à 32 caractères : lettres, chiffres et _. Les autres pourront vous trouver avec @pseudo.</small>
          {error && <p className="error">{error}</p>}
          <button className="primary" onClick={save} disabled={busy || !form.firstName.trim()}>
            {busy ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </div>
    );

  return (
    <div className="tab-scroll">
      <div className="profile-hero">
        <div className="hero-avatar">
          <Avatar key={ver} entity={me} title={entityName(me)} size={104} />
          <button className="cam" onClick={() => fileRef.current?.click()} disabled={busy} aria-label="Changer la photo">
            <Icon name="camera" size={18} />
          </button>
          <input type="file" accept="image/*" hidden ref={fileRef} onChange={onPhoto} />
        </div>
        <h2>{entityName(me)}</h2>
        <div className="muted">{me.username ? `@${me.username}` : "Aucun pseudo"}</div>
        {error && <p className="error">{error}</p>}
        <button className="primary slim" onClick={startEdit}>
          Modifier le profil
        </button>
      </div>

      <dl className="profile-info padx">
        <dt>Téléphone</dt>
        <dd>{me.phone ? `+${me.phone}` : "—"}</dd>
        <dt>Bio</dt>
        <dd>{info?.about || "—"}</dd>
        <dt>Pseudo</dt>
        <dd>{me.username ? `@${me.username}` : "—"}</dd>
      </dl>

      <button className="set-row" onClick={onPremium}>
        <span className="set-ico"><Star size={22} /></span>
        <span className="grow">FANOGram Premium</span>
        <Icon name="chevron" size={18} />
      </button>
      <button className="set-row" onClick={onOpenSaved}>
        <span className="set-ico">🔖</span>
        <span className="grow">Messages enregistrés</span>
        <Icon name="chevron" size={18} />
      </button>
      <button className="set-row" onClick={onOpenNews}>
        <span className="set-ico">⭕</span>
        <span className="grow">Mes statuts</span>
        <Icon name="chevron" size={18} />
      </button>
      <button className="set-row" onClick={onSettings}>
        <span className="set-ico">⚙️</span>
        <span className="grow">Paramètres</span>
        <Icon name="chevron" size={18} />
      </button>
    </div>
  );
}
