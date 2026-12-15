import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  archiveDialog,
  createFolder,
  getDialogs,
  getFolders,
  leaveDialog,
  markRead,
  markUnread,
  muteDialog,
  pinDialog,
  resolveUsername,
  setChatInFolder,
  getMe,
  onDeletedMessages,
  onEditedMessage,
  onNewMessage,
  onPresence,
  previewOf,
} from "../telegram.js";
import { emit } from "../bus.js";
import { humanError } from "../utils.js";
import Sidebar from "./Sidebar.jsx";
import ChatView from "./ChatView.jsx";

export default function Messenger({ onLogout, theme, onTheme }) {
  const [me, setMe] = useState(null);
  const [dialogs, setDialogs] = useState([]);
  const [active, setActive] = useState(null);
  const [folders, setFolders] = useState([]);
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(true);
  const [presence, setPresence] = useState({ typing: {}, statuses: {} });
  const activeRef = useRef(null);
  const typingTimers = useRef({});

  activeRef.current = active;
  const dialogsRef = useRef([]);
  dialogsRef.current = dialogs;

  const refresh = useCallback(async () => {
    try {
      setDialogs(await getDialogs(100));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFolders = useCallback(async () => {
    try {
      setFolders(await getFolders());
    } catch {
      setFolders([]); // pas de dossiers : on continue sans
    }
  }, []);

  const flash = useCallback((t) => {
    setToast(t);
    setTimeout(() => setToast((x) => (x === t ? "" : x)), 3500);
  }, []);

  // Quand on revient sur l'onglet, on resynchronise la liste (épingles, archives… faites ailleurs)
  useEffect(() => {
    let last = Date.now();
    const onVis = () => {
      if (document.hidden) return;
      if (Date.now() - last > 60000) {
        last = Date.now();
        refresh();
        loadFolders();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [refresh, loadFolders]);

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
        const mutedNow = dialogsRef.current.find((x) => x.id === chatId)?.muted;
        if (!msg.out && !mutedNow && document.hidden && "Notification" in window && Notification.permission === "granted") {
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
  }, [refresh, loadFolders]);

  const open = (d) => {
    setActive(d);
    setDialogs((prev) => prev.map((x) => (x.id === d.id ? { ...x, unread: 0, unreadMark: false } : x)));
    if (d.unreadMark) markUnread(d.entity, false).catch(() => {});
  };

  // Ouvrir quelqu'un trouvé par la recherche / les contacts (même s'il n'est pas encore dans la liste)
  const openPeer = (peer) => {
    const existing = dialogs.find((x) => x.id === peer.id);
    open(existing || peer);
  };

  const openUsername = async (name) => {
    try {
      openPeer(await resolveUsername(name));
    } catch (e) {
      flash(humanError(e));
    }
  };

  // Actions du menu d'une discussion : on met l'écran à jour tout de suite, puis Telegram
  const onAction = async (type, d, arg) => {
    const upd = (patch) => setDialogs((prev) => prev.map((x) => (x.id === d.id ? { ...x, ...patch } : x)));
    try {
      if (type === "pin") {
        upd({ pinned: arg });
        await pinDialog(d.entity, arg);
        await refresh();
      } else if (type === "mute") {
        upd({ muted: arg !== 0 });
        await muteDialog(d.entity, arg);
        flash(arg === 0 ? "Notifications réactivées" : "Discussion en sourdine");
      } else if (type === "read") {
        upd({ unread: 0, unreadMark: false });
        await markRead(d.entity);
        await markUnread(d.entity, false);
      } else if (type === "unread") {
        upd({ unreadMark: true });
        await markUnread(d.entity, true);
      } else if (type === "archive") {
        upd({ archived: arg });
        await archiveDialog(d.entity, arg);
        flash(arg ? "Discussion archivée" : "Discussion désarchivée");
      } else if (type === "leave") {
        await leaveDialog(d.entity, { deleteForAll: arg });
        setDialogs((prev) => prev.filter((x) => x.id !== d.id));
        if (activeRef.current?.id === d.id) setActive(null);
        flash(d.isUser ? "Discussion supprimée" : "Vous avez quitté la discussion");
      } else if (type === "folder") {
        await setChatInFolder(arg.folder, d.entity, arg.inside);
        await loadFolders();
        flash(arg.inside ? `Ajoutée au dossier « ${arg.folder.title} »` : `Retirée du dossier « ${arg.folder.title} »`);
      } else if (type === "newFolder") {
        await createFolder(arg, d.entity);
        await loadFolders();
        flash(`Dossier « ${arg} » créé`);
      }
    } catch (e) {
      flash(humanError(e));
      refresh(); // on revient à l'état réel de Telegram
    }
  };

  return (
    <div className={`messenger ${active ? "chat-open" : ""}`}>
      <Sidebar
        me={me}
        dialogs={dialogs}
        folders={folders}
        loading={loading}
        activeId={active?.id}
        presence={presence}
        theme={theme}
        onTheme={onTheme}
        onOpen={open}
        onOpenPeer={openPeer}
        onAction={onAction}
        onLogout={onLogout}
      />
      <main className="main">
        {active ? (
          <ChatView
            key={active.id}
            dialog={active}
            dialogs={dialogs}
            presence={presence}
            onMention={openUsername}
            onBack={() => setActive(null)}
          />
        ) : (
          <div className="empty">
            <img src="/icon.svg" alt="" className="logo" />
            <p>Sélectionnez une discussion pour commencer</p>
          </div>
        )}
      </main>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
