import React, { useEffect, useRef, useState } from "react";
import MediaPicker from "./MediaPicker.jsx";
import MediaPreview from "./MediaPreview.jsx";
import { startVoice, voiceEncoderSupported } from "../voice.js";
import { videoNoteSupported } from "../videonote.js";
import VideoNoteRecorder from "./VideoNoteRecorder.jsx";
import { getDraft, setDraft } from "../drafts.js";
import { getContacts, entityName } from "../telegram.js";

function pickMime() {
  const opts = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4"];
  return opts.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || "";
}

export default function Composer({ draftKey, entity, onSendDoc, replyTo, editing, onCancel, onSendText, onSendFile, onSendVoice, onSendVideoNote, onSendPoll, onSendLocation, onSendContact, onEdit, busy }) {
  const [text, setText] = useState(() => getDraft(draftKey));
  const textRef = useRef(text);
  const stash = useRef("");
  const stashed = useRef(false);
  const [emoji, setEmoji] = useState(false);
  const [extras, setExtras] = useState(false);
  const [vnOpen, setVnOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollChoices, setPollChoices] = useState(["", ""]);
  const [contactsOpen, setContactsOpen] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [rec, setRec] = useState(null); // { seconds }
  const fileRef = useRef(null);
  const mediaRef = useRef(null);
  const voiceRef = useRef(null);
  const [pending, setPending] = useState(null); // fichiers choisis, en attente d'aperçu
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

  function onFile(e) {
    const list = Array.from(e.target.files || []);
    e.target.value = "";
    setExtras(false);
    if (list.length) setPending({ files: list, caption: text.trim() });
  }

  function onPaste(e) {
    const files = Array.from(e.clipboardData?.files || []);
    if (files.length) {
      e.preventDefault();
      setPending({ files, caption: text.trim() });
    }
  }

  async function sendPending({ files, caption, asFile }) {
    setPending(null);
    await onSendFile({ files, caption, asFile });
    setText("");
    setDraft(draftKey, "");
  }

  function onKey(e) {
    if (e.key === "Enter" && !e.shiftKey && window.innerWidth > 760) submit(e);
    if (e.key === "Escape") onCancel();
  }

  async function startRec() {
    // Voie principale : Opus dans Ogg, le format des notes vocales Telegram (s'affiche comme vocal, pas comme fichier)
    if (voiceEncoderSupported()) {
      try {
        const v = await startVoice();
        const r = recRef.current;
        voiceRef.current = v;
        r.start = Date.now();
        r.cancelled = false;
        setRec({ seconds: 0 });
        r.timer = setInterval(() => setRec({ seconds: Math.floor((Date.now() - r.start) / 1000) }), 500);
        return;
      } catch {
        alert("Impossible d'accéder au micro. Autorisez-le dans votre navigateur.");
        return;
      }
    }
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

  async function shareLocation() {
    setExtras(false);
    if (!navigator.geolocation) return alert("La localisation n'est pas disponible sur cet appareil.");
    navigator.geolocation.getCurrentPosition(
      async (pos) => onSendLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => alert("Position inaccessible. Autorisez la localisation puis réessayez."),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
    );
  }

  async function openContacts() {
    setExtras(false);
    setContactsOpen(true);
    setContactsLoading(true);
    try {
      const list = await getContacts();
      setContacts(list.filter((u) => u.phone).sort((a, b) => entityName(a).localeCompare(entityName(b), "fr")));
    } catch {
      setContacts([]);
    } finally {
      setContactsLoading(false);
    }
  }

  async function submitPoll(e) {
    e.preventDefault();
    const choices = pollChoices.map((v) => v.trim()).filter(Boolean);
    await onSendPoll(pollQuestion, choices, false);
    setPollOpen(false);
    setPollQuestion("");
    setPollChoices(["", ""]);
  }

  async function stopRec(cancel) {
    const r = recRef.current;
    const v = voiceRef.current;
    if (v) {
      voiceRef.current = null;
      clearInterval(r.timer);
      setRec(null);
      if (cancel || (Date.now() - r.start) / 1000 < 0.7) return v.cancel();
      try {
        const out = await v.stop();
        await onSendVoice(out, out.seconds);
      } catch (e) {
        alert(e.message || "L'enregistrement audio a échoué.");
      }
      return;
    }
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
      {pending && (
        <MediaPreview
          files={pending.files}
          caption={pending.caption}
          onChange={(files) => setPending((p) => ({ ...p, files }))}
          onSend={sendPending}
          onCancel={(c) => {
            setPending(null);
            if (c) setText(c);
          }}
        />
      )}
      {extras && (
        <div className="extra-menu">
          <button type="button" onClick={() => mediaRef.current?.click()}>🖼️ Photo ou vidéo</button>
          <button type="button" onClick={() => fileRef.current?.click()}>📎 Fichier</button>
          {videoNoteSupported() && <button type="button" onClick={() => { setExtras(false); setVnOpen(true); }}>⭕ Message vidéo</button>}
          <button type="button" onClick={() => { setExtras(false); setPollOpen(true); }}>📊 Créer un sondage</button>
          <button type="button" onClick={shareLocation}>📍 Envoyer ma position</button>
          <button type="button" onClick={openContacts}>👤 Partager un contact</button>
        </div>
      )}
      {vnOpen && <VideoNoteRecorder onClose={() => setVnOpen(false)} onSend={onSendVideoNote} />}
      {pollOpen && (
        <div className="feature-overlay" onClick={() => setPollOpen(false)}>
          <form className="feature-modal" onClick={(e) => e.stopPropagation()} onSubmit={submitPoll}>
            <div className="feature-head"><b>Nouveau sondage</b><button type="button" onClick={() => setPollOpen(false)}>✕</button></div>
            <input value={pollQuestion} onChange={(e) => setPollQuestion(e.target.value)} placeholder="Posez votre question" maxLength={255} required />
            {pollChoices.map((choice, i) => (
              <div className="poll-input-row" key={i}>
                <input value={choice} onChange={(e) => setPollChoices((old) => old.map((v, j) => j === i ? e.target.value : v))} placeholder={`Réponse ${i + 1}`} maxLength={100} />
                {pollChoices.length > 2 && <button type="button" onClick={() => setPollChoices((old) => old.filter((_, j) => j !== i))}>✕</button>}
              </div>
            ))}
            {pollChoices.length < 10 && <button type="button" className="feature-link" onClick={() => setPollChoices((old) => [...old, ""])}>＋ Ajouter une réponse</button>}
            <button className="feature-primary" disabled={busy || !pollQuestion.trim() || pollChoices.filter((v) => v.trim()).length < 2}>Envoyer le sondage</button>
          </form>
        </div>
      )}
      {contactsOpen && (
        <div className="feature-overlay" onClick={() => setContactsOpen(false)}>
          <div className="feature-modal" onClick={(e) => e.stopPropagation()}>
            <div className="feature-head"><b>Partager un contact</b><button type="button" onClick={() => setContactsOpen(false)}>✕</button></div>
            {contactsLoading ? <p className="muted">Chargement des contacts…</p> : contacts.length ? (
              <div className="share-contact-list">{contacts.map((u) => (
                <button type="button" key={String(u.id)} onClick={async () => { await onSendContact({ phone: u.phone, firstName: u.firstName, lastName: u.lastName }); setContactsOpen(false); }}>
                  <span className="contact-avatar">{(u.firstName || "?").slice(0, 1)}</span><span><b>{entityName(u)}</b><small>{u.phone}</small></span>
                </button>
              ))}</div>
            ) : <p className="muted">Aucun contact avec numéro disponible.</p>}
          </div>
        </div>
      )}
      <form className="composer" onSubmit={submit}>
        <input type="file" ref={fileRef} onChange={onFile} multiple hidden />
        <input type="file" ref={mediaRef} onChange={onFile} accept="image/*,video/*" multiple hidden />
        <button type="button" className="icon-btn" onClick={() => setExtras((v) => !v)} aria-label="Autres options" title="Photo, fichier, sondage, position, contact">＋</button>
        <button type="button" className="icon-btn" onClick={() => setEmoji((v) => !v)} aria-label="Emojis, stickers et GIF">
          😊
        </button>
        {!editing && (
          <button type="button" className="icon-btn" onClick={() => mediaRef.current?.click()} aria-label="Joindre une photo ou un fichier">
            📎
          </button>
        )}
        <textarea
          onPaste={onPaste}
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
