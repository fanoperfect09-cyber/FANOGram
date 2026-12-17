import React, { useEffect, useState } from "react";
import {
  currentSessionString,
  endOtherSessions,
  endSession,
  entityName,
  getSessionTtl,
  getSessions,
  setSessionTtl,
} from "../telegram.js";
import {
  changePin,
  cryptoOk,
  disablePin,
  enablePin,
  getAutoLock,
  isPinEnabled,
  setAutoLock,
  validPin,
} from "../security.js";
import { ACCENTS, setPref, usePrefs } from "../prefs.js";
import { switchLang } from "../i18n.js";
import { notifyPermission, notifyRequest, notifyShow, notifySupported, setKeepAlive, openAndroidSettings } from "../notify.js";
import { isNative } from "../pwa.js";
import { usePremium } from "../premium.js";
import { idbClear } from "../idb.js";
import Avatar from "./Avatar.jsx";
import { Icon, Star } from "./Icons.jsx";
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
  { k: "xlarge", label: "Très grand" },
];
const LOCKS = [
  { m: 1, label: "1 minute" },
  { m: 5, label: "5 minutes" },
  { m: 60, label: "1 heure" },
  { m: 0, label: "Jamais (au redémarrage seulement)" },
];
const TTLS = [
  { d: 30, label: "1 mois" },
  { d: 90, label: "3 mois" },
  { d: 180, label: "6 mois" },
  { d: 365, label: "1 an" },
];
const LANGS = [
  { k: "fr", label: "Français", ready: true },
  { k: "en", label: "English", ready: true },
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

function Toggle({ label, hint, checked, onChange }) {
  return (
    <label className="toggle-row">
      <span className="grow">
        {label}
        {hint && <small className="muted block">{hint}</small>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

// ---------------- Appareils connectés ----------------
function Devices({ onBack }) {
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");
  const [ttl, setTtl] = useState(null);

  const load = () => getSessions().then(setList).catch((e) => setErr(humanError(e)));
  useEffect(() => {
    load();
    getSessionTtl().then(setTtl).catch(() => {});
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

  async function endAll() {
    if (!window.confirm("Déconnecter tous les autres appareils ?")) return;
    try {
      await endOtherSessions();
      load();
    } catch (e) {
      setErr(humanError(e));
    }
  }

  async function changeTtl(days) {
    try {
      await setSessionTtl(days);
      setTtl(days);
    } catch (e) {
      setErr(humanError(e));
    }
  }

  const others = (list || []).filter((s) => !s.current).length;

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
      {others > 0 && (
        <button className="primary slim danger-fill" onClick={endAll}>
          Terminer toutes les autres sessions
        </button>
      )}
      <p className="muted small">Si vous ne reconnaissez pas un appareil, terminez sa session.</p>

      {ttl !== null && (
        <>
          <div className="menu-label no-pad">Fermer automatiquement les sessions inutilisées depuis</div>
          <div className="seg flat wrap">
            {TTLS.map((t) => (
              <button key={t.d} className={ttl === t.d ? "on" : ""} onClick={() => changeTtl(t.d)}>
                {t.label}
              </button>
            ))}
          </div>
        </>
      )}
    </SubPage>
  );
}

// ---------------- Confidentialité et sécurité (code PIN, verrouillage) ----------------
function Security({ onBack, onLock, onOpenDevices }) {
  const [enabled, setEnabled] = useState(isPinEnabled());
  const [mode, setMode] = useState(null); // null | "set" | "change" | "off"
  const [oldPin, setOldPin] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(getAutoLock());

  function reset() {
    setMode(null);
    setOldPin("");
    setPin("");
    setPin2("");
    setErr("");
  }

  async function submit(e) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      if (mode === "off") {
        await disablePin(oldPin);
        setEnabled(false);
      } else {
        if (!validPin(pin)) throw new Error("Le code PIN doit contenir de 4 à 8 chiffres.");
        if (pin !== pin2) throw new Error("Les deux codes ne sont pas identiques.");
        if (mode === "set") {
          await enablePin(pin, currentSessionString());
          setEnabled(true);
        } else {
          await changePin(oldPin, pin);
        }
      }
      reset();
    } catch (ex) {
      setErr(ex.message || humanError(ex));
    } finally {
      setBusy(false);
    }
  }

  const digits = (setter) => (e) => setter(e.target.value.replace(/\D/g, "").slice(0, 8));

  if (mode)
    return (
      <SubPage
        title={mode === "set" ? "Activer le code PIN" : mode === "change" ? "Changer le code PIN" : "Désactiver le code PIN"}
        onBack={reset}
      >
        <form className="form" onSubmit={submit}>
          {(mode === "change" || mode === "off") && (
            <>
              <label>Code PIN actuel</label>
              <input type="password" inputMode="numeric" value={oldPin} onChange={digits(setOldPin)} autoFocus />
            </>
          )}
          {mode !== "off" && (
            <>
              <label>{mode === "change" ? "Nouveau code PIN (4 à 8 chiffres)" : "Code PIN (4 à 8 chiffres)"}</label>
              <input type="password" inputMode="numeric" value={pin} onChange={digits(setPin)} autoFocus={mode === "set"} />
              <label>Répétez le code PIN</label>
              <input type="password" inputMode="numeric" value={pin2} onChange={digits(setPin2)} />
            </>
          )}
          {err && <p className="error">{err}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Un instant…" : "Valider"}
          </button>
        </form>
      </SubPage>
    );

  return (
    <SubPage title="Confidentialité et sécurité" onBack={onBack}>
      <div className="menu-label no-pad">Code PIN</div>
      <p className="muted small">
        Avec un code PIN, la session Telegram enregistrée sur cet appareil est <b>chiffrée</b> : sans le code, personne ne peut
        ouvrir votre compte depuis FANOGram, même en ayant accès à votre téléphone ou ordinateur.
      </p>
      {!cryptoOk && <p className="error">Le chiffrement n'est pas disponible ici (il faut ouvrir FANOGram en HTTPS).</p>}
      {!enabled && (
        <button className="primary" disabled={!cryptoOk} onClick={() => setMode("set")}>
          Activer le code PIN
        </button>
      )}
      {enabled && (
        <>
          <Row icon="🔒" label="Verrouiller maintenant" onClick={onLock} />
          <Row icon="🔑" label="Changer le code PIN" onClick={() => setMode("change")} />
          <Row icon="🚫" label="Désactiver le code PIN" onClick={() => setMode("off")} />
          <div className="menu-label no-pad">Verrouillage automatique après</div>
          <div className="seg flat wrap">
            {LOCKS.map((l) => (
              <button
                key={l.m}
                className={auto === l.m ? "on" : ""}
                onClick={() => {
                  setAutoLock(l.m);
                  setAuto(l.m);
                }}
              >
                {l.label}
              </button>
            ))}
          </div>
          <p className="muted small">Si vous oubliez le code, il faudra vous reconnecter avec votre numéro de téléphone.</p>
        </>
      )}
      <div className="menu-label no-pad">Sessions</div>
      <Row icon="💻" label="Appareils connectés" onClick={onOpenDevices} />
    </SubPage>
  );
}

// ---------------- Notifications ----------------
function Notifications({ onBack }) {
  const prefs = usePrefs();
  const supported = notifySupported();
  const [perm, setPerm] = useState("default");
  useEffect(() => {
    notifyPermission().then(setPerm);
  }, []);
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
            <button className="primary" onClick={() => notifyRequest().then(setPerm)}>
              Activer les notifications
            </button>
          )}
          {perm === "denied" && (
            <p className="muted small">
              {isNative() ? "Elles sont bloquées. Autorisez-les dans les réglages Android de l'application." : "Elles sont bloquées dans votre navigateur. Autorisez-les dans les réglages du site (icône de cadenas)."}
            </p>
          )}
          <div className="menu-label no-pad">Me prévenir pour</div>
          <Toggle label="Messages privés" checked={prefs.notifPrivate} onChange={(v) => setPref("notifPrivate", v)} />
          <Toggle label="Groupes" checked={prefs.notifGroups} onChange={(v) => setPref("notifGroups", v)} />
          <Toggle label="Canaux" checked={prefs.notifChannels} onChange={(v) => setPref("notifChannels", v)} />
          <div className="menu-label no-pad">Options</div>
          <Toggle
            label="Afficher le texte du message"
            hint="Sinon seul « Nouveau message » apparaît"
            checked={prefs.notifPreview}
            onChange={(v) => setPref("notifPreview", v)}
          />
          <Toggle label="Son" checked={prefs.notifSound} onChange={(v) => setPref("notifSound", v)} />
          {isNative() && (
            <>
              <div className="menu-label no-pad">Application Android</div>
              <button className="set-row" onClick={() => openAndroidSettings("battery")}>
                <span className="grow">Autoriser FANOGram en arrière-plan (batterie)</span>
              </button>
              <button className="set-row" onClick={() => openAndroidSettings("fullscreen")}>
                <span className="grow">Autoriser les appels plein écran</span>
              </button>
              <button
                className="set-row"
                onClick={async () => {
                  const { getCallLog } = await import("../calls.js");
                  try {
                    await navigator.clipboard.writeText(getCallLog() || "(journal vide)");
                    alert("Journal des appels copié. Collez-le dans un message pour l'envoyer.");
                  } catch {
                    alert(getCallLog() || "(journal vide)");
                  }
                }}
              >
                <span className="grow">Copier le journal des appels</span>
              </button>
              <Toggle
                label="Rester connecté en arrière-plan"
                hint="Android affiche alors une notification permanente. Vous recevez les messages application réduite ; la batterie est un peu plus sollicitée."
                checked={prefs.keepAlive}
                onChange={(v) => {
                  setPref("keepAlive", v);
                  setKeepAlive(v);
                }}
              />
            </>
          )}
          <p className="muted small">
            Les discussions en sourdine ne notifient jamais. Les notifications arrivent quand FANOGram est ouvert ou réduit.
            Application totalement fermée, rien n'arrive : activez « Rester connecté en arrière-plan » (Android) pour l'éviter.
          </p>
        </>
      )}
    </SubPage>
  );
}

