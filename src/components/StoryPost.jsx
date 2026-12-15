import React, { useEffect, useMemo, useState } from "react";
import { postStory } from "../telegram.js";
import { humanError } from "../utils.js";

export default function StoryPost({ file, onClose, onPosted }) {
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  const isVideo = file.type.startsWith("video/");

  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  async function publish() {
    setBusy(true);
    setError("");
    try {
      await postStory(file, caption.trim());
      onPosted();
    } catch (e) {
      setError(humanError(e));
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onClick={busy ? undefined : onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <b>Nouveau statut</b>
          <button className="icon-btn" onClick={onClose} disabled={busy} aria-label="Fermer">
            ✕
          </button>
        </div>
        <div className="post-preview">
          {isVideo ? <video src={url} controls playsInline /> : <img src={url} alt="" />}
        </div>
        <input
          className="search modal-search"
          placeholder="Ajouter une légende…"
          value={caption}
          maxLength={200}
          onChange={(e) => setCaption(e.target.value)}
        />
        {error && <p className="error pad">{error}</p>}
        <div className="modal-actions">
          <button className="primary" onClick={publish} disabled={busy}>
            {busy ? "Publication…" : "Publier pour 24 h"}
          </button>
        </div>
      </div>
    </div>
  );
}
