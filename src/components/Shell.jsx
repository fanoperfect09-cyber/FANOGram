import React, { useMemo, useState } from "react";
import TopBar from "./TopBar.jsx";
import BottomNav from "./BottomNav.jsx";
import StoriesRow from "./StoriesRow.jsx";
import StoryViewer from "./StoryViewer.jsx";
import StoryPost from "./StoryPost.jsx";
import Sidebar from "./Sidebar.jsx";
import NewsTab from "./NewsTab.jsx";
import SettingsTab from "./SettingsTab.jsx";
import ProfileTab from "./ProfileTab.jsx";
import ContactsPanel from "./ContactsPanel.jsx";
import NewChatModal from "./NewChatModal.jsx";
import { Icon } from "./Icons.jsx";
import { unreadOf } from "../folders.js";
import { markAllRead } from "../telegram.js";

const THEME_ORDER = ["auto", "light", "dark"];

// Colonne de gauche : barre du haut (FANOGram, recherche, ⋮), contenu de l'onglet, barre du bas
export default function Shell(props) {
  const {
    me,
    dialogs,
    tab,
    setTab,
    stories,
    storiesLoading,
    reloadStories,
    theme,
    onTheme,
    fontSize,
    onFontSize,
    onLogout,
    onOpen,
    onOpenEntity,
    onChatCreated,
    onRefreshMe,
    onRefreshDialogs,
    onToast,
  } = props;

  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const [chatView, setChatView] = useState("main"); // main | archive
  const [sub, setSub] = useState(null); // null | "contacts"
  const [newKind, setNewKind] = useState(null); // null | "group" | "channel"
  const [storyStart, setStoryStart] = useState(null);
  const [postFile, setPostFile] = useState(null);

  const goTab = (k) => {
    setSub(null);
    setTab(k);
  };

  function toggleSearch() {
    if (tab !== "chats" || sub) {
      goTab("chats");
      setSearchOpen(true);
      return;
    }
    setSearchOpen((v) => {
      if (v) setQ("");
      return !v;
    });
  }

  async function invite() {
    const data = { title: "FANOGram", text: "Rejoins-moi sur FANOGram !", url: window.location.origin };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(data.url);
        onToast("Lien copié");
      }
    } catch {}
  }

  async function menuAction(k) {
    switch (k) {
      case "group":
      case "channel":
        setNewKind(k);
        break;
      case "contacts":
        setSub("contacts");
        break;
      case "saved":
        if (me) onOpenEntity(me);
        break;
      case "archive":
        goTab("chats");
        setChatView("archive");
        break;
      case "readall":
        await markAllRead(dialogs);
        onRefreshDialogs();
        onToast("Toutes les discussions sont lues");
        break;
      case "calls":
        onToast("Les appels arrivent avec l'application mobile.");
        break;
      case "settings":
        goTab("settings");
        break;
      case "theme":
        onTheme(THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length]);
        break;
      case "invite":
        invite();
        break;
      case "logout":
        onLogout();
        break;
      default:
    }
  }

  const badges = useMemo(
    () => ({
      chats: unreadOf(dialogs),
      news: stories.filter((g) => !g.mine && g.unread).length,
      settings: 0,
      profile: 0,
    }),
    [dialogs, stories]
  );

  let content;
  if (sub === "contacts") {
    content = (
      <ContactsPanel
        onBack={() => setSub(null)}
        onOpen={(u) => {
          setSub(null);
          onOpenEntity(u);
        }}
        onNew={setNewKind}
      />
    );
  } else if (tab === "news") {
    content = (
      <NewsTab
        me={me}
        groups={stories}
        loading={storiesLoading}
        dialogs={dialogs}
        onOpenStory={setStoryStart}
        onPickFile={setPostFile}
        onOpenDialog={onOpen}
      />
    );
  } else if (tab === "settings") {
    content = (
      <SettingsTab
        me={me}
        theme={theme}
        onTheme={onTheme}
        fontSize={fontSize}
        onFontSize={onFontSize}
        onProfile={() => goTab("profile")}
        onLogout={onLogout}
        onInvite={invite}
      />
    );
  } else if (tab === "profile") {
    content = (
      <ProfileTab
        me={me}
        onUpdated={onRefreshMe}
        onOpenSaved={() => me && onOpenEntity(me)}
        onOpenNews={() => goTab("news")}
        onSettings={() => goTab("settings")}
      />
    );
  } else {
    content = (
      <>
        {searchOpen && (
          <div className="searchbar">
            <Icon name="search" size={18} />
            <input autoFocus placeholder="Rechercher des discussions, des personnes, des canaux" value={q} onChange={(e) => setQ(e.target.value)} />
            <button
              className="icon-btn"
              onClick={() => {
                setQ("");
                setSearchOpen(false);
              }}
              aria-label="Fermer la recherche"
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        )}
        {!searchOpen && chatView === "main" && (
          <StoriesRow me={me} groups={stories} onOpen={setStoryStart} onAdd={() => setTab("news")} />
        )}
        <Sidebar
          dialogs={dialogs}
          loading={props.loading}
          activeId={props.activeId}
          presence={props.presence}
          onOpen={onOpen}
          folders={props.folders}
          archived={props.archived}
          onLoadArchive={props.onLoadArchive}
          onAction={props.onAction}
          q={q}
          view={chatView}
          onViewChange={setChatView}
          onOpenEntity={onOpenEntity}
        />
      </>
    );
  }

  return (
    <aside className="sidebar">
      <TopBar searchActive={searchOpen && tab === "chats"} onSearch={toggleSearch} onAction={menuAction} />
      <div className="sidebar-body">{content}</div>
      <BottomNav tab={sub ? "" : tab} onTab={goTab} badges={badges} />

      {storyStart !== null && stories[storyStart] && (
        <StoryViewer groups={stories} start={storyStart} onClose={() => setStoryStart(null)} onChanged={reloadStories} />
      )}
      {postFile && (
        <StoryPost
          file={postFile}
          onClose={() => setPostFile(null)}
          onPosted={() => {
            setPostFile(null);
            reloadStories();
            onToast("Statut publié");
          }}
        />
      )}
      {newKind && (
        <NewChatModal
          kind={newKind}
          onClose={() => setNewKind(null)}
          onCreated={(id) => {
            setNewKind(null);
            setSub(null);
            onChatCreated(id);
          }}
        />
      )}
    </aside>
  );
}
