import React, { useEffect, useRef, useState } from "react";
import MediaPicker from "./MediaPicker.jsx";
import { getDraft, setDraft } from "../drafts.js";

function pickMime() {
  const opts = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4"];
  return opts.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || "";
}

export default function Composer({ draftKey, entity, onSendDoc, replyTo, editing, onCancel, onSendText, onSendFile, onSendVoice, onEdit, busy }) {
  const [text, setText] = useState(() => getDraft(draftKey));
  const textRef = useRef(text);
  const stash = useRef("");
  const stashed = useRef(false);
  const [emoji, setEmoji] = useState(false);
  const [rec, setRec] = useState(null); // { seconds }
  const [pendingVoice, setPendingVoice] = useState(null);
  const fileRef = useRef(null);
  const inputRef = useRef(null);
  const recRef = useRef({ mr: null, chunks: [], start: 0, timer: null, cancelled: false });

  useEffect(() => {
    if (editing) {
      // On met le brouillon de côté pendant la modification d'un message
      stash.current = textRef.current;
      stashed.current = true;
      setText(editing.message || "");
      inputRef.current?.focus();
    } else if (stashed.current) {
      stashed.current = false;
      setText(stash.current || "");
    }
  }, [editing?.id]);

  // Brouillon : enregistré à chaque frappe (sauf pendant une modification)
  useEffect(() => {
    textRef.current = text;
    if (editing) return;
    const t = setTimeout(() => setDraft(draftKey, text), 250);
    return () => clearTimeout(t);
  }, [text, editing?.id]);

  // Quand on quitte la discussion, on enregistre tout de suite
  useEffect(
    () => () => {
      if (!stashed.current) setDraft(draftKey, textRef.current);
    },
    []
  );

  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo?.id]);

  async function submit(e) {
    e?.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    if (editing) {
      await onEdit(editing, t);
      setEmoji(false);
      return;
    }
    await onSendText(t);
    setText("");
    setDraft(draftKey, "");
    setEmoji(false);
  }

  async function onFile(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    await onSendFile(f, text.trim());
    setText("");
  }

  function onKey(e) {
    if (e.key === "Enter" && !e.shiftKey && window.innerWidth > 760) submit(e);
    if (e.key === "Escape") onCancel();
  }

  async function startRec() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMime();
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const r = recRef.current;
      r.mr = mr;
      r.chunks = [];
      r.cancelled = false;
      r.start = Date.now();
      mr.ondataavailable = (ev) => ev.data.size && r.chunks.push(ev.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(r.timer);
        const seconds = (Date.now() - r.start) / 1000;
        setRec(null);
        if (r.cancelled || seconds < 0.7) return;
        const voice = { blob: new Blob(r.chunks, { type: mr.mimeType || mime || "audio/webm" }), seconds };
        setPendingVoice(voice);
        const ok = await onSendVoice(voice.blob, voice.seconds);
        if (ok) setPendingVoice(null);
      };
      mr.start();
      setRec({ seconds: 0 });
      r.timer = setInterval(() => setRec({ seconds: Math.floor((Date.now() - r.start) / 1000) }), 500);
    } catch {
      alert("Impossible d'accéder au micro. Autorisez-le dans votre navigateur.");
    }
  }

  function stopRec(cancel) {
    const r = recRef.current;
    r.cancelled = cancel;
    if (r.mr && r.mr.state !== "inactive") r.mr.stop();
  }

  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  if (rec || pendingVoice) {
    return (
      <div className="composer recording">
        <button type="button" className="icon-btn" onClick={() => { if (rec) stopRec(true); setPendingVoice(null); }} aria-label="Supprimer le vocal">🗑️</button>
        {rec ? <><span className="rec-dot" /><span className="rec-time">{mmss(rec.seconds)}</span><span className="muted grow">Enregistrement…</span><button type="button" className="send" onClick={() => stopRec(false)} aria-label="Terminer et envoyer">➤</button></> : <><span className="rec-time">{mmss(Math.round(pendingVoice.seconds))}</span><span className="muted grow">{pendingVoice.blob.size ? "Vocal prêt à être envoyé" : "Vocal indisponible"}</span><button type="button" className="send" disabled={busy} onClick={async () => { const ok = await onSendVoice(pendingVoice.blob, pendingVoice.seconds); if (ok) setPendingVoice(null); }} aria-label="Réessayer l'envoi">↻</button></>}
      </div>
    );
  }

  return (
    <div className="composer-wrap">
      {(replyTo || editing) && (
        <div className="composer-banner">
          <div className="banner-text">
            <b>{editing ? "Modifier le message" : `Répondre à ${replyTo.senderName || ""}`}</b>
            <span>{(editing || replyTo).message || "Média"}</span>
          </div>
          <button type="button" className="icon-btn" onClick={onCancel} aria-label="Fermer">
            ✕
          </button>
        </div>
      )}
      {emoji && (
        <MediaPicker
          entity={entity}
          onEmoji={(e) => {
            setText((t) => t + e);
            inputRef.current?.focus();
          }}
          onSticker={(doc) => onSendDoc(doc)}
          onGif={(doc) => {
            setEmoji(false);
            onSendDoc(doc);
          }}
        />
      )}
      <form className="composer" onSubmit={submit}>
        <input type="file" ref={fileRef} onChange={onFile} hidden />
        <button type="button" className="icon-btn" onClick={() => setEmoji((v) => !v)} aria-label="Emojis, stickers et GIF">
          😊
        </button>
        {!editing && (
          <button type="button" className="icon-btn" onClick={() => fileRef.current?.click()} aria-label="Joindre un fichier">
            📎
          </button>
        )}
        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          placeholder="Écrire un message…"
        />
        {text.trim() || editing ? (
          <button className="send" disabled={busy || !text.trim()} aria-label="Envoyer">
            {editing ? "✓" : "➤"}
          </button>
        ) : (
          <button type="button" className="send mic" onClick={startRec} aria-label="Message vocal">
            🎤
          </button>
        )}
      </form>
    </div>
  );
}
