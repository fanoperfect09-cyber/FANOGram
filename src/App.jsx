import React, { useCallback, useEffect, useRef, useState } from "react";
import { configOk, isAuthorized, logout, resetClient } from "./telegram.js";
import { getAutoLock, isPinEnabled, isUnlocked, wipeParked } from "./security.js";
import { applyAccent, usePrefs } from "./prefs.js";
import { usePremium } from "./premium.js";
import Login from "./components/Login.jsx";
import LockScreen from "./components/LockScreen.jsx";

// Le gros morceau de l'application n'est chargé qu'une fois connecté (démarrage plus rapide)
const Messenger = React.lazy(() => import("./components/Messenger.jsx"));

function readTheme() {
  try {
    return localStorage.getItem("fanogram.theme") || "auto";
  } catch {
    return "auto";
  }
}

const FONT_PX = { small: "14px", normal: "16px", large: "18px", xlarge: "20px" };

function readFont() {
  try {
    return localStorage.getItem("fanogram.fs") || "normal";
  } catch {
    return "normal";
  }
}

const Loading = ({ text = "Chargement…" }) => (
  <div className="center-screen">
    <div className="spinner" />
    <p>{text}</p>
  </div>
);

export default function App() {
  const [state, setState] = useState("loading"); // loading | locked | login | app | config
  const [locked, setLocked] = useState(false); // verrouillage manuel / automatique pendant l'utilisation
  const [theme, setTheme] = useState(readTheme);
  const [fontSize, setFontSize] = useState(readFont);
  const prefs = usePrefs();
  const premium = usePremium();
  const hiddenAt = useRef(0);

  useEffect(() => {
    document.documentElement.style.fontSize = FONT_PX[fontSize] || "16px";
    try {
      localStorage.setItem("fanogram.fs", fontSize);
    } catch {}
  }, [fontSize]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("fanogram.theme", theme);
    } catch {}
  }, [theme]);

  // Couleur d'accentuation (les couleurs autres que le bleu sont réservées à Premium)
  useEffect(() => {
    applyAccent(premium.active ? prefs.accent : "blue");
  }, [prefs.accent, premium.active]);

  const boot = useCallback(() => {
    if (!configOk) {
      setState("config");
      return;
    }
    if (isPinEnabled() && !isUnlocked()) {
      setState("locked");
      return;
    }
    setState("loading");
    isAuthorized()
      .then((ok) => setState(ok ? "app" : "login"))
      .catch(() => setState("login"));
  }, []);

  useEffect(boot, [boot]);

  // Verrouillage automatique : quand l'application reste en arrière-plan plus longtemps que le délai choisi
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) {
        hiddenAt.current = Date.now();
        return;
      }
      const minutes = getAutoLock();
      if (isPinEnabled() && minutes > 0 && hiddenAt.current && Date.now() - hiddenAt.current > minutes * 60000) {
        setLocked(true);
      }
      hiddenAt.current = 0;
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const lockNow = useCallback(() => {
    if (isPinEnabled()) setLocked(true);
  }, []);

  if (state === "loading") return <Loading text="Connexion à Telegram…" />;

  const forgot = async () => {
    wipeParked();
    await resetClient();
    setLocked(false);
    setState("login");
  };

  if (state === "locked") return <LockScreen onUnlocked={boot} onForgot={forgot} />;

  if (state === "config")
    return (
      <div className="center-screen">
        <div className="card">
          <h1>FANOGram</h1>
          <p>
            Configuration manquante. Ajoutez les variables <code>VITE_TG_API_ID</code> et{" "}
            <code>VITE_TG_API_HASH</code> (obtenues sur my.telegram.org), puis redéployez.
          </p>
        </div>
      </div>
    );

  if (state === "login") return <Login onDone={() => setState("app")} />;

  return (
    <>
      <React.Suspense fallback={<Loading />}>
        <Messenger
          theme={theme}
          onTheme={setTheme}
          fontSize={fontSize}
          onFontSize={setFontSize}
          onLock={lockNow}
          onLogout={async () => {
            const r = await logout();
            if (r === "switched") window.location.reload();
            else setState("login");
          }}
        />
      </React.Suspense>
      {locked && (
        <div className="lock-cover">
          <LockScreen
            onUnlocked={() => setLocked(false)}
            onForgot={forgot}
          />
        </div>
      )}
    </>
  );
}
