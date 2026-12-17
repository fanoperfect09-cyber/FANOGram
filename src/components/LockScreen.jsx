import React, { useEffect, useRef, useState } from "react";
import { failCount, unlock, validPin, waitSeconds, wipeLocalSession } from "../security.js";

// Écran de verrouillage : on tape son code PIN pour déverrouiller FANOGram.
export default function LockScreen({ onUnlocked, onForgot }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(waitSeconds());
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setInterval(() => setWait(waitSeconds()), 1000);
    return () => clearInterval(t);
  }, [wait > 0]);

  async function submit(e) {
    e?.preventDefault();
    if (busy || !validPin(pin) || wait > 0) return;
    setBusy(true);
    setError("");
    try {
      await unlock(pin);
      setPin("");
      onUnlocked();
    } catch (err) {
      setError(err.message || "Code incorrect.");
      setPin("");
      setWait(waitSeconds());
    } finally {
      setBusy(false);
    }
  }

  function forgot() {
    const ok = window.confirm(
      "Code oublié ?\n\nPour votre sécurité, la session enregistrée sur cet appareil sera effacée et vous devrez vous reconnecter avec votre numéro de téléphone. Vos messages ne sont pas perdus : ils restent sur Telegram.\n\nContinuer ?"
    );
    if (!ok) return;
    wipeLocalSession();
    onForgot();
  }

  return (
    <div className="center-screen lock-screen">
      <div className="card">
        <div className="lock-ico">🔒</div>
        <h1>FANOGram verrouillé</h1>
        <p className="muted">Entrez votre code PIN</p>
        <form onSubmit={submit}>
          <input
            ref={inputRef}
            className="pin-input"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            placeholder="••••"
            aria-label="Code PIN"
          />
          <button disabled={busy || !validPin(pin) || wait > 0}>
            {wait > 0 ? `Patientez ${wait} s` : busy ? "Vérification…" : "Déverrouiller"}
          </button>
        </form>
        {error && <p className="error">{error}</p>}
        {failCount() >= 3 && (
          <button type="button" className="link" onClick={forgot}>
            Code oublié ?
          </button>
        )}
      </div>
    </div>
  );
}
