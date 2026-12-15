import React, { useEffect, useState } from "react";
import { configOk, isAuthorized, logout } from "./telegram.js";
import Login from "./components/Login.jsx";
import Messenger from "./components/Messenger.jsx";

function readTheme() {
  try {
    return localStorage.getItem("fanogram.theme") || "auto";
  } catch {
    return "auto";
  }
}

const FONT_PX = { small: "14px", normal: "16px", large: "18px" };

function readFont() {
  try {
    return localStorage.getItem("fanogram.fs") || "normal";
  } catch {
    return "normal";
  }
}

export default function App() {
  const [state, setState] = useState("loading"); // loading | login | app | config
  const [theme, setTheme] = useState(readTheme);
  const [fontSize, setFontSize] = useState(readFont);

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
      fontSize={fontSize}
      onFontSize={setFontSize}
      onLogout={async () => {
        await logout();
        setState("login");
      }}
    />
  );
}
