import React, { useState } from "react";
import { Icon } from "./Icons.jsx";

const MENU = [
  { k: "group", icon: "👥", label: "Nouveau groupe" },
  { k: "channel", icon: "📢", label: "Nouveau canal" },
  { k: "contacts", icon: "📇", label: "Contacts" },
  { k: "saved", icon: "🔖", label: "Messages enregistrés" },
  { k: "archive", icon: "📦", label: "Discussions archivées" },
  { k: "readall", icon: "✅", label: "Tout marquer comme lu" },
  { k: "calls", icon: "📞", label: "Appels", soon: true },
  { k: "premium", icon: "⭐", label: "FANOGram Premium" },
  { k: "promo", icon: "📣", label: "Promouvoir mon canal" },
  { k: "settings", icon: "⚙️", label: "Paramètres" },
  { k: "lock", icon: "🔒", label: "Verrouiller" },
  { k: "theme", icon: "🌓", label: "Changer de thème" },
  { k: "invite", icon: "🔗", label: "Inviter des amis" },
  { k: "logout", icon: "⏻", label: "Se déconnecter", danger: true },
];

export default function TopBar({ searchActive, onSearch, onAction }) {
  const [open, setOpen] = useState(false);

  return (
    <header className="topbar">
      <div className="brand">
        <img src="/icon.svg" alt="" />
        <span>FANOGram</span>
      </div>
      <span className="grow" />
      <button className={`icon-btn ${searchActive ? "active" : ""}`} onClick={onSearch} aria-label="Rechercher">
        <Icon name="search" size={22} />
      </button>
      <button className="icon-btn" onClick={() => setOpen((v) => !v)} aria-label="Plus d'options">
        <Icon name="more" size={22} />
      </button>

      {open && (
        <>
          <div className="menu-backdrop" onClick={() => setOpen(false)} />
          <div className="menu topmenu">
            {MENU.map((m) => (
              <button
                key={m.k}
                className={m.danger ? "danger" : ""}
                onClick={() => {
                  setOpen(false);
                  onAction(m.k);
                }}
              >
                <span className="mi">{m.icon}</span>
                <span className="grow">{m.label}</span>
                {m.soon && <small className="soon">bientôt</small>}
              </button>
            ))}
          </div>
        </>
      )}
    </header>
  );
}
