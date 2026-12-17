import React, { useEffect, useRef, useState } from "react";
import { sendCode, signIn, signInWithPassword, signInWithQr, listAccounts, cancelAddAccount } from "../telegram.js";
import { humanError } from "../utils.js";

// Connexion : par numéro de téléphone (code + 2FA) ou par QR code (scanné avec Telegram sur le téléphone)
export default function Login({ onDone }) {
  const [mode, setMode] = useState("phone"); // phone | qr
  const [step, setStep] = useState("phone"); // phone | code | password
  const [phone, setPhone] = useState("+");
  const [hash, setHash] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [hasParked, setHasParked] = useState(false);
  useEffect(() => {
    listAccounts().then((l) => setHasParked(l.length > 0));
  }, []);

  async function run(fn) {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(humanError(e));
    } finally {
      setBusy(false);
    }
  }

  const submitPhone = (e) => {
    e.preventDefault();
    run(async () => {
      const h = await sendCode(phone.replace(/\s/g, ""));
      setHash(h);
      setStep("code");
    });
  };

  const submitCode = (e) => {
    e.preventDefault();
    run(async () => {
      const r = await signIn(phone.replace(/\s/g, ""), hash, code.trim());
      if (r.needPassword) setStep("password");
      else onDone();
    });
  };

  const submitPassword = (e) => {
    e.preventDefault();
    run(async () => {
      await signInWithPassword(password);
      onDone();
    });
  };

  return (
    <div className="center-screen">
      <div className="card">
        <img src="/icon.svg" alt="" className="logo" />
        <h1>FANOGram</h1>
        <p className="muted">Connectez-vous avec votre compte Telegram</p>
        {hasParked && (
          <button
            className="link"
            onClick={async () => {
              if (await cancelAddAccount()) window.location.reload();
            }}
          >
            ← Revenir à mon autre compte
          </button>
        )}

        {step === "phone" && (
          <div className="seg flat login-modes">
            <button type="button" className={mode === "phone" ? "on" : ""} onClick={() => setMode("phone")}>
              Numéro
            </button>
            <button type="button" className={mode === "qr" ? "on" : ""} onClick={() => setMode("qr")}>
              QR code
            </button>
          </div>
        )}

        {mode === "qr" && step === "phone" && <QrLogin onDone={onDone} />}

        {mode === "phone" && step === "phone" && (
          <form onSubmit={submitPhone}>
            <label>Numéro de téléphone</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+228 90 00 00 00"
              autoFocus
            />
            <button disabled={busy || phone.length < 6}>{busy ? "Envoi…" : "Recevoir le code"}</button>
          </form>
        )}

        {step === "code" && (
          <form onSubmit={submitCode}>
            <label>Code reçu dans Telegram ou par SMS</label>
            <input
              inputMode="numeric"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="12345"
              autoFocus
            />
            <button disabled={busy || code.length < 4}>{busy ? "Vérification…" : "Valider"}</button>
            <button type="button" className="link" onClick={() => setStep("phone")}>
              Changer de numéro
            </button>
          </form>
        )}

        {step === "password" && (
          <form onSubmit={submitPassword}>
            <label>Mot de passe de vérification en deux étapes</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
            <button disabled={busy || !password}>{busy ? "Vérification…" : "Se connecter"}</button>
          </form>
        )}

        {error && <p className="error">{error}</p>}

        {/* Mention exigée par les conditions de l'API Telegram */}
        <p className="legal">
          FANOGram est une application <b>non officielle</b> : elle utilise l'API de Telegram et fait partie de l'écosystème
          Telegram. Vos messages restent ceux de votre compte Telegram. FANOGram propose un abonnement Premium et la promotion
          de canaux (publicité), et affiche les messages sponsorisés officiels de Telegram dans les canaux.{" "}
          <a href="/privacy.html" target="_blank" rel="noreferrer noopener">Confidentialité</a> ·{" "}
          <a href="/terms.html" target="_blank" rel="noreferrer noopener">Conditions</a> ·{" "}
          <a href="/about.html" target="_blank" rel="noreferrer noopener">À propos</a>
        </p>
      </div>
    </div>
  );
}

// Affiche un QR code à scanner : Telegram (téléphone) → Paramètres → Appareils → Connecter un appareil
function QrLogin({ onDone }) {
  const [img, setImg] = useState("");
  const [error, setError] = useState("");
  const [needPassword, setNeedPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [attempt, setAttempt] = useState(0);
  const pwResolve = useRef(null);
  const cancelled = useRef(false);

  useEffect(() => {
    cancelled.current = false;
    setError("");
    setImg("");
    (async () => {
      try {
        const QRCode = (await import("qrcode")).default;
        await signInWithQr({
          isCancelled: () => cancelled.current,
          onQr: async (link) => {
            const url = await QRCode.toDataURL(link, { margin: 1, width: 232, errorCorrectionLevel: "M" });
            if (!cancelled.current) setImg(url);
          },
          getPassword: () =>
            new Promise((resolve) => {
              pwResolve.current = resolve;
              setNeedPassword(true);
            }),
        });
        if (!cancelled.current) onDone();
      } catch (e) {
        if (!cancelled.current && !String(e?.message).includes("QR_CANCELLED")) setError(humanError(e));
      }
    })();
    return () => {
      cancelled.current = true;
    };
  }, [attempt]);

  function sendPassword(e) {
    e.preventDefault();
    pwResolve.current?.(password);
    setNeedPassword(false);
  }

  if (needPassword)
    return (
      <form onSubmit={sendPassword}>
        <label>Mot de passe de vérification en deux étapes</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        <button disabled={!password}>Se connecter</button>
      </form>
    );

  return (
    <div className="qr-box">
      {img ? <img src={img} alt="QR code de connexion" width="232" height="232" /> : !error && <div className="spinner" />}
      <ol className="qr-steps">
        <li>Ouvrez Telegram sur votre téléphone</li>
        <li>Paramètres → Appareils → Connecter un appareil</li>
        <li>Scannez ce code</li>
      </ol>
      {error && <p className="error">{error}</p>}
      {error && (
        <button type="button" className="link" onClick={() => setAttempt((n) => n + 1)}>
          Réessayer
        </button>
      )}
    </div>
  );
}
