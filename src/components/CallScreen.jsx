import React, { useEffect, useState } from "react";
import Avatar from "./Avatar.jsx";
import { emit } from "../bus.js";
import { acceptCall, getCallState, hangup, setMinimized, subscribeCall, switchCamera, toggleCamera, toggleMute, toggleSpeaker } from "../calls.js";

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// Écran d'appel : plein écran, ou réduit en barre en haut pour utiliser le reste de l'application
export default function CallScreen() {
  const [st, setSt] = useState(getCallState());
  const [now, setNow] = useState(Date.now());
  useEffect(() => subscribeCall(setSt), []);
  useEffect(() => {
    if (st.phase !== "active") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [st.phase]);

  if (!st || st.phase === "idle") return null;
  const incoming = st.phase === "incoming";
  const ended = st.phase === "ended";
  const text = st.phase === "active" ? mmss(Math.max(0, Math.round((now - st.startedAt) / 1000))) : st.text;

  if (st.minimized && !incoming && !ended) {
    return (
      <div className="call-bar" onClick={() => setMinimized(false)} role="button">
        <span className="call-bar-dot" />
        <span className="grow">
          Appel · {st.peer?.name} · {text}
        </span>
        <span className="call-bar-end">Toucher pour revenir</span>
      </div>
    );
  }

  return (
    <div className={"call-screen" + (st.camOn || st.remoteVideo ? " video" : "")} role="dialog" aria-label="Appel">
      {!incoming && !ended && (
        <button className="call-min" onClick={() => setMinimized(true)} aria-label="Réduire">
          ⌄
        </button>
      )}
      <div className="call-top">
        <Avatar entity={st.peer?.entity} title={st.peer?.name} size={120} />
        <h2>{st.peer?.name}</h2>
        <p className="call-status">{text}</p>
        {st.notice && <p className="call-notice">{st.notice}</p>}
        {st.phase === "active" && st.emojis && (
          <p className="call-emojis" title="Comparez ces 4 emojis avec ceux de votre contact : s'ils sont identiques, l'appel est bien chiffré de bout en bout.">
            {st.emojis}
          </p>
        )}
      </div>
      {incoming ? (
        <div className="call-actions">
          <button className="call-btn red" onClick={() => hangup("Appel refusé.")} aria-label="Refuser">
            ✕
          </button>
          <button className="call-btn green" onClick={acceptCall} aria-label="Répondre">
            📞
          </button>
        </div>
      ) : ended ? null : (
        <div className="call-panel">
          <div className="call-row">
            <button className={"call-opt" + (st.speaker ? " on" : "")} onClick={toggleSpeaker}>
              <span className="ico">🔊</span>
              <small>Haut-parleur</small>
            </button>
            <button className={"call-opt" + (st.muted ? " on" : "")} onClick={toggleMute}>
              <span className="ico">{st.muted ? "🔇" : "🎤"}</span>
              <small>{st.muted ? "Micro coupé" : "Micro"}</small>
            </button>
            <button
              className="call-opt"
              onClick={() => {
                setMinimized(true);
                emit("openChat", String(st.peer?.entity?.id ?? ""));
              }}
            >
              <span className="ico">💬</span>
              <small>Message</small>
            </button>
            <button className={"call-opt" + (st.camOn ? " on" : "")} onClick={() => toggleCamera()}>
              <span className="ico">{st.camOn ? "📷" : "📹"}</span>
              <small>{st.camOn ? "Caméra active" : "Caméra"}</small>
            </button>
            {st.camOn && (
              <button className="call-opt" onClick={switchCamera}>
                <span className="ico">🔄</span>
                <small>Retourner</small>
              </button>
            )}
          </div>
          <button className="call-btn red big" onClick={() => hangup()} aria-label="Raccrocher">
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
