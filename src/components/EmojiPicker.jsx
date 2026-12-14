import React, { useState } from "react";
import { EMOJI_GROUPS } from "../emojis.js";

export default function EmojiPicker({ onPick }) {
  const [g, setG] = useState(0);
  return (
    <div className="emoji-picker">
      <div className="emoji-tabs">
        {EMOJI_GROUPS.map((grp, i) => (
          <button
            type="button"
            key={grp.name}
            className={i === g ? "on" : ""}
            title={grp.name}
            onClick={() => setG(i)}
          >
            {grp.icon}
          </button>
        ))}
      </div>
      <div className="emoji-grid">
        {EMOJI_GROUPS[g].list.map((e, i) => (
          <button type="button" key={e + i} onClick={() => onPick(e)}>
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}
