import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  createFolder,
  deleteFolder,
  dialogFromEntity,
  getDialogs,
  getFolders,
  getMe,
  getStories,
  leaveDialog,
  markDialogRead,
  onDeletedMessages,
  onEditedMessage,
  onNewMessage,
  onPresence,
  previewOf,
  renameFolder,
  setArchived,
  setInFolder,
  setMuteFor,
  setPinned,
  setUnreadMark,
} from "../telegram.js";
import { emit, on as onBus } from "../bus.js";
import { humanError } from "../utils.js";
import { idbGet, idbSet } from "../idb.js";
import { getPrefs, shouldNotify } from "../prefs.js";
import { notifyShow } from "../notify.js";
import { callsSupported, initCalls } from "../calls.js";
import CallScreen from "./CallScreen.jsx";
import { refreshPremium } from "../premium.js";
import Shell from "./Shell.jsx";

// Les écrans lourds ne sont chargés que lorsqu'on en a besoin
const ChatView = React.lazy(() => import("./ChatView.jsx"));

const CACHE_KEY = "dialogs-v1";
const INITIAL_LIMIT = 60; // première liste rapide, puis liste complète en arrière-plan
const FULL_LIMIT = 150;

// Version « légère » d'une discussion, enregistrée sur l'appareil pour afficher la liste tout de suite
const light = (d) => ({
  id: d.id,
  title: d.title,
  unread: d.unread,
  pinned: d.pinned,
  date: d.date,
  preview: d.preview,
  isGroup: d.isGroup,
  isChannel: d.isChannel,
  isUser: d.isUser,
  isBot: d.isBot,
  isContact: d.isContact,
  isBroadcast: d.isBroadcast,
  muted: d.muted,
  readInboxMaxId: d.readInboxMaxId,
  topId: d.topId,
});

