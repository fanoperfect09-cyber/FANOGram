import React, { useEffect, useRef, useState } from "react";
import { openCamera, recordSquare, videoNoteIsMp4 } from "../videonote.js";

const MAX = 60; // secondes (limite de Telegram pour les messages vidéo ronds)

// Fenêtre d'enregistrement d'un message vidéo rond
export default function VideoNoteRecorder({ onClose, onSend }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recRef = useRef(null);
  const [facing, setFacing] = useState("user");
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(null); // null = pas d'enregistrement
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        const s = await openCamera(facing);
        if (!alive) return s.getTracks().forEach((t) => t.stop());
        streamRef.current = s;
        const v = videoRef.current;
        v.srcObject = s;
        v.muted = true;
        await v.play().catch(() => {});
      } catch {
        setError("Caméra inaccessible. Autorisez la caméra et le micro, puis réessayez.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [facing]);

  useEffect(
    () => () => {
      recRef.current?.cancel();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    []
  );

  useEffect(() => {
    if (seconds === null) return;
    const id = setInterval(() => setSeconds((s) => (s === null ? s : s + 1)), 1000);
    return () => clearInterval(id);
  }, [seconds === null]);

  useEffect(() => {
    if (seconds !== null && seconds >= MAX) finish();
  }, [seconds]);

  function start() {
    try {
      recRef.current = recordSquare(streamRef.current, videoRef.current);
      setSeconds(0);
    } catch {
      setError("Votre appareil ne peut pas enregistrer de message vidéo.");
    }
  }

  async function finish() {
    const r = recRef.current;
    if (!r || busy) return;
    recRef.current = null;
    setBusy(true);
    const out = await r.stop();
    setSeconds(null);
    if (out.seconds < 1) {
      setBusy(false);
      return;
    }
    try {
      await onSend(out);
    } finally {
      onClose();
    }
  }

  return (
    <div className="feature-overlay" onClick={onClose}>
      <div className="feature-modal vn-modal" onClick={(e) => e.stopPropagation()}>
        <div className="feature-head">
          <b>Message vidéo</b>
          <button type="button" onClick={onClose} aria-label="Fermer">✕</button>
        </div>
        {error ? (
          <p className="error">{error}</p>
        ) : (
          <>
            <div className={"vn-circle" + (seconds !== null ? " rec" : "") + (facing === "user" ? " mirror" : "")}>
              <video ref={videoRef} playsInline muted />
            </div>
            <div className="vn-time">{seconds === null ? "Appuyez sur ● pour filmer (60 s max)" : `● ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`}</div>
            <div className="vn-actions">
              {seconds === null && (
                <button type="button" className="icon-btn" onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))} aria-label="Changer de caméra">
                  🔄
                </button>
              )}
              {seconds === null ? (
                <button type="button" className="vn-btn" onClick={start} aria-label="Enregistrer">●</button>
              ) : (
                <button type="button" className="vn-btn stop" onClick={finish} disabled={busy} aria-label="Arrêter et envoyer">■</button>
              )}
            </div>
            {!videoNoteIsMp4() && (
              <p className="muted small">
                Votre appareil enregistre en WebM : le destinataire peut voir une vidéo normale plutôt qu'une bulle ronde.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
