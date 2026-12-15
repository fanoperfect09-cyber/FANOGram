import React from "react";
import Avatar from "./Avatar.jsx";
import { Icon } from "./Icons.jsx";

// Rangée de statuts visible en haut de l'onglet Échanges
export default function StoriesRow({ me, groups, onOpen, onAdd }) {
  const mineIdx = groups.findIndex((g) => g.mine);
  const mine = mineIdx >= 0 ? groups[mineIdx] : null;

  return (
    <div className="stories-row">
      <div className="story-item">
        <button
          className={`ring ${mine ? "seen" : "none"}`}
          onClick={() => (mine ? onOpen(mineIdx) : onAdd())}
          aria-label="Mon statut"
        >
          {me ? <Avatar entity={me} title="Moi" size={52} /> : <div className="avatar" style={{ width: 52, height: 52 }} />}
        </button>
        <button className="add-dot" onClick={onAdd} aria-label="Ajouter un statut">
          <Icon name="plus" size={12} />
        </button>
        <span>Mon statut</span>
      </div>

      {groups.map((g, i) =>
        g.mine ? null : (
          <div className="story-item" key={g.key}>
            <button className={`ring ${g.unread ? "new" : "seen"}`} onClick={() => onOpen(i)} aria-label={g.name}>
              <Avatar entity={g.entity} title={g.name} size={52} />
            </button>
            <span>{g.name.split(" ")[0]}</span>
          </div>
        )
      )}
    </div>
  );
}