// ---------------- Apparence ----------------
function Appearance({ theme, onTheme, fontSize, onFontSize, onBack, onPremium }) {
  const prefs = usePrefs();
  const premium = usePremium();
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
      <div className="seg flat wrap">
        {SIZES.map((t) => (
          <button key={t.k} className={fontSize === t.k ? "on" : ""} onClick={() => onFontSize(t.k)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="menu-label no-pad">Couleur d'accentuation {!premium.active && <span className="tag"><Star size={13} /> Premium</span>}</div>
      <div className="accent-row">
        {ACCENTS.map((a) => {
          const locked = a.premium && !premium.active;
          return (
            <button
              key={a.k}
              className={`accent ${prefs.accent === a.k && !locked ? "on" : ""}`}
              style={{ background: a.color }}
              title={a.label}
              aria-label={a.label}
              onClick={() => (locked ? onPremium() : setPref("accent", a.k))}
            >
              {locked ? "🔒" : prefs.accent === a.k ? "✓" : ""}
            </button>
          );
        })}
      </div>
    </SubPage>
  );
}

// ---------------- Langue ----------------
function Language({ onBack }) {
  const prefs = usePrefs();
  return (
    <SubPage title="Langue" onBack={onBack}>
      {LANGS.map((l) => (
        <button
          key={l.k}
          className="set-row"
          disabled={!l.ready}
          onClick={() => l.ready && prefs.lang !== l.k && switchLang(l.k, setPref)}
          style={!l.ready ? { opacity: 0.55 } : undefined}
        >
          <span className="grow">{l.label}</span>
          {!l.ready && <small className="soon">bientôt</small>}
          {l.ready && prefs.lang === l.k && <span>✓</span>}
        </button>
      ))}
      <p className="muted small">Choisissez la langue de l'application. Le changement s'applique tout de suite.</p>
      <div className="menu-label no-pad">Devise des prix</div>
      <div className="seg flat wrap">
        {[
          { k: "auto", label: "Automatique" },
          { k: "EUR", label: "Euro (€)" },
          { k: "XOF", label: "Franc CFA (FCFA)" },
        ].map((c) => (
          <button key={c.k} className={prefs.currency === c.k ? "on" : ""} onClick={() => setPref("currency", c.k)}>
            {c.label}
          </button>
        ))}
      </div>
    </SubPage>
  );
}

// ---------------- Données et stockage ----------------
function Storage({ onBack }) {
  const [msg, setMsg] = useState("");
  const [usage, setUsage] = useState("");
  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => {
      if (e?.usage) setUsage(`${(e.usage / 1048576).toFixed(1)} Mo utilisés sur cet appareil`);
    });
  }, [msg]);

  async function clear() {
    await idbClear();
    try {
      for (const k of await caches.keys()) if (k.endsWith("-assets")) await caches.delete(k);
    } catch {}
    setMsg("Cache vidé. Les photos de profil seront retéléchargées au besoin.");
  }

  return (
    <SubPage title="Données et stockage" onBack={onBack}>
      <p className="muted">{usage || "Calcul de l'espace utilisé…"}</p>
      <p className="muted small">
        FANOGram garde sur votre appareil la dernière liste de discussions et les photos de profil pour s'ouvrir plus vite et
        économiser vos données mobiles. Les messages, eux, restent sur Telegram.
      </p>
      <button className="primary" onClick={clear}>
        Vider le cache
      </button>
      {msg && <p className="note bar">{msg}</p>}
    </SubPage>
  );
}

