import React, { useEffect, useState } from "react";
import { loadFullMedia } from "../telegram.js";

export default function Lightbox({ message, onClose }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    let alive = true;
    loadFullMedia(message).then((u) => alive && setSrc(u)).catch(() => {});
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => {
      alive = false;
      window.removeEventListener("keydown", k);
    };
  }, [message.id]);

  return (
    <div className="overlay dark" onClick={onClose}>
      <button className="lightbox-close" onClick={onClose} aria-label="Fermer">
        ✕
      </button>
      {src ? (
        <img className="lightbox-img" src={src} alt="" onClick={(e) => e.stopPropagation()} />
      ) : (
        <div className="spinner" />
      )}
      {src && (
        <a className="lightbox-dl" href={src} download={`photo_${message.id}.jpg`} onClick={(e) => e.stopPropagation()}>
          ⬇ Enregistrer
        </a>
      )}
    </div>
  );
}