export default function Messenger({ onLogout, onLock, theme, onTheme, fontSize, onFontSize }) {
  const [me, setMe] = useState(null);
  const [dialogs, setDialogs] = useState([]);
  const [active, setActive] = useState(null);
  const [loading, setLoading] = useState(true);
  const [presence, setPresence] = useState({ typing: {}, statuses: {} });
  const [folders, setFolders] = useState([]);
  const [archived, setArchivedList] = useState(null); // null = pas encore chargé
  const [toast, setToast] = useState("");
  const [tab, setTab] = useState("chats");
  const [stories, setStories] = useState([]);
  const [storiesLoading, setStoriesLoading] = useState(true);
  const activeRef = useRef(null);
  const dialogsRef = useRef([]);
  const typingTimers = useRef({});
  const archivedLoaded = useRef(false);
  const gotFresh = useRef(false);

  activeRef.current = active;
  dialogsRef.current = dialogs;

  const refresh = useCallback(async (limit = FULL_LIMIT) => {
    try {
      const list = await getDialogs(limit);
      gotFresh.current = true;
      setDialogs(list);
      idbSet(CACHE_KEY, list.map(light));
      return list;
    } catch (e) {
      // hors ligne : on garde la liste déjà affichée
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const loadStories = useCallback(() => {
    getStories()
      .then(setStories)
      .catch(() => {})
      .finally(() => setStoriesLoading(false));
  }, []);

  const refreshMe = useCallback(
    () =>
      getMe()
        .then((u) => {
          setMe(u);
          refreshPremium(String(u.id));
        })
        .catch(() => {}),
    []
  );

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

  const showToast = useCallback((t) => {
    setToast(t);
    setTimeout(() => setToast(""), 3000);
  }, []);

  // Actions du menu d'une discussion (type, discussion, argument)
  const onAction = useCallback(
    async (type, d, arg) => {
      if (d?.cached) {
        showToast("Connexion en cours, patientez un instant…");
        return;
      }
      try {
        switch (type) {
          case "pin":
            await setPinned(d.entity, Boolean(arg));
            break;
          case "mute":
            await setMuteFor(d.entity, arg);
            showToast(arg === 0 ? "Notifications réactivées" : "Discussion mise en sourdine");
            break;
          case "read":
            await markDialogRead(d.entity);
            break;
          case "unread":
            await setUnreadMark(d.entity, true);
            break;
          case "archive":
            await setArchived(d.entity, Boolean(arg));
            if (arg && activeRef.current?.id === d.id) setActive(null);
            showToast(arg ? "Discussion archivée" : "Discussion désarchivée");
            break;
          case "folder":
            await setInFolder(arg.folder.id, d.entity, arg.inside);
            loadFolders();
            showToast(arg.inside ? `Ajoutée au dossier « ${arg.folder.title} »` : "Retirée du dossier");
            break;
          case "newFolder":
            await createFolder(arg, d.entity);
            loadFolders();
            showToast(`Dossier « ${arg} » créé`);
            break;
          case "renameFolder": {
            const name = window.prompt("Nouveau nom du dossier (12 lettres max)", d.title);
            if (!name || !name.trim()) return;
            await renameFolder(d.id, name.trim().slice(0, 12));
            loadFolders();
            return;
          }
          case "deleteFolder":
            if (!window.confirm(`Supprimer le dossier « ${d.title} » ? Vos discussions ne sont pas supprimées.`)) return;
            await deleteFolder(d.id);
            loadFolders();
            return;
          case "leave":
            await leaveDialog(d.entity, arg);
            if (activeRef.current?.id === d.id) setActive(null);
            showToast(d.isUser ? "Discussion supprimée" : "Vous avez quitté la discussion");
            break;
          default:
        }
      } catch (e) {
        showToast(humanError(e));
      }
      await refresh();
      if (archivedLoaded.current) await loadArchive();
    },
    [refresh, loadArchive, loadFolders, showToast]
  );

  useEffect(() => {
    initCalls().catch(() => {});
  }, []);

  useEffect(
    () =>
      onBus("openChat", (userId) => {
        const d = dialogsRef.current.find((x) => String(x.id) === String(userId));
        if (d && d.entity) {
          setTab("chats");
          setActive(d);
        }
      }),
    []
  );

  useEffect(() => {
    // Affichage immédiat de la dernière liste connue pendant que la vraie liste se charge
    idbGet(CACHE_KEY).then((saved) => {
      if (Array.isArray(saved) && !gotFresh.current) {
        setDialogs(saved.map((d) => ({ ...d, entity: null, cached: true })));
        setLoading(false);
      }
    });
    refreshMe();
    refresh(INITIAL_LIMIT).then(() => setTimeout(() => refresh(FULL_LIMIT), 2500));
    loadFolders();
    // Les statuts passent après la liste des discussions
    const storiesTimer = setTimeout(loadStories, 1200);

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
          // Dernier message lu : on le garde à jour pour retrouver le premier non-lu à l'ouverture
          let readMax = d.readInboxMaxId;
          if (isOpen || msg.out) readMax = msg.id;
          else if (d.unread === 0) readMax = d.topId || d.readInboxMaxId;
          const updated = {
            ...d,
            preview: previewOf(msg),
            date: msg.date,
            unread: msg.out || isOpen ? d.unread : d.unread + 1,
            readInboxMaxId: readMax,
            topId: msg.id,
          };
          const rest = prev.filter((_, i) => i !== idx);
          if (d.pinned) return [updated, ...rest];
          const firstUnpinned = rest.findIndex((x) => !x.pinned);
          const at = firstUnpinned === -1 ? rest.length : firstUnpinned;
          return [...rest.slice(0, at), updated, ...rest.slice(at)];
        });
        // Fin de "écrit…" dès que le message arrive
        setPresence((p) => ({ ...p, typing: { ...p.typing, [chatId]: false } }));

        // Notification : seulement si l'utilisateur l'a autorisée dans Paramètres → Notifications
        const known = dialogsRef.current.find((d) => d.id === chatId);
        if (!msg.out && document.hidden && shouldNotify(known)) {
          const prefs = getPrefs();
          const who = msg.sender?.firstName || msg.sender?.title || known?.title || "FANOGram";
          notifyShow({ title: who, body: prefs.notifPreview ? previewOf(msg) : "Nouveau message", silent: !prefs.notifSound });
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
        } else if (ev.type === "stories") {
          loadStories();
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

    return () => {
      dead = true;
      clearTimeout(storiesTimer);
      offs.forEach((o) => o());
    };
  }, [refresh, refreshMe, loadFolders, loadArchive, loadStories]);

  const open = (d) => {
    if (d.cached || !d.entity) {
      showToast("Connexion en cours, patientez un instant…");
      return;
    }
    setActive(d);
    setDialogs((prev) =>
      prev.map((x) => (x.id === d.id ? { ...x, unread: 0, unreadMark: false, readInboxMaxId: x.topId || x.readInboxMaxId } : x))
    );
  };

  // Ouvre une discussion à partir d'une entité (contact, résultat de recherche, « Messages enregistrés »)
  const openEntity = (entity) => {
    const stub = dialogFromEntity(entity, entity.self ? "Messages enregistrés" : undefined);
    const existing = dialogs.find((x) => x.id === stub.id);
    setTab("chats");
    open(existing && existing.entity ? { ...existing, title: stub.title } : stub);
  };

  const onChatCreated = async (id) => {
    const list = await refresh();
    const d = list?.find((x) => x.id === id);
    setTab("chats");
    if (d) open(d);
    showToast("Créé avec succès");
  };

  return (
    <div className={`messenger ${active ? "chat-open" : ""}`}>
      {callsSupported() && <CallScreen />}
      <Shell
        me={me}
        dialogs={dialogs}
        loading={loading}
        activeId={active?.id}
        presence={presence}
        theme={theme}
        onTheme={onTheme}
        fontSize={fontSize}
        onFontSize={onFontSize}
        onOpen={open}
        onOpenEntity={openEntity}
        onLogout={onLogout}
        onLock={onLock}
        folders={folders}
        archived={archived}
        onLoadArchive={loadArchive}
        onAction={onAction}
        tab={tab}
        setTab={setTab}
        stories={stories}
        storiesLoading={storiesLoading}
        reloadStories={loadStories}
        onChatCreated={onChatCreated}
        onRefreshMe={refreshMe}
        onRefreshDialogs={refresh}
        onToast={showToast}
      />
      {toast && <div className="toast">{toast}</div>}
      <main className="main">
        {active ? (
          <React.Suspense fallback={<div className="empty"><div className="spinner" /></div>}>
            <ChatView
              key={active.id}
              dialog={active}
              dialogs={dialogs}
              presence={presence}
              onBack={() => setActive(null)}
              onAction={onAction}
              onOpenEntity={openEntity}
            />
          </React.Suspense>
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
