import React, { useEffect, useState } from "react";
import { endSession, entityName, getSessions } from "../telegram.js";
import Avatar from "./Avatar.jsx";
import { Icon } from "./Icons.jsx";
import { formatTime, humanError } from "../utils.js";

const THEMES = [
  { k: "auto", label: "Auto" },
  { k: "light", label: "Clair" },
  { k: "dark", label: "Sombre" },
];
const SIZES = [
  { k: "small", label: "Petit" },
  { k: "normal", label: "Normal" },
  { k: "large", label: "Grand" },
];

function Row({ icon, label, hint, onClick, danger }) {
  return (
    <button className={`set-row ${danger ? "danger" : ""}`} onClick={onClick}>
      <span className="set-ico">{icon}</span>
      <span className="grow">{label}</span>
      {hint && <small className="muted">{hint}</small>}
      {!danger && <Icon name="chevron" size={18} />}
    </button>
  );
}

function SubPage({ title, onBack, children }) {
  return (
    <div className="subpage">
      <header className="sub-head">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" size={22} />
        </button>
        <b>{title}</b>
      </header>
      <div className="tab-scroll pad">{children}</div>
    </div>
  );
}

function Devices({ onBack }) {
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");

  const load = () => getSessions().then(setList).catch((e) => setErr(humanError(e)));
  useEffect(() => {
    load();
  }, []);

  async function end(s) {
    if (!window.confirm(`Déconnecter « ${s.device || s.app} » ?`)) return;
    try {
      await endSession(s.hash);
      load();
    } catch (e) {
      setErr(humanError(e));
    }
  }

  return (
    <SubPage title="Appareils connectés" onBack={onBack}>
      {err && <p className="error">{err}</p>}
      {list === null && !err && <p className="muted">Chargement…</p>}
      {list?.map((s, i) => (
        <div key={i} className="device">
          <div className="grow">
            <b>{s.device || "Appareil"}</b> {s.current && <span className="tag">cet appareil</span>}
            <div className="muted small">
              {s.app} · {s.platform} · {s.country}
            </div>
            <div className="muted small">Actif : {formatTime(s.date)}</div>
          </div>
          {!s.current && (
            <button className="link-btn danger" onClick={() => end(s)}>
              Terminer
            </button>
          )}
        </div>
      ))}
      <p className="muted small">Si vous ne reconnaissez pas un appareil, terminez sa session.</p>
    </SubPage>
  );
}

function Notifications({ onBack }) {
  const supported = "Notification" in window;
  const [perm, setPerm] = useState(supported ? Notification.permission : "unsupported");
  return (
    <SubPage title="Notifications" onBack={onBack}>
      {!supported && <p className="muted">Votre navigateur ne gère pas les notifications.</p>}
      {supported && (
        <>
          <p>
            Notifications de messages :{" "}
            <b>{perm === "granted" ? "activées" : perm === "denied" ? "bloquées" : "désactivées"}</b>
          </p>
          {perm === "default" && (
            <button className="primary" onClick={() => Notification.requestPermission().then(setPerm)}>
              Activer les notifications
            </button>
          )}
          {perm === "denied" && (
            <p className="muted small">
              Elles sont bloquées dans votre navigateur. Autorisez-les dans les réglages du site (icône de cadenas).
            </p>
          )}
          <p className="muted small">
            Les notifications arrivent quand FANOGram est ouvert en arrière-plan. Pour les recevoir application fermée, il faudra l'application mobile.
          </p>
        </>
      )}
    </SubPage>
  );
}

function Appearance({ theme, onTheme, fontSize, onFontSize, onBack }) {
  return (
    <SubPage title="Apparence" onBack={onBack}>
      <div className="menu-label no-pad">Thème</div>
      <div className="seg flat">
        {THEMES.map((t) => (
          <button key={t.k} className={theme === t.k ? "on" : ""} onClick={() => onTheme(t.k)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="menu-label no-pad">Taille du texte</div>
      <div className="seg flat">
        {SIZES.map((t) => (
          <button key={t.k} className={fontSize === t.k ? "on" : ""} onClick={() => onFontSize(t.k)}>
            {t.label}
          </button>
        ))}
      </div>
    </SubPage>
  );
}

export default function SettingsTab({ me, theme, onTheme, fontSize, onFontSize, onProfile, onLogout, onInvite }) {
  const [page, setPage] = useState(null);

  if (page === "devices") return <Devices onBack={() => setPage(null)} />;
  if (page === "notifs") return <Notifications onBack={() => setPage(null)} />;
  if (page === "look")
    return <Appearance theme={theme} onTheme={onTheme} fontSize={fontSize} onFontSize={onFontSize} onBack={() => setPage(null)} />;
  if (page === "about")
    return (
      <SubPage title="À propos" onBack={() => setPage(null)}>
        <div className="about">
          <img src="/icon.svg" alt="" className="logo" />
          <h2>FANOGram</h2>
          <p className="muted">Version 6 · messagerie connectée au réseau Telegram</p>
          <p className="muted small">
            FANOGram est un client indépendant qui utilise l'API officielle de Telegram. Vos messages restent ceux de votre compte Telegram.
          </p>
        </div>
      </SubPage>
    );

  return (
    <div className="tab-scroll">
      {me && (
        <button className="me-card" onClick={onProfile}>
          <Avatar entity={me} title={entityName(me)} size={56} />
          <div className="grow">
            <b>{entityName(me)}</b>
            <div className="muted small">{me.phone ? `+${me.phone}` : ""}</div>
          </div>
          <Icon name="chevron" size={18} />
        </button>
      )}
      <Row icon="👤" label="Mon compte" onClick={onProfile} />
      <Row icon="🔔" label="Notifications" onClick={() => setPage("notifs")} />
      <Row icon="🎨" label="Apparence" hint={THEMES.find((t) => t.k === theme)?.label} onClick={() => setPage("look")} />
      <Row icon="💻" label="Appareils connectés" onClick={() => setPage("devices")} />
      <Row icon="🔗" label="Inviter des amis" onClick={onInvite} />
      <Row icon="ℹ️" label="À propos de FANOGram" onClick={() => setPage("about")} />
      <Row icon="⏻" label="Se déconnecter" danger onClick={onLogout} />
    </div>
  );
}
