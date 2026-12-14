import React, { useEffect, useRef, useState } from "react";
import { getMessages, markRead, sendFile, sendText } from "../telegram.js";
import { humanError } from "../utils.js";
import Avatar from "./Avatar.jsx";
import Message from "./Message.jsx";

export default function ChatView({ dialog, incoming, onBack }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getMessages(dialog.entity, 50)
      .then((m) => alive && setMessages(m))
      .catch((e) => alive && setError(humanError(e)))
      .finally(() => alive && setLoading(false));
    markRead(dialog.entity);
    return () => {
      alive = false;
    };
  }, [dialog.id]);

  // Nouveau message en temps réel
  useEffect(() => {
    if (!incoming) return;
    setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
    if (!incoming.out) markRead(dialog.entity);
  }, [incoming]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, loading]);

  async function submit(e) {
    e.preventDefault();
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    setError("");
    try {
      const sent = await sendText(dialog.entity, t);
      setText("");
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
    } catch (err) {
      setError(humanError(err));
    } finally {
      setSending(false);
    }
  }

  async function onFile(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setSending(true);
    setError("");
    try {
      const sent = await sendFile(dialog.entity, f, text.trim());
      setText("");
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
    } catch (err) {
      setError(humanError(err));
    } finally {
      setSending(false);
    }
  }

  const kind = dialog.isChannel ? "Canal" : dialog.isGroup ? "Groupe" : "";

  return (
    <section className="chat">
      <header className="chat-head">
        <button className="icon-btn back" onClick={onBack} aria-label="Retour">
          ←
        </button>
        <Avatar entity={dialog.entity} title={dialog.title} size={40} />
        <div>
          <div className="chat-title">{dialog.title}</div>
          {kind && <div className="chat-sub">{kind}</div>}
        </div>
      </header>

      <div className="messages">
        {loading && <p className="muted pad center">Chargement…</p>}
        {messages.map((m) => (
          <Message key={m.id} message={m} showSender={dialog.isGroup} />
        ))}
        <div ref={bottomRef} />
      </div>

      {error && <div className="error bar">{error}</div>}

      {dialog.isChannel && !dialog.entity?.creator && !dialog.entity?.adminRights ? (
        <div className="composer readonly">Vous ne pouvez pas écrire dans ce canal.</div>
      ) : (
        <form className="composer" onSubmit={submit}>
          <input type="file" ref={fileRef} onChange={onFile} hidden />
          <button type="button" className="icon-btn" onClick={() => fileRef.current?.click()} aria-label="Joindre un fichier">
            📎
          </button>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Écrire un message…"
            autoComplete="off"
          />
          <button className="send" disabled={sending || !text.trim()} aria-label="Envoyer">
            ➤
          </button>
        </form>
      )}
    </section>
  );
}
