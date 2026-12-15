import React, { useEffect, useRef, useState } from "react";
import EmojiPicker from "./EmojiPicker.jsx";
import { entitiesToMarkdown } from "../richtext.js";

function pickMime() {
  const opts = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4"];
  return opts.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || "";
}

export default function Composer({ replyTo, editing, onCancel, onSendText, onPickFiles, restoreText, onRestored, onSendVoice, onEdit, busy }) {
  const [text, setText] = useState("");
  const [emoji, setEmoji] = useState(false);
  const [fmt, setFmt] = useState(false); // barre de mise en forme
  const [rec, setRec] = useState(null); // { seconds }
  const fileRef = useRef(null);
  const inputRef = useRef(null);
  const recRef = useRef({ mr: null, chunks: [], start: 0, timer: null, cancelled: false });

  useEffect(() => {
    if (editing) {
      setText(entitiesToMarkdown(editing.message || "", editing.entities));
      inputRef.current?.focus();
    }
  }, [editing?.id]);

  useEffect(() => {
    if (restoreText) {
      setText(restoreText);
      onRestored?.();
    }
  }, [restoreText]);

  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo?.id]);

  async function submit(e) {
    e?.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    if (editing) {
      await onEdit(editing, t);
    } else {
      await onSendText(t);
    }
    setText("");
    setEmoji(false);
  }

  function onFile(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    onPickFiles(files, text.trim());
    setText("");
  }

  // Coller une image (capture d'écran, image copiée) ou des fichiers
  function onPaste(e) {
    const files = Array.from(e.clipboardData?.files || []);
    if (!files.length || editing) return;
    e.preventDefault();
    const named = files.map((f, i) =>
      f.name && f.name !== "image.png"
        ? f
        : new File([f], `image-${Date.now()}-${i + 1}.${(f.type.split("/")[1] || "png").replace("jpeg", "jpg")}`, { type: f.type })
    );
    onPickFiles(named, text.trim());
    setText("");
  }

  // Entoure la sélection avec des marqueurs Markdown (ou insère une paire vide)
  function wrap(open, close = open, placeholder = "") {
    const el = inputRef.current;
    if (!el) return;
    const a = el.selectionStart ?? text.length;
    const b = el.selectionEnd ?? text.length;
    const sel = text.slice(a, b) || placeholder;
    const next = text.slice(0, a) + open + sel + close + text.slice(b);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + open.length, a + open.length + sel.length);
    });
  }

  function addLink() {
    const el = inputRef.current;
    const a = el?.selectionStart ?? 0;
    const b = el?.selectionEnd ?? 0;
    const label = text.slice(a, b) || "lien";
    const url = window.prompt("Adresse du lien (https://…)", "https://");
    if (!url || !/^(https?:\/\/|tg:\/\/|mailto:)/i.test(url.trim())) return;
    const md = `[${label}](${url.trim()})`;
    setText(text.slice(0, a) + md + text.slice(b));
    requestAnimationFrame(() => el?.focus());
  }

  const FORMATS = [
    { key: "bold", label: "G", title: "Gras (Ctrl+B)", run: () => wrap("**", "**", "texte") },
    { key: "italic", label: "I", title: "Italique (Ctrl+I)", run: () => wrap("__", "__", "texte") },
    { key: "strike", label: "S", title: "Barré (Ctrl+Maj+X)", run: () => wrap("~~", "~~", "texte") },
    { key: "code", label: "</>", title: "Code (Ctrl+Maj+M)", run: () => wrap("`", "`", "code") },
    { key: "spoiler", label: "👁", title: "Masqué / spoiler (Ctrl+Maj+P)", run: () => wrap("||", "||", "texte") },
    { key: "link", label: "🔗", title: "Lien (Ctrl+K)", run: addLink },
  ];

  function onKey(e) {
    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase();
      const key =
        !e.shiftKey && k === "b" ? "bold"
        : !e.shiftKey && k === "i" ? "italic"
        : !e.shiftKey && k === "k" ? "link"
        : e.shiftKey && k === "x" ? "strike"
        : e.shiftKey && k === "m" ? "code"
        : e.shiftKey && k === "p" ? "spoiler"
        : null;
      if (key) {
        e.preventDefault();
        FORMATS.find((f) => f.key === key).run();
        return;
      }
    }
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
        await onSendVoice(new Blob(r.chunks, { type: mr.mimeType || mime || "audio/webm" }), seconds);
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

  if (rec) {
    return (
      <div className="composer recording">
        <button type="button" className="icon-btn" onClick={() => stopRec(true)} aria-label="Annuler">
          🗑️
        </button>
        <span className="rec-dot" />
        <span className="rec-time">{mmss(rec.seconds)}</span>
        <span className="muted grow">Enregistrement…</span>
        <button type="button" className="send" onClick={() => stopRec(false)} aria-label="Envoyer le vocal">
          ➤
        </button>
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
        <EmojiPicker
          onPick={(e) => {
            setText((t) => t + e);
            inputRef.current?.focus();
          }}
        />
      )}
      {fmt && (
        <div className="fmt-bar">
          {FORMATS.map((f) => (
            <button key={f.key} type="button" className={`fmt-btn fmt-${f.key}`} title={f.title} aria-label={f.title} onMouseDown={(e) => e.preventDefault()} onClick={f.run}>
              {f.label}
            </button>
          ))}
        </div>
      )}
      <form className="composer" onSubmit={submit}>
        <input type="file" ref={fileRef} onChange={onFile} multiple hidden />
        <button type="button" className="icon-btn" onClick={() => setEmoji((v) => !v)} aria-label="Emojis">
          😊
        </button>
        <button
          type="button"
          className={`icon-btn fmt-toggle ${fmt ? "on" : ""}`}
          onClick={() => setFmt((v) => !v)}
          aria-label="Mise en forme"
          title="Mise en forme du texte"
        >
          Aa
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
          onPaste={onPaste}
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