export default function SettingsTab({
  me,
  theme,
  onTheme,
  fontSize,
  onFontSize,
  onProfile,
  onLogout,
  onAccounts,
  onInvite,
  onLock,
  onPremium,
}) {
  const [page, setPage] = useState(null);
  const prefs = usePrefs();
  const premium = usePremium();

  if (page === "devices") return <Devices onBack={() => setPage(null)} />;
  if (page === "security")
    return <Security onBack={() => setPage(null)} onLock={onLock} onOpenDevices={() => setPage("devices")} />;
  if (page === "notifs") return <Notifications onBack={() => setPage(null)} />;
  if (page === "lang") return <Language onBack={() => setPage(null)} />;
  if (page === "data") return <Storage onBack={() => setPage(null)} />;
  if (page === "look")
    return (
      <Appearance
        theme={theme}
        onTheme={onTheme}
        fontSize={fontSize}
        onFontSize={onFontSize}
        onBack={() => setPage(null)}
        onPremium={onPremium}
      />
    );
  if (page === "about")
    return (
      <SubPage title="À propos" onBack={() => setPage(null)}>
        <div className="about">
          <img src="/icon.svg" alt="" className="logo" />
          <h2>FANOGram</h2>
          <p className="muted">Version 1.4 · application non officielle</p>
          <p className="muted small">
            FANOGram utilise l'API de Telegram et fait partie de l'écosystème Telegram. C'est un client indépendant : vos
            messages restent ceux de votre compte Telegram. FANOGram n'est ni créé ni approuvé par Telegram.
          </p>
          <p className="muted small">
            <b>Comment FANOGram est financé :</b> abonnement Premium FANOGram, promotion de canaux (publicité sur FANOGram) et
            messages sponsorisés officiels de Telegram affichés dans les canaux.
          </p>
          <p className="muted small">
            <a href="/privacy.html" target="_blank" rel="noreferrer noopener">Confidentialité</a>
            {" · "}
            <a href="/terms.html" target="_blank" rel="noreferrer noopener">Conditions de FANOGram</a>
            {" · "}
            <a href="/about.html" target="_blank" rel="noreferrer noopener">À propos et licences</a>
            {" · "}
            <a href="https://telegram.org/tos" target="_blank" rel="noreferrer noopener">Conditions de Telegram</a>
            {" · "}
            <a href="https://core.telegram.org/api/terms" target="_blank" rel="noreferrer noopener">Conditions de l'API</a>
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
            <b>
              {entityName(me)} {premium.active && <span title="Premium FANOGram"><Star size={16} /></span>}
            </b>
            <div className="muted small">{me.phone ? `+${me.phone}` : ""}</div>
          </div>
          <Icon name="chevron" size={18} />
        </button>
      )}
      <Row icon={<Star size={22} />} label="FANOGram Premium" hint={premium.active ? "actif" : ""} onClick={onPremium} />
      <Row icon="👤" label="Mon compte" onClick={onProfile} />
      <Row icon="🔔" label="Notifications" onClick={() => setPage("notifs")} />
      <Row icon="🔐" label="Confidentialité et sécurité" onClick={() => setPage("security")} />
      <Row icon="🎨" label="Apparence" hint={THEMES.find((t) => t.k === theme)?.label} onClick={() => setPage("look")} />
      <Row icon="🌍" label="Langue" hint={prefs.lang === "en" ? "English" : "Français"} onClick={() => setPage("lang")} />
      <Row icon="💾" label="Données et stockage" onClick={() => setPage("data")} />
      <Row icon="💻" label="Appareils connectés" onClick={() => setPage("devices")} />
      <Row icon="🔗" label="Inviter des amis" onClick={onInvite} />
      <Row icon="ℹ️" label="À propos de FANOGram" onClick={() => setPage("about")} />
      {onAccounts && <Row icon="👤" label="Comptes (ajouter / changer)" onClick={onAccounts} />}
      <Row icon="⏻" label="Se déconnecter" danger onClick={onLogout} />
    </div>
  );
}
