import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  deleteMessages,
  editMessage,
  forwardMessage,
  getMessages,
  getMessagesAfter,
  getMessagesByIds,
  markRead,
  sendDocument,
  sendFiles,
  sendReaction,
  sendText,
  sendVoice,
  sendVideoNote,
  sendPoll,
  votePoll,
  sendLocation,
  sendContact,
  joinChannel,
  statusText,
} from "../telegram.js";
import { on } from "../bus.js";
import { dayLabel, humanError } from "../utils.js";
import Avatar from "./Avatar.jsx";
import Message from "./Message.jsx";
import Composer from "./Composer.jsx";
import ForwardModal from "./ForwardModal.jsx";
import Lightbox from "./Lightbox.jsx";
import SearchPanel from "./SearchPanel.jsx";
import SponsoredCard from "./SponsoredCard.jsx";
import { callsSupported, startCall } from "../calls.js";

const ProfilePanel = React.lazy(() => import("./ProfilePanel.jsx"));

export default function ChatView({ dialog, dialogs, presence, onBack, onAction, onOpenEntity }) {
  const entity = dialog.entity;
  const [joined, setJoined] = useState(false);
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
  const [unreadFrom, setUnreadFrom] = useState(null); // id du premier message non lu à l'ouverture
  const [atBottom, setAtBottom] = useState(true);
  const [downCount, setDownCount] = useState(0); // messages reçus plus bas, pas encore vus
  const pendingScroll = useRef(false);
  const loadingNewer = useRef(false);
  const raf = useRef(0);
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

  // Ouverture de la discussion : on se place sur le premier message non lu s'il y en a
  const loadInitial = useCallback(async () => {
    setLoading(true);
    setNoMore(false);
    setDetached(false);
    setUnreadFrom(null);
    try {
      const readMax = dialog.readInboxMaxId || 0;
      const unread = dialog.unread || 0;
      let list = null;
      let partial = false;
      let limit = Math.min(100, Math.max(40, unread + 15));
      if (unread > 85 && readMax) {
        // Beaucoup de non-lus : on part du premier non-lu et on charge la suite en descendant
        try {
          const [after, before] = await Promise.all([
            getMessagesAfter(entity, readMax, 40),
            getMessages(entity, 6, readMax + 1),
          ]);
          if (after.length) {
            list = [...before.filter((b) => b.id <= readMax), ...after];
            partial = after.length >= 40;
          }
        } catch {}
      }
      if (!list) list = await getMessages(entity, limit);
      const first = unread > 0 && readMax ? (list.find((x) => x.id > readMax && !x.out)?.id ?? null) : null;
      setMessages(list);
      setDetached(partial);
      if (!partial && list.length < limit) setNoMore(true);
      if (first) {
        setUnreadFrom(first);
        stick.current = false;
        pendingScroll.current = true;
      } else {
        stick.current = true;
      }
    } catch (e) {
      setError(humanError(e));
    } finally {
      setLoading(false);
    }
  }, [dialog.id]);

  useEffect(() => {
    loadInitial();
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
    if (pendingScroll.current && !loading) {
      const sep = document.getElementById("unread-sep");
      if (sep) {
        el.scrollTop = Math.max(0, sep.offsetTop - 40);
        pendingScroll.current = false;
      }
    } else if (keepScroll.current != null) {
      el.scrollTop = el.scrollHeight - keepScroll.current;
      keepScroll.current = null;
    } else if (stick.current) {
      bottomRef.current?.scrollIntoView({ block: "end" });
    }
    measure();
  }, [messages, loading]);

  // Position de lecture : faut-il afficher le bouton ↓ et combien de messages reçus sont plus bas ?
  function measure() {
    const el = scrollRef.current;
    if (!el) return;
    const edge = el.scrollTop + el.clientHeight;
    const near = el.scrollHeight - edge < 60;
    let count = 0;
    el.querySelectorAll(".msg.in").forEach((n) => {
      if (n.offsetTop > edge) count++;
    });
    setAtBottom(near && !detached);
    setDownCount(count);
  }

  async function loadNewer() {
    if (!detached || loadingNewer.current || !messages.length) return;
    loadingNewer.current = true;
    try {
      const last = messages[messages.length - 1].id;
      const newer = await getMessagesAfter(entity, last, 40);
      if (newer.length < 40) setDetached(false);
      if (newer.length) {
        stick.current = false;
        setMessages((prev) => [...prev, ...newer.filter((n) => !prev.some((p) => p.id === n.id))]);
      }
    } catch (e) {
      setError(humanError(e));
    } finally {
      loadingNewer.current = false;
    }
  }

  function goBottom() {
    if (detached) {
      setUnreadFrom(null);
      loadLatest();
    } else {
      stick.current = true;
      bottomRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    }
  }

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
    const el = e.target;
    if (el.scrollTop < 80) loadOlder();
    if (detached && el.scrollHeight - el.scrollTop - el.clientHeight < 300) loadNewer();
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(measure);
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
    onDelete: (m) => {
      if (!window.confirm("Supprimer ce message pour tout le monde ?")) return;
      guard(async () => {
        await deleteMessages(entity, [m.id]);
        setMessages((prev) => prev.filter((x) => x.id !== m.id));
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
    onVote: (m, option) => guard(async () => {
      await votePoll(entity, m.id, option);
      const fresh = await getMessagesByIds(entity, [m.id]);
      if (fresh[0]) setMessages((prev) => prev.map((x) => x.id === m.id ? fresh[0] : x));
    }),
    onOpenImage: setLightbox,
    onJumpTo: jumpTo,
  };

  const sendT = (t) =>
    guard(async () => {
      const sent = await sendText(entity, t, replyTo?.id);
      setReplyTo(null);
      addSent(sent);
    });
  const sendF = ({ files, caption, asFile }) =>
    guard(async () => {
      const list = await sendFiles(entity, files, { caption, asFile, replyTo: replyTo?.id });
      setReplyTo(null);
      list.forEach(addSent);
    });
  const sendD = (doc) =>
    guard(async () => {
      const sent = await sendDocument(entity, doc, replyTo?.id);
      setReplyTo(null);
      addSent(sent);
    });
  const sendV = (blob, secs) =>
    guard(async () => {
      const sent = await sendVoice(entity, blob, secs, replyTo?.id);
      setReplyTo(null);
      addSent(sent);
    });
  const sendVN = (vn) =>
    guard(async () => {
      const sent = await sendVideoNote(entity, vn, replyTo?.id);
      setReplyTo(null);
      addSent(sent);
    });
  const sendP = (question, choices, multiple) => guard(async () => {
    const sent = await sendPoll(entity, question, choices, multiple, replyTo?.id);
    setReplyTo(null);
    addSent(sent);
  });
  const sendL = ({ latitude, longitude }) => guard(async () => {
    const sent = await sendLocation(entity, latitude, longitude, replyTo?.id);
    setReplyTo(null);
    addSent(sent);
  });
  const sendC = (contact) => guard(async () => {
    const sent = await sendContact(entity, contact, replyTo?.id);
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
  let sub = dialog.isChannel ? "Canal" : dialog.isGroup ? "Groupe" : "";
  if (entity.className === "User") sub = entity.bot ? "bot" : statusText(userStatus);
  const online = entity.className === "User" && userStatus?.className === "UserStatusOnline";

  const canWrite = !(dialog.isChannel && !dialog.isGroup && !entity.creator && !entity.adminRights);
  // Canal ou groupe public ouvert depuis la recherche ou une promotion, sans en être membre : bouton « Rejoindre »
  const needsJoin = !joined && entity.className === "Channel" && entity.left === true;

  async function doJoin() {
    await guard(async () => {
      await joinChannel(entity);
      setJoined(true);
    });
  }

  // Messages regroupés par jour (séparateurs de date collants)
  const groups = useMemo(() => {
    const out = [];
    for (const m of messages) {
      const day = new Date(m.date * 1000).toDateString();
      const last = out[out.length - 1];
      if (last && last.day === day) last.items.push(m);
      else out.push({ day, date: m.date, items: [m] });
    }
    return out;
  }, [messages]);

  return (
    <div className="chat-layout">
      <section className="chat">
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
          {callsSupported() && entity.className === "User" && !entity.bot && !entity.self && (
            <>
              <button className="icon-btn" onClick={() => startCall(entity, true)} aria-label="Appel vidéo">
                📹
              </button>
              <button className="icon-btn" onClick={() => startCall(entity)} aria-label="Appeler">
                📞
              </button>
            </>
          )}
          <button className="icon-btn" onClick={() => setPanel(panel === "search" ? null : "search")} aria-label="Rechercher">
            🔍
          </button>
          <button className="icon-btn" onClick={() => setPanel(panel === "profile" ? null : "profile")} aria-label="Infos">
            ⓘ
          </button>
        </header>

        {entity.bot && <SponsoredCard entity={entity} variant="bot" />}

        <div className="messages" ref={scrollRef} onScroll={onScroll}>
          {loadingOlder && <p className="muted pad center">Chargement…</p>}
          {noMore && !loading && <p className="muted pad center small">Début de la discussion</p>}
          {loading && <p className="muted pad center">Chargement…</p>}
          {groups.map((g) => (
            <div className="day-group" key={g.day}>
              <div className="date-sep">
                <span>{dayLabel(g.date)}</span>
              </div>
              {g.items.map((m) => (
                <React.Fragment key={m.id}>
                  {m.id === unreadFrom && (
                    <div className="unread-sep" id="unread-sep">
                      <span>{dialog.unread > 0 ? `${dialog.unread} message${dialog.unread > 1 ? "s" : ""} non lu${dialog.unread > 1 ? "s" : ""}` : "Messages non lus"}</span>
                    </div>
                  )}
                  <Message
                    message={m}
                    entity={entity}
                    showSender={dialog.isGroup}
                    highlight={flash === m.id}
                    handlers={handlers}
                  />
                </React.Fragment>
              ))}
            </div>
          ))}
          {detached && <p className="muted pad center small">Chargement des messages suivants…</p>}
          {/* Messages sponsorisés officiels de Telegram : obligatoires dans les canaux (conditions de l'API) */}
          {dialog.isBroadcast && !loading && <SponsoredCard entity={entity} variant="channel" />}
          <div ref={bottomRef} />
        </div>

        {!atBottom && !loading && (
          <button className="down-btn" onClick={goBottom} aria-label="Aller aux derniers messages">
            ↓{downCount > 0 && <span className="down-badge">{downCount > 99 ? "99+" : downCount}</span>}
          </button>
        )}
        {note && <div className="note bar">{note}</div>}
        {error && <div className="error bar">{error}</div>}

        {needsJoin ? (
          <div className="composer join-bar">
            <button className="primary" onClick={doJoin} disabled={busy}>
              {busy ? "…" : dialog.isGroup ? "Rejoindre le groupe" : "Rejoindre le canal"}
            </button>
          </div>
        ) : canWrite ? (
          <Composer
            draftKey={dialog.id}
            entity={entity}
            onSendDoc={sendD}
            replyTo={replyTo}
            editing={editing}
            busy={busy}
            onCancel={() => {
              setReplyTo(null);
              setEditing(null);
            }}
            onSendText={sendT}
            onSendFile={sendF}
            onSendVoice={sendV}
            onSendVideoNote={sendVN}
            onSendPoll={sendP}
            onSendLocation={sendL}
            onSendContact={sendC}
            onEdit={doEdit}
          />
        ) : (
          <div className="composer readonly">Vous ne pouvez pas écrire dans ce canal.</div>
        )}
      </section>

      {panel === "profile" && (
        <React.Suspense fallback={<aside className="panel"><p className="muted pad">Chargement…</p></aside>}>
          <ProfilePanel
            dialog={dialog}
            onClose={() => setPanel(null)}
            onOpenImage={setLightbox}
            onOpenEntity={onOpenEntity}
            onLeave={(forAll) => onAction?.("leave", dialog, forAll)}
          />
        </React.Suspense>
      )}
      {panel === "search" && (
        <SearchPanel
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
