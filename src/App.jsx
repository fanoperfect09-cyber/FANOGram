import React, { useEffect, useState } from "react";
import { configOk, isAuthorized, logout } from "./telegram.js";
import Login from "./components/Login.jsx";
import Messenger from "./components/Messenger.jsx";
import PwaBanner from "./components/PwaBanner.jsx";

function readTheme() {
  try {
    return localStorage.getItem("fanogram.theme") || "auto";
  } catch {
    return "auto";
  }
}

export default function App() {
  return (
    <>
      <AppInner />
      <PwaBanner />
    </>
  );
}

function AppInner() {
  const [state, setState] = useState("loading"); // loading | login | app | config
  const [theme, setTheme] = useState(readTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("fanogram.theme", theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    if (!configOk) {
      setState("config");
      return;
    }
    isAuthorized()
      .then((ok) => setState(ok ? "app" : "login"))
      .catch(() => setState("login"));
  }, []);

  if (state === "loading")
    return (
      <div className="center-screen">
        <div className="spinner" />
        <p>Connexion à Telegram…</p>
      </div>
    );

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
    <Messenger
      theme={theme}
      onTheme={setTheme}
      onLogout={async () => {
        await logout();
        setState("login");
      }}
    />
  );
}
