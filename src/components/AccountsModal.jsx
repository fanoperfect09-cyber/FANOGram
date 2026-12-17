import React, { useEffect, useState } from "react";
import { addAccount, listAccounts, removeAccount, switchAccount, entityName } from "../telegram.js";
import { humanError } from "../utils.js";
import Avatar from "./Avatar.jsx";

// Plusieurs comptes Telegram sur le même appareil : changer, ajouter, retirer
export default function AccountsModal({ me, onClose }) {
  const [list, setList] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    listAccounts().then(setList);
  }, []);

  async function run(fn) {
    setBusy(true);
    setError("");
    try {
      await fn();
      window.location.reload();
    } catch (e) {
      setError(humanError(e));
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onClick={busy ? undefined : onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <b>Comptes</b>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer" disabled={busy}>
            ✕
          </button>
        </div>
        <div className="modal-list">
          <div className="dialog acc-current">
            <Avatar entity={me} title={entityName(me)} size={40} />
            <span className="dialog-title">
              {entityName(me)}
              <small className="muted"> · compte actuel ✓</small>
            </span>
          </div>
          {list.map((a) => (
            <div key={a.id} className="dialog acc-row">
              <button className="acc-main" disabled={busy} onClick={() => run(() => switchAccount(a.id))}>
                <span className="acc-letter">{(a.label || "?").slice(0, 1).toUpperCase()}</span>
                <span className="dialog-title">{a.label}</span>
              </button>
              <button
                className="icon-btn"
                aria-label="Retirer ce compte"
                disabled={busy}
                onClick={async () => {
                  if (!window.confirm(`Retirer « ${a.label} » de cet appareil ? (Le compte Telegram n'est pas supprimé.)`)) return;
                  await removeAccount(a.id);
                  setList(await listAccounts());
                }}
              >
                🗑
              </button>
            </div>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
        <div className="modal-foot">
          <button className="primary" disabled={busy} onClick={() => run(addAccount)}>
            + Ajouter un compte
          </button>
        </div>
      </div>
    </div>
  );
}
