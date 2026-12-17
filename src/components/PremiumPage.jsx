import React, { useState } from "react";
import { PREMIUM_PERKS, PREMIUM_PLANS, currency, fmtAlt, fmtPerMonth, fmtPrice } from "../plans.js";
import { demoMode, usePremium } from "../premium.js";
import { paymentsEnabled } from "../payments.js";
import { Icon, Star } from "./Icons.jsx";
import CheckoutModal from "./CheckoutModal.jsx";

const fmtDate = (ts) => new Date(ts).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

// Abonnement Premium FANOGram : avantages + 3 formules (1 mois, 3 mois, 1 an)
export default function PremiumPage({ me, onBack, onToast }) {
  const premium = usePremium();
  const [planId, setPlanId] = useState("p12");
  const [checkout, setCheckout] = useState(null);
  const plan = PREMIUM_PLANS.find((p) => p.id === planId);

  function pay() {
    if (!paymentsEnabled) {
      onToast?.("Le paiement sera disponible très bientôt.");
      return;
    }
    setCheckout({ kind: "premium", planId: plan.id, title: `Premium ${plan.label}`, price: plan.price, eur: plan.eur, currency: currency() });
  }

  return (
    <div className="subpage">
      <header className="sub-head">
        <button className="icon-btn" onClick={onBack} aria-label="Retour">
          <Icon name="back" size={22} />
        </button>
        <b>FANOGram Premium</b>
      </header>
      <div className="tab-scroll pad">
        <div className="premium-hero">
          <div className="premium-star"><Star size={72} /></div>
          <h2>FANOGram Premium</h2>
          <p className="muted">Personnalisez FANOGram et soutenez le projet.</p>
          {premium.active && (
            <p className="premium-on">
              ✅ {demoMode ? "Mode démonstration actif" : `Abonnement actif jusqu'au ${fmtDate(premium.until)}`}
            </p>
          )}
        </div>

        <ul className="perk-list">
          {PREMIUM_PERKS.map((p) => (
            <li key={p.title}>
              <span className="perk-ico">{p.icon}</span>
              <span>
                <b>{p.title}</b>
                <small className="muted block">{p.text}</small>
              </span>
            </li>
          ))}
        </ul>

        <div className="menu-label no-pad">Choisissez votre formule</div>
        <div className="plan-grid">
          {PREMIUM_PLANS.map((p) => (
            <button key={p.id} className={`plan ${planId === p.id ? "on" : ""}`} onClick={() => setPlanId(p.id)}>
              {p.badge && <span className="plan-badge">{p.badge}</span>}
              <b>{p.label}</b>
              <span className="plan-price">{fmtPrice(p)}</span>
              <small className="muted">{p.months > 1 ? `Soit ${fmtPerMonth(p, p.months)} / mois · ${fmtAlt(p)}` : `${p.note} · ${fmtAlt(p)}`}</small>
            </button>
          ))}
        </div>

        <button className="primary" onClick={pay} disabled={!paymentsEnabled}>
          {paymentsEnabled ? `Payer ${fmtPrice(plan)}` : "Paiement bientôt disponible"}
        </button>
        {!paymentsEnabled && (
          <p className="muted small center">
            Le paiement n'est pas encore activé : aucun montant ne sera prélevé. Revenez bientôt !
          </p>
        )}
        <p className="muted small">
          Abonnement à durée fixe, sans renouvellement automatique. Le paiement se fait directement dans FANOGram. Premium
          FANOGram est indépendant de Telegram Premium. Les messages sponsorisés officiels de Telegram dans les canaux ne
          peuvent pas être masqués par FANOGram.
        </p>
      </div>
      {checkout && (
        <CheckoutModal
          order={{ ...checkout, telegramUserId: me ? String(me.id) : "" }}
          onClose={() => setCheckout(null)}
          onPaid={() => {
            setCheckout(null);
            onToast?.("Merci ! Votre abonnement Premium est actif.");
          }}
        />
      )}
    </div>
  );
}
