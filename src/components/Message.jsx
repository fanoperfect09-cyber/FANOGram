import React, { useEffect, useState } from "react";
import { downloadFile, loadThumb } from "../telegram.js";
import { formatClock } from "../utils.js";

function Media({ message }) {
  const [src, setSrc] = useState(null);
  const isImage = Boolean(message.photo);
  const hasThumb = isImage || message.video || message.sticker;

  useEffect(() => {
    let alive = true;
    if (hasThumb) loadThumb(message).then((u) => alive && setSrc(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [message.id]);

  if (hasThumb) {
    return src ? (
      <img className="media-img" src={src} alt="" />
    ) : (
      <div className="media-placeholder">{message.video ? "🎬 Vidéo" : "Chargement…"}</div>
    );
  }
  if (message.document || message.voice || message.audio) {
    const name = message.file?.name || (message.voice ? "Message vocal" : "Fichier");
    return (
      <button className="file" onClick={() => downloadFile(message)}>
        <span>📎</span>
        <span>
          {name}
          {message.file?.size ? (
            <small> · {(message.file.size / 1024 / 1024).toFixed(2)} Mo</small>
          ) : null}
        </span>
      </button>
    );
  }
  return null;
}

export default function Message({ message, showSender }) {
  const out = message.out;
  const sender = showSender && !out ? message.sender?.firstName || message.sender?.title : null;
  return (
    <div className={`msg ${out ? "out" : "in"}`}>
      <div className="bubble">
        {sender && <div className="sender">{sender}</div>}
        <Media message={message} />
        {message.message && <div className="text">{message.message}</div>}
        <div className="meta">{formatClock(message.date)}</div>
      </div>
    </div>
  );
}
