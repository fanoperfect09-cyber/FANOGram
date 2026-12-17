import React from "react";
import { Icon } from "./Icons.jsx";

const ITEMS = [
  { k: "news", label: "Actualités", icon: "news" },
  { k: "chats", label: "Échanges", icon: "chats" },
  { k: "promo", label: "Promouvoir", icon: "promo" },
  { k: "settings", label: "Paramètres", icon: "settings" },
  { k: "profile", label: "Profil", icon: "profile" },
];

export default function BottomNav({ tab, onTab, badges }) {
  return (
    <nav className="bottom-nav">
      {ITEMS.map((it) => (
        <button key={it.k} className={tab === it.k ? "on" : ""} onClick={() => onTab(it.k)}>
          <span className="nav-ico">
            <Icon name={it.icon} size={25} />
            {badges[it.k] > 0 && <span className="nav-badge">{badges[it.k] > 99 ? "99+" : badges[it.k]}</span>}
          </span>
          <span className="nav-label">{it.label}</span>
        </button>
      ))}
    </nav>
  );
}
