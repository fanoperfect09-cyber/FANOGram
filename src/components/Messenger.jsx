import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  getDialogs,
  getFolders,
  getMe,
  onDeletedMessages,
  onEditedMessage,
  onNewMessage,
  onPresence,
  previewOf,
  setArchived,
  setMuted,
  setPinned,
} from "../telegram.js";
import { emit } from "../bus.js";
import { humanError } from "../utils.js";
import Sidebar from "./Sidebar.jsx";
import ChatView from "./ChatView.jsx";

export default function Messenger({ onLogout, theme, onTheme }) {
  const [me, setMe] = useState(null);
  const [dialogs, setDialogs] = useState([]);
  const [active, setActive] = useState(null);
  const [loading, setLoading] = useState(true);
  const [presence, setPresence] = useState({ typing: {}, statuses: {} });
  const [folders, setFolders] = useState([]);
  const [archived, setArchivedList] = useState(null); // null = pas encore chargé
  const [toast, setToast] = useState("");
  const activeRef = useRef(null);
  const typingTimers = useRef({});
  const archivedLoaded = useRef(false);

  activeRef.current = active;

  const refresh = useCallback(async () => {
    try {
      setDialogs(await getDialogs(150));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFolders = useCallback(() => {
    getFolders().then(setFolders).catch(() => {});
  }, []);

  const loadArchive = useCallback(async () => {
    archivedLoaded.current = true;
    try {
      setArchivedList(await getDialogs(100, 1));
    } catch {
      setArchivedList([]);
    }
  }, []);

  function showToast(t) {
    setToast(t);
    setTimeout(() => setToast(""), 3000);
  }

  // Actions du menu d'une discussion : pin | mute | archive
  const onAction = useCallback(
    async (d, action) => {
      try {
        if (action === "pin") await setPinned(d.entity, !d.pinned);
        if (action === "mute") await setMuted(d.entity, !d.muted);
        if (action === "archive") {
          const toArchive = !d.archivedNow;
          await setArchived(d.entity, toArchive);
          if (toArchive && activeRef.current?.id === d.id) setActive(null);
          showToast(toArchive ? "Discussion archivée" : "Discussion désarchivée");
        }
      } catch (e) {
        showToast(humanError(e));
      }
      await refresh();
      if (archivedLoaded.current) await loadArchive();
    },
    [refresh, loadArchive]
  );

  useEffect(() => {
    getMe().then(setMe).catch(() => {});
    refresh();
    loadFolders();
    const offs = [];
    let dead = false;
    const add = (p) => p.then((off) => (dead ? off() : offs.push(off)));

    add(
      onNewMessage((msg) => {
        const chatId = String(msg.chatId);
        emit("new", msg);
        setDialogs((prev) => {
          const idx = prev.findIndex((d) => d.id === chatId);
          if (idx === -1) {
            refresh();
            return prev;
          }
          const d = prev[idx];
          const isOpen = activeRef.current?.id === chatId && !document.hidden;
          const updated = {
            ...d,
            preview: previewOf(msg),
            date: msg.date,
            unread: msg.out || isOpen ? d.unread : d.unread + 1,
          };
          const rest = prev.filter((_, i) => i !== idx);
          if (d.pinned) return [updated, ...rest];
          const firstUnpinned = rest.findIndex((x) => !x.pinned);
          const at = firstUnpinned === -1 ? rest.length : firstUnpinned;
          return [...rest.slice(0, at), updated, ...rest.slice(at)];
        });
        // Fin de "écrit…" dès que le message arrive
        setPresence((p) => ({ ...p, typing: { ...p.typing, [chatId]: false } }));
        if (!msg.out && document.hidden && "Notification" in window && Notification.permission === "granted") {
          new Notification(msg.sender?.firstName || msg.sender?.title || "FANOGram", { body: previewOf(msg) });
        }
      })
    );

    add(
      onEditedMessage((msg) => {
        emit("edit", msg);
        const chatId = String(msg.chatId);
        setDialogs((prev) => prev.map((d) => (d.id === chatId && d.date === msg.date ? { ...d, preview: previewOf(msg) } : d)));
      })
    );

    add(onDeletedMessages((payload) => emit("delete", payload)));

    add(
      onPresence((ev) => {
        if (ev.type === "status") {
          setPresence((p) => ({ ...p, statuses: { ...p.statuses, [ev.userId]: ev.status } }));
        } else if (ev.type === "folders") {
          loadFolders();
          refresh();
          if (archivedLoaded.current) loadArchive();
        } else if (ev.type === "typing") {
          clearTimeout(typingTimers.current[ev.chatId]);
          setPresence((p) => ({ ...p, typing: { ...p.typing, [ev.chatId]: ev.on } }));
          if (ev.on) {
            typingTimers.current[ev.chatId] = setTimeout(
              () => setPresence((p) => ({ ...p, typing: { ...p.typing, [ev.chatId]: false } })),
              6000
            );
          }
        }
      })
    );

    if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
    return () => {
      dead = true;
      offs.forEach((o) => o());
    };
  }, [refresh, loadFolders, loadArchive]);

  const open = (d) => {
    setActive(d);
    setDialogs((prev) => prev.map((x) => (x.id === d.id ? { ...x, unread: 0 } : x)));
  };

  return (
    <div className={`messenger ${active ? "chat-open" : ""}`}>
      <Sidebar
        me={me}
        dialogs={dialogs}
        loading={loading}
        activeId={active?.id}
        presence={presence}
        theme={theme}
        onTheme={onTheme}
        onOpen={open}
        onLogout={onLogout}
        folders={folders}
        archived={archived}
        onLoadArchive={loadArchive}
        onAction={onAction}
      />
      {toast && <div className="toast">{toast}</div>}
      <main className="main">
        {active ? (
          <ChatView
            key={active.id}
            dialog={active}
            dialogs={dialogs}
            presence={presence}
            onBack={() => setActive(null)}
          />
        ) : (
          <div className="empty">
            <img src="/icon.svg" alt="" className="logo" />
            <p>Sélectionnez une discussion pour commencer</p>
          </div>
        )}
      </main>
    </div>
  );
}
