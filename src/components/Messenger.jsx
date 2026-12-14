import React, { useCallback, useEffect, useRef, useState } from "react";
import { getDialogs, getMe, onNewMessage, previewOf } from "../telegram.js";
import Sidebar from "./Sidebar.jsx";
import ChatView from "./ChatView.jsx";

export default function Messenger({ onLogout }) {
  const [me, setMe] = useState(null);
  const [dialogs, setDialogs] = useState([]);
  const [active, setActive] = useState(null);
  const [loading, setLoading] = useState(true);
  const activeRef = useRef(null);
  const [incoming, setIncoming] = useState(null);

  activeRef.current = active;

  const refresh = useCallback(async () => {
    try {
      setDialogs(await getDialogs(80));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    getMe().then(setMe).catch(() => {});
    refresh();
    let unsub;
    onNewMessage((msg) => {
      const chatId = String(msg.chatId);
      if (activeRef.current && activeRef.current.id === chatId) setIncoming(msg);
      // Mise à jour locale de la liste
      setDialogs((prev) => {
        const idx = prev.findIndex((d) => d.id === chatId);
        if (idx === -1) {
          refresh();
          return prev;
        }
        const d = prev[idx];
        const isOpen = activeRef.current?.id === chatId;
        const updated = {
          ...d,
          preview: previewOf(msg),
          date: msg.date,
          unread: msg.out || isOpen ? d.unread : d.unread + 1,
        };
        const rest = prev.filter((_, i) => i !== idx);
        // Les conversations épinglées restent en haut
        const firstUnpinned = rest.findIndex((x) => !x.pinned);
        if (d.pinned) return [updated, ...rest];
        const at = firstUnpinned === -1 ? rest.length : firstUnpinned;
        return [...rest.slice(0, at), updated, ...rest.slice(at)];
      });
      if (!msg.out && document.hidden && "Notification" in window && Notification.permission === "granted") {
        new Notification("FANOGram", { body: previewOf(msg) });
      }
    }).then((u) => (unsub = u));
    if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
    return () => unsub && unsub();
  }, [refresh]);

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
        onOpen={open}
        onLogout={onLogout}
      />
      <main className="main">
        {active ? (
          <ChatView
            key={active.id}
            dialog={active}
            incoming={incoming}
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
