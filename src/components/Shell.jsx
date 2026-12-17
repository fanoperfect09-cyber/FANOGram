import React, { useMemo, useState } from "react";
import TopBar from "./TopBar.jsx";
import BottomNav from "./BottomNav.jsx";
import StoriesRow from "./StoriesRow.jsx";
import Sidebar from "./Sidebar.jsx";
import NewsTab from "./NewsTab.jsx";
import ContactsPanel from "./ContactsPanel.jsx";
import PromoSection from "./PromoSection.jsx";
import { Icon } from "./Icons.jsx";
import { unreadOf } from "../folders.js";
import { markAllRead } from "../telegram.js";

// Écrans chargés seulement quand on les ouvre (démarrage plus rapide)
const StoryViewer = React.lazy(() => import("./StoryViewer.jsx"));
const StoryPost = React.lazy(() => import("./StoryPost.jsx"));
const SettingsTab = React.lazy(() => import("./SettingsTab.jsx"));
const ProfileTab = React.lazy(() => import("./ProfileTab.jsx"));
const NewChatModal = React.lazy(() => import("./NewChatModal.jsx"));
const PremiumPage = React.lazy(() => import("./PremiumPage.jsx"));
const AdsPage = React.lazy(() => import("./AdsPage.jsx"));
const AccountsModal = React.lazy(() => import("./AccountsModal.jsx"));

const Wait = () => <p className="muted pad center">Chargement…</p>;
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
    onLock,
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
  const [sub, setSub] = useState(null); // null | "contacts" | "premium"
  const [newKind, setNewKind] = useState(null); // null | "group" | "channel"
  const [storyStart, setStoryStart] = useState(null);
  const [postFile, setPostFile] = useState(null);
  const [accountsOpen, setAccountsOpen] = useState(false);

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
      case "premium":
        setSub("premium");
        break;
      case "news":
        goTab("news");
        break;
      case "profile":
        goTab("profile");
        break;
      case "accounts":
        setAccountsOpen(true);
        break;
      case "promo":
        goTab("promo");
        break;
      case "lock":
        if (onLock) onLock();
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
      promo: 0,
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
  } else if (sub === "premium") {
    content = <PremiumPage me={me} onBack={() => setSub(null)} onToast={onToast} />;
  } else if (tab === "promo") {
    content = <AdsPage me={me} dialogs={dialogs} onToast={onToast} />;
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
        onOpenEntity={onOpenEntity}
        onToast={onToast}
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
        onLock={onLock}
        onPremium={() => setSub("premium")}
        onAccounts={() => setAccountsOpen(true)}
        onToast={onToast}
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
        onPremium={() => setSub("premium")}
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
          onNewChat={() => setSub("contacts")}
          banner={<PromoSection compact onOpenEntity={onOpenEntity} onToast={onToast} />}
        />
      </>
    );
  }

  return (
    <aside className="sidebar">
      <TopBar
        me={me}
        tab={tab}
        sub={sub}
        searchActive={searchOpen && tab === "chats"}
        onSearch={toggleSearch}
        onAction={menuAction}
        onBackToChats={() => goTab("chats")}
      />
      <div className="sidebar-body">
        <React.Suspense fallback={<Wait />}>{content}</React.Suspense>
      </div>
      {tab === "chats" && !sub && (
        <button className="fab" onClick={() => setSub("contacts")} aria-label="Nouveau message">
          <Icon name="pencil" size={26} />
        </button>
      )}

      <React.Suspense fallback={null}>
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
        {accountsOpen && me && <AccountsModal me={me} onClose={() => setAccountsOpen(false)} />}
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
      </React.Suspense>
    </aside>
  );
}
