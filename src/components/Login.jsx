import React, { useState } from "react";
import { sendCode, signIn, signInWithPassword } from "../telegram.js";
import { humanError } from "../utils.js";

export default function Login({ onDone }) {
  const [step, setStep] = useState("phone"); // phone | code | password
  const [phone, setPhone] = useState("+");
  const [hash, setHash] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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

        {step === "phone" && (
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
      </div>
    </div>
  );
}
