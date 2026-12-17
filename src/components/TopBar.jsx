import React, { useEffect, useState } from "react";
import { Icon, Star } from "./Icons.jsx";
import Avatar from "./Avatar.jsx";
import { entityName, listAccounts, switchAccount } from "../telegram.js";

// Menu latéral façon Telegram : profil et comptes en haut, puis les fonctions
const MENU = [
  { k: "group", icon: "👥", label: "Nouveau groupe" },
  { k: "channel", icon: "📢", label: "Nouveau canal" },
  { k: "contacts", icon: "📇", label: "Contacts" },
  { k: "calls", icon: "📞", label: "Appels", soon: true },
  { k: "saved", icon: "🔖", label: "Messages enregistrés" },
  { k: "archive", icon: "📦", label: "Discussions archivées" },
  { k: "news", icon: "🟣", label: "Statuts (actualités)" },
  { k: "premium", icon: <Star size={20} />, label: "FANOGram Premium" },
  { k: "promo", icon: "📣", label: "Promouvoir mon canal" },
  { k: "profile", icon: "👤", label: "Mon profil" },
  { k: "settings", icon: "⚙️", label: "Paramètres" },
  { k: "readall", icon: "✅", label: "Tout marquer comme lu" },
  { k: "lock", icon: "🔒", label: "Verrouiller" },
  { k: "theme", icon: "🌓", label: "Changer de thème" },
  { k: "invite", icon: "🔗", label: "Inviter des amis" },
  { k: "logout", icon: "⏻", label: "Se déconnecter", danger: true },
];

const TITLES = { news: "Statuts", promo: "Promouvoir", settings: "Paramètres", profile: "Profil" };

export default function TopBar({ me, tab, sub, searchActive, onSearch, onAction, onBackToChats }) {
  const [open, setOpen] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [showAccounts, setShowAccounts] = useState(false);

  useEffect(() => {
    if (open) listAccounts().then(setAccounts);
    else setShowAccounts(false);
  }, [open]);

  const inChats = tab === "chats" && !sub;
  const act = (k) => {
    setOpen(false);
    onAction(k);
  };

  return (
    <header className="topbar">
      {inChats ? (
        <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Menu">
          <Icon name="menu" size={24} />
        </button>
      ) : (
        <button className="icon-btn" onClick={onBackToChats} aria-label="Retour">
          <Icon name="back" size={24} />
        </button>
      )}
      <div className="brand">
        <span>{inChats ? "FANOGram" : TITLES[tab] || "FANOGram"}</span>
      </div>
      <span className="grow" />
      {inChats && (
        <button className={`icon-btn ${searchActive ? "active" : ""}`} onClick={onSearch} aria-label="Rechercher">
          <Icon name="search" size={22} />
        </button>
      )}

      {open && (
        <>
          <div className="drawer-backdrop" onClick={() => setOpen(false)} />
          <aside className="drawer">
            <div className="drawer-head">
              <div className="drawer-top">
                <Avatar entity={me} title={me ? entityName(me) : ""} size={64} />
                <button className="icon-btn" onClick={() => act("theme")} aria-label="Changer de thème">
                  🌓
                </button>
              </div>
              <button className="drawer-who" onClick={() => setShowAccounts((v) => !v)}>
                <span className="grow">
                  <b>{me ? entityName(me) : ""}</b>
                  <small>{me?.phone ? "+" + me.phone : me?.username ? "@" + me.username : ""}</small>
                </span>
                <span className="chev">{showAccounts ? "▴" : "▾"}</span>
              </button>
            </div>
            <div className="drawer-body">
              {showAccounts ? (
                <>
                  {accounts.map((a) => (
                    <button
                      key={a.id}
                      className="drawer-item"
                      onClick={async () => {
                        if (await switchAccount(a.id)) window.location.reload();
                      }}
                    >
                      <span className="mi acc-letter small">{(a.label || "?").slice(0, 1).toUpperCase()}</span>
                      <span className="grow">{a.label}</span>
                    </button>
                  ))}
                  <button className="drawer-item" onClick={() => act("accounts")}>
                    <span className="mi">➕</span>
                    <span className="grow">Ajouter un compte</span>
                  </button>
                </>
              ) : (
                MENU.map((m) => (
                  <button key={m.k} className={"drawer-item" + (m.danger ? " danger" : "")} onClick={() => act(m.k)}>
                    <span className="mi">{m.icon}</span>
                    <span className="grow">{m.label}</span>
                    {m.soon && <small className="soon">bientôt</small>}
                  </button>
                ))
              )}
            </div>
            <div className="drawer-foot">FANOGram · client Telegram non officiel</div>
          </aside>
        </>
      )}
    </header>
  );
}
