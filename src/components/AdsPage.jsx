import React, { useMemo, useState } from "react";
import { AD_CATEGORIES, AD_MAX_TEXT, AD_PLANS, currency, fmtPrice } from "../plans.js";
import { deleteDraft, loadDrafts, saveDraft } from "../ads.js";
import { paymentsEnabled } from "../payments.js";
import { canManage } from "../telegram.js";
import Avatar from "./Avatar.jsx";
import CheckoutModal from "./CheckoutModal.jsx";

// Page « Promouvoir » : les propriétaires de canaux achètent une promotion à prix réduit.
export default function AdsPage({ me, dialogs, onToast }) {
  const myChannels = useMemo(
    () => dialogs.filter((d) => d.isBroadcast && d.entity && canManage(d.entity) && d.entity.username),
    [dialogs]
  );
  const [planId, setPlanId] = useState("croissance");
  const [channelId, setChannelId] = useState("");
  const [manual, setManual] = useState("");
  const [category, setCategory] = useState(AD_CATEGORIES[0]);
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState(loadDrafts);
  const [checkout, setCheckout] = useState(null);
  const [agree, setAgree] = useState(false);

  const plan = AD_PLANS.find((p) => p.id === planId);
  const picked = myChannels.find((d) => d.id === channelId);
  const username = (picked?.entity?.username || manual).replace(/^@/, "").trim();
  const title = picked?.title || (username ? `@${username}` : "Votre canal");
  const validUser = /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(username);
  const ready = validUser && text.trim().length >= 10 && agree;

  const campaign = () => ({ planId: plan.id, username, title, category, text: text.trim() });

  function pay() {
    if (!paymentsEnabled) {
      onToast?.("Le paiement sera disponible très bientôt. Votre campagne peut être enregistrée en brouillon.");
      return;
    }
    setCheckout({
      kind: "ad",
      planId: plan.id,
      title: `Promotion « ${plan.goal} »`,
      price: plan.price,
      eur: plan.eur,
      currency: currency(),
      channel: username,
      text: text.trim(),
      category,
    });
  }

  function save() {
    setDrafts(saveDraft(campaign()));
    onToast?.("Brouillon enregistré sur cet appareil");
  }

  return (
    <div className="tab-scroll pad ads-page">
      <div className="ads-hero">
        <div className="ads-ico">📣</div>
        <h2>Faites grandir votre canal</h2>
        <p className="muted">
          Faites découvrir votre canal Telegram aux utilisateurs de FANOGram, à petit prix. Choisissez l'offre qui correspond
          à votre objectif.
        </p>
      </div>

      <div className="menu-label no-pad">1. Votre objectif</div>
      <div className="ad-plans">
        {AD_PLANS.map((p) => (
          <button key={p.id} className={`ad-plan ${planId === p.id ? "on" : ""}`} onClick={() => setPlanId(p.id)}>
            {p.best && <span className="plan-badge">Le plus choisi</span>}
            <div className="ad-plan-head">
              <span className="ad-plan-ico">{p.icon}</span>
              <span>
                <b>{p.goal}</b>
                <small className="muted block">{`${p.days} jours de diffusion`}</small>
              </span>
              <span className="plan-price">{fmtPrice(p)}</span>
            </div>
            <ul>
              {p.perks.map((x) => (
                <li key={x}>✓ {x}</li>
              ))}
            </ul>
          </button>
        ))}
      </div>

      <div className="menu-label no-pad">2. Votre canal</div>
      {myChannels.length > 0 && (
        <select className="field" value={channelId} onChange={(e) => setChannelId(e.target.value)}>
          <option value="">— Choisir parmi mes canaux —</option>
          {myChannels.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title} (@{d.entity.username})
            </option>
          ))}
        </select>
      )}
      {!channelId && (
        <input
          className="field"
          placeholder="ou saisissez le @pseudo public du canal"
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          autoCapitalize="none"
        />
      )}
      {!myChannels.length && (
        <p className="muted small">Seuls les canaux publics (avec un @pseudo) dont vous êtes administrateur peuvent être promus.</p>
      )}
      <select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
        {AD_CATEGORIES.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
      <textarea
        className="field"
        rows={3}
        maxLength={AD_MAX_TEXT}
        placeholder="Décrivez votre canal en une phrase accrocheuse"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <small className="muted">
        {text.length}/{AD_MAX_TEXT}
      </small>

      <div className="menu-label no-pad">3. Aperçu</div>
      <div className="ad-preview">
        <span className="sponsored-tag">Sponsorisé</span>
        <div className="ad-preview-row">
          {picked ? <Avatar entity={picked.entity} title={title} size={44} /> : <div className="avatar ad-fallback">📢</div>}
          <div className="grow">
            <b>{title}</b>
            <small className="muted block">{category}</small>
          </div>
        </div>
        <p>{text || "Votre description apparaîtra ici."}</p>
        <span className="sponsored-btn static">Rejoindre</span>
      </div>

      <label className="agree">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>
          Je confirme que mon canal est public et respecte la loi : pas de contenu illégal, trompeur, haineux ou réservé aux
          adultes. FANOGram peut refuser ou retirer une promotion.
        </span>
      </label>

      <button className="primary" disabled={!ready || !paymentsEnabled} onClick={pay}>
        {paymentsEnabled ? `Payer ${fmtPrice(plan)}` : "Paiement bientôt disponible"}
      </button>
      <button className="primary ghost-btn" disabled={!validUser || !text.trim()} onClick={save}>
        Enregistrer en brouillon
      </button>
      {!paymentsEnabled && (
        <p className="muted small center">Le paiement n'est pas encore activé : rien n'est facturé ni publié pour l'instant.</p>
      )}

      {drafts.length > 0 && (
        <>
          <div className="menu-label no-pad">Mes brouillons</div>
          {drafts.map((d) => (
            <div key={d.id} className="draft-row">
              <div className="grow">
                <b>{d.title}</b>
                <small className="muted block">
                  {AD_PLANS.find((p) => p.id === d.planId)?.goal} · {d.category}
                </small>
              </div>
              <button className="link-btn danger" onClick={() => setDrafts(deleteDraft(d.id))}>
                Supprimer
              </button>
            </div>
          ))}
        </>
      )}

      {checkout && (
        <CheckoutModal
          order={{ ...checkout, telegramUserId: me ? String(me.id) : "" }}
          onClose={() => setCheckout(null)}
          onPaid={() => {
            setCheckout(null);
            onToast?.("Paiement reçu ! Votre campagne sera publiée après vérification.");
          }}
        />
      )}
    </div>
  );
}
