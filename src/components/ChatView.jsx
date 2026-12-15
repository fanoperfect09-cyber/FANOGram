import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  deleteMessages,
  editMessage,
  forwardMessage,
  getMessages,
  markRead,
  sendFiles,
  sendReaction,
  sendText,
  sendVoice,
  statusText,
} from "../telegram.js";
import { on } from "../bus.js";
import { humanError, isCanceled } from "../utils.js";
import Avatar from "./Avatar.jsx";
import Message from "./Message.jsx";
import Composer from "./Composer.jsx";
import ForwardModal from "./ForwardModal.jsx";
import Lightbox from "./Lightbox.jsx";
import MediaPreview from "./MediaPreview.jsx";
import ProfilePanel from "./ProfilePanel.jsx";
import SearchPanel from "./SearchPanel.jsx";

// Regroupe les messages consécutifs d'un même album (même groupedId) en une seule bulle
function groupAlbums(msgs) {
  const out = [];
  for (const m of msgs) {
    const gid = m.groupedId ? String(m.groupedId) : null;
    const last = out[out.length - 1];
    if (gid && last && last.gid === gid) last.items.push(m);
    else out.push({ gid, items: [m] });
  }
  return out.map((o) => ({ items: o.items, primary: o.items.find((x) => x.message) || o.items[0] }));
}

