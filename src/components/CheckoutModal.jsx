import React, { useEffect, useRef, useState } from "react";
import { createOrder, getOrderStatus, paymentsEnabled } from "../payments.js";
import { refreshPremium } from "../premium.js";
import { fmtPrice } from "../plans.js";

// Fenêtre de paiement INTÉGRÉE à FANOGram : la page de paiement du prestataire s'affiche dans un cadre
// (iframe) au milieu de FANOGram, l'utilisateur n'est jamais redirigé hors de l'application.
// Cette fenêtre n'est jamais ouverte tant que le paiement est désactivé (voir payments.js).
export default function CheckoutModal({ order, onClose, onPaid }) {
  const [state, setState] = useState("creating"); // creating | paying | paid | failed
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const orderId = useRef(null);

  useEffect(() => {
    if (!paymentsEnabled) {
      setError("Le paiement n'est pas encore activé.");
      setState("failed");
      return;
    }
    let alive = true;
    createOrder(order)
      .then((r) => {
        if (!alive) return;
        orderId.current = r.orderId;
        setUrl(r.checkoutUrl);
        setState("paying");
      })
      .catch((e) => {
        if (!alive) return;
        setError(e.message);
        setState("failed");
      });
    return () => {
      alive = false;
    };
  }, []);

  // On demande régulièrement au serveur si le paiement est confirmé (c'est LUI qui reçoit la confirmation du prestataire)
  useEffect(() => {
    if (state !== "paying") return;
    const t = setInterval(async () => {
      try {
        const r = await getOrderStatus(orderId.current);
        if (r.status === "paid") {
          setState("paid");
          if (order.kind === "premium") refreshPremium(order.telegramUserId);
          setTimeout(onPaid, 1200);
        } else if (r.status === "failed" || r.status === "cancelled") {
          setError("Le paiement n'a pas abouti.");
          setState("failed");
        }
      } catch {}
    }, 3000);
    return () => clearInterval(t);
  }, [state]);

  return (
    <div className="overlay" onClick={state === "paying" ? undefined : onClose}>
      <div className="modal checkout" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <b>
            {order.title} · {fmtPrice(order.price)}
          </b>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        {state === "creating" && (
          <div className="pad center">
            <div className="spinner" />
            <p className="muted">Préparation du paiement…</p>
          </div>
        )}
        {state === "paying" && (
          <iframe
            className="checkout-frame"
            title="Paiement sécurisé"
            src={url}
            allow="payment"
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-forms allow-same-origin allow-popups"
          />
        )}
        {state === "paid" && <p className="pad center">✅ Paiement confirmé, merci !</p>}
        {state === "failed" && <p className="error pad">{error || "Le paiement a échoué."}</p>}
      </div>
    </div>
  );
}