export default function ChatView({ dialog, dialogs, presence, onBack, onMention }) {
  const entity = dialog.entity;
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [noMore, setNoMore] = useState(false);
  const [detached, setDetached] = useState(false); // fenêtre non à jour (après un saut vers un vieux message)
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [forwarding, setForwarding] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const [panel, setPanel] = useState(null); // null | "profile" | "search"
  const [flash, setFlash] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [pending, setPending] = useState(null); // { files, caption } : aperçu avant envoi
  const [upload, setUpload] = useState(null); // { label, percent } : envoi en cours
  const [dragging, setDragging] = useState(false);
  const uploadCtl = useRef(null);
  const [restoreText, setRestoreText] = useState("");
  const scrollRef = useRef(null);
  const bottomRef = useRef(null);
  const stick = useRef(true); // coller en bas quand un message arrive
  const keepScroll = useRef(null);

  const loadLatest = useCallback(async () => {
    setLoading(true);
    setNoMore(false);
    setDetached(false);
    try {
      const m = await getMessages(entity, 40);
      stick.current = true;
      setMessages(m);
      if (m.length < 40) setNoMore(true);
    } catch (e) {
      setError(humanError(e));
    } finally {
      setLoading(false);
    }
  }, [dialog.id]);

  useEffect(() => {
    loadLatest();
    markRead(entity);
  }, [dialog.id]);

  // Événements temps réel
  useEffect(() => {
    const offNew = on("new", (msg) => {
      if (String(msg.chatId) !== dialog.id) return;
      if (detached) return;
      stick.current = isNearBottom();
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      if (!msg.out) markRead(entity);
    });
    const offEdit = on("edit", (msg) => {
      if (String(msg.chatId) !== dialog.id) return;
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
    });
    const offDel = on("delete", ({ ids, chatId }) => {
      if (chatId && chatId !== dialog.id) return;
      setMessages((prev) => prev.filter((m) => !ids.includes(m.id)));
    });
    return () => {
      offNew();
      offEdit();
      offDel();
    };
  }, [dialog.id, detached]);

  function isNearBottom() {
    const el = scrollRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 160;
  }

  // Gestion du défilement : coller en bas / conserver la position après chargement d'anciens messages
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (keepScroll.current != null) {
      el.scrollTop = el.scrollHeight - keepScroll.current;
      keepScroll.current = null;
    } else if (stick.current) {
      bottomRef.current?.scrollIntoView({ block: "end" });
    }
  }, [messages, loading]);

  async function loadOlder() {
    if (loadingOlder || noMore || !messages.length) return;
    setLoadingOlder(true);
    try {
      const el = scrollRef.current;
      const older = await getMessages(entity, 40, messages[0].id);
      if (older.length < 40) setNoMore(true);
      if (older.length) {
        keepScroll.current = el.scrollHeight - el.scrollTop;
        stick.current = false;
        setMessages((prev) => [...older.filter((o) => !prev.some((p) => p.id === o.id)), ...prev]);
      }
    } catch (e) {
      setError(humanError(e));
    } finally {
      setLoadingOlder(false);
    }
  }

  function onScroll(e) {
    if (e.target.scrollTop < 80) loadOlder();
  }

  async function jumpTo(id) {
    const local = document.getElementById(`msg-${id}`);
    if (local) {
      local.scrollIntoView({ block: "center", behavior: "smooth" });
    } else {
      try {
        const win = await getMessages(entity, 40, id + 20);
        stick.current = false;
        setDetached(true);
        setNoMore(false);
        setMessages(win);
        setTimeout(() => document.getElementById(`msg-${id}`)?.scrollIntoView({ block: "center" }), 80);
      } catch (e) {
        setError(humanError(e));
        return;
      }
    }
    setFlash(id);
    setTimeout(() => setFlash(null), 1800);
  }

  async function guard(fn) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(humanError(e));
    } finally {
      setBusy(false);
    }
  }

  const addSent = (sent) => {
    if (detached) return loadLatest();
    stick.current = true;
    setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
  };

  const handlers = {
    onReply: (m) => {
      setEditing(null);
      setReplyTo({ id: m.id, message: m.message, senderName: m.out ? "Moi" : m.sender?.firstName || m.sender?.title });
    },
    onEdit: (m) => {
      setReplyTo(null);
      setEditing(m);
    },
    onDelete: (m, items) => {
      const ids = (items && items.length ? items : [m]).map((x) => x.id);
      const q = ids.length > 1 ? `Supprimer ces ${ids.length} éléments pour tout le monde ?` : "Supprimer ce message pour tout le monde ?";
      if (!window.confirm(q)) return;
      guard(async () => {
        await deleteMessages(entity, ids);
        setMessages((prev) => prev.filter((x) => !ids.includes(x.id)));
      });
    },
    onForward: (m) => setForwarding(m),
    onReact: (m, emoji) =>
      guard(async () => {
        await sendReaction(entity, m.id, emoji);
        // Mise à jour locale optimiste (Telegram renverra aussi une mise à jour)
        setMessages((prev) =>
          prev.map((x) => {
            if (x.id !== m.id) return x;
            const old = (x.reactions?.results || []).map((r) => ({ ...r }));
            const mineIdx = old.findIndex((r) => r.chosenOrder !== undefined && r.chosenOrder !== null);
            if (mineIdx >= 0) {
              old[mineIdx].count -= 1;
              old[mineIdx].chosenOrder = undefined;
            }
            const cleaned = old.filter((r) => r.count > 0);
            if (emoji) {
              const ex = cleaned.find((r) => r.reaction?.emoticon === emoji);
              if (ex) {
                ex.count += 1;
                ex.chosenOrder = 0;
              } else cleaned.push({ reaction: { emoticon: emoji }, count: 1, chosenOrder: 0 });
            }
            x.reactions = { ...(x.reactions || {}), results: cleaned };
            return Object.assign(Object.create(Object.getPrototypeOf(x)), x);
          })
        );
      }),
    onOpenImage: setLightbox,
    onCommand: (cmd) => sendT(cmd),
    onMention: (name) => onMention?.(name),
    onSearchTag: (tag) => {
      setSearchQuery(tag);
      setPanel("search");
    },
    onJumpTo: jumpTo,
  };

  const sendT = (t) =>
    guard(async () => {
      const sent = await sendText(entity, t, replyTo?.id);
      setReplyTo(null);
      addSent(sent);
    });
  function pickFiles(files, caption = "") {
    if (!files?.length) return;
    if (uploadCtl.current) {
      setFlashNote("Un envoi est déjà en cours, patientez ou annulez-le.");
      return;
    }
    setPending((p) => ({ files: [...(p?.files || []), ...files], caption: caption || p?.caption || "" }));
  }

  async function sendPending({ files, caption, asFile }) {
    setPending(null);
    setError("");
    const control = { canceled: false };
    uploadCtl.current = control;
    const label = files.length > 1 ? `Envoi de ${files.length} fichiers…` : `Envoi de ${files[0].name}…`;
    setUpload({ label, percent: 0 });
    try {
      const sent = await sendFiles(entity, files, {
        caption,
        replyTo: replyTo?.id,
        asFile,
        control,
        onProgress: (p) => setUpload({ label, percent: Math.round(p * 100) }),
      });
      setReplyTo(null);
      if (detached) loadLatest();
      else {
        stick.current = true;
        setMessages((prev) => {
          const have = new Set(prev.map((m) => m.id));
          return [...prev, ...sent.filter((m) => !have.has(m.id))];
        });
      }
    } catch (e) {
      if (!isCanceled(e)) setError(humanError(e));
    } finally {
      uploadCtl.current = null;
      setUpload(null);
    }
  }

  function cancelUpload() {
    if (uploadCtl.current) uploadCtl.current.canceled = true;
    setFlashNote("Envoi annulé.");
  }

  const sendV = (blob, secs) =>
    guard(async () => {
      const sent = await sendVoice(entity, blob, secs, replyTo?.id);
      setReplyTo(null);
      addSent(sent);
    });
  const doEdit = (m, text) =>
    guard(async () => {
      const upd = await editMessage(entity, m.id, text);
      setEditing(null);
      if (upd) setMessages((prev) => prev.map((x) => (x.id === m.id ? upd : x)));
    });

  async function doForward(target) {
    const m = forwarding;
    setForwarding(null);
    await guard(async () => {
      await forwardMessage(target.entity, entity, m.id);
    });
    if (!error) setFlashNote(`Transféré à ${target.title}`);
  }
  const [note, setNote] = useState("");
  function setFlashNote(t) {
    setNote(t);
    setTimeout(() => setNote(""), 2500);
  }

  // En-tête : statut / saisie
  const typing = presence.typing[dialog.id];
  const userStatus = presence.statuses[dialog.id] || entity.status;
  let sub = dialog.isGroup ? "Groupe" : dialog.isChannel ? "Canal" : "";
  if (entity.className === "User") sub = entity.bot ? "bot" : statusText(userStatus);
  const online = entity.className === "User" && userStatus?.className === "UserStatusOnline";

  // Seuls les canaux de diffusion sont en lecture seule ; les supergroupes sont des groupes
  const isBroadcast = entity.className === "Channel" && !entity.megagroup;
  const canWrite = !(isBroadcast && !entity.creator && !entity.adminRights);
  // Glisser-déposer des fichiers sur la discussion
  const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes("Files");
  const dragProps = canWrite
    ? {
        onDragEnter: (e) => hasFiles(e) && (e.preventDefault(), setDragging(true)),
        onDragOver: (e) => hasFiles(e) && e.preventDefault(),
        onDragLeave: (e) => !e.currentTarget.contains(e.relatedTarget) && setDragging(false),
        onDrop: (e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setDragging(false);
          pickFiles(Array.from(e.dataTransfer.files));
        },
      }
    : {};


  return (
    <div className="chat-layout">
      <section className="chat" {...dragProps}>
        <header className="chat-head">
          <button className="icon-btn back" onClick={onBack} aria-label="Retour">
            ←
          </button>
          <button className="chat-id" onClick={() => setPanel(panel === "profile" ? null : "profile")}>
            <Avatar entity={entity} title={dialog.title} size={40} />
            <div>
              <div className="chat-title">{dialog.title}</div>
              <div className={`chat-sub ${typing || online ? "live" : ""}`}>{typing ? "est en train d'écrire…" : sub}</div>
            </div>
          </button>
          <span className="grow" />
          <button className="icon-btn" onClick={() => {
              setSearchQuery("");
              setPanel(panel === "search" ? null : "search");
            }} aria-label="Rechercher">
            🔍
          </button>
          <button className="icon-btn" onClick={() => setPanel(panel === "profile" ? null : "profile")} aria-label="Infos">
            ⓘ
          </button>
        </header>

        <div className="messages" ref={scrollRef} onScroll={onScroll}>
          {loadingOlder && <p className="muted pad center">Chargement…</p>}
          {noMore && !loading && <p className="muted pad center small">Début de la discussion</p>}
          {loading && <p className="muted pad center">Chargement…</p>}
          {groupAlbums(messages).map((g) => (
            <Message
              key={g.primary.id}
              message={g.primary}
              album={g.items}
              entity={entity}
              showSender={dialog.isGroup}
              highlight={g.items.some((x) => x.id === flash)}
              handlers={handlers}
            />
          ))}
          <div ref={bottomRef} />
        </div>

        {detached && (
          <button className="to-latest" onClick={loadLatest}>
            ↓ Aller aux derniers messages
          </button>
        )}
        {upload && (
          <div className="upload-bar">
            <div className="upload-text">
              <span>{upload.label}</span>
              <b>{upload.percent} %</b>
            </div>
            <div className="upload-track">
              <div className="upload-fill" style={{ width: `${upload.percent}%` }} />
            </div>
            <button type="button" className="icon-btn" onClick={cancelUpload} aria-label="Annuler l'envoi">
              ✕
            </button>
          </div>
        )}
        {note && <div className="note bar">{note}</div>}
        {error && <div className="error bar">{error}</div>}

        {canWrite ? (
          <Composer
            replyTo={replyTo}
            editing={editing}
            busy={busy}
            onCancel={() => {
              setReplyTo(null);
              setEditing(null);
            }}
            onSendText={sendT}
            onPickFiles={pickFiles}
            restoreText={restoreText}
            onRestored={() => setRestoreText("")}
            onSendVoice={sendV}
            onEdit={doEdit}
          />
        ) : (
          <div className="composer readonly">Vous ne pouvez pas écrire dans ce canal.</div>
        )}
      </section>

      {pending && (
        <MediaPreview
          files={pending.files}
          caption={pending.caption}
          onChange={(files) => setPending((p) => ({ ...p, files }))}
          onSend={sendPending}
          onCancel={(c) => {
            setPending(null);
            if (c) setRestoreText(c);
          }}
        />
      )}
      {dragging && <div className="drop-zone">Déposez vos fichiers ici pour les envoyer</div>}

      {panel === "profile" && <ProfilePanel dialog={dialog} onClose={() => setPanel(null)} onOpenImage={setLightbox} />}
      {panel === "search" && (
        <SearchPanel
          key={searchQuery}
          initialQuery={searchQuery}
          dialog={dialog}
          onClose={() => setPanel(null)}
          onPick={(id) => {
            if (window.innerWidth <= 760) setPanel(null);
            jumpTo(id);
          }}
        />
      )}
      {forwarding && <ForwardModal dialogs={dialogs} onPick={doForward} onClose={() => setForwarding(null)} />}
      {lightbox && <Lightbox message={lightbox} onClose={() => setLightbox(null)} />}
    </div>
  );
}
