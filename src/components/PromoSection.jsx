import React, { useEffect, useRef, useState } from "react";
import { useAds, reportAdEvent } from "../ads.js";
import { usePremium } from "../premium.js";
import { joinChannel, resolveUsername } from "../telegram.js";
import { humanError } from "../utils.js";
import Avatar from "./Avatar.jsx";

// « Canaux à découvrir » : promotions payées par les propriétaires de canaux (page « Promouvoir »).
// Toujours étiquetées « Sponsorisé ». FANOGram ne fait jamais rejoindre un canal tout seul.
// Masqué pour les abonnés Premium FANOGram. (Les messages sponsorisés officiels de Telegram, eux, restent affichés.)
export default function PromoSection({ onOpenEntity, onToast, compact = false }) {
  const ads = useAds();
  const premium = usePremium();
  if (premium.active || !ads.length) return null;
  const list = compact ? ads.filter((a) => a.plan === "leader").slice(0, 1) : ads;
  if (!list.length) return null;
  return (
    <>
      {!compact && <h3 className="sec">Canaux à découvrir · Sponsorisé</h3>}
      {list.map((ad) => (
        <PromoCard key={ad.id} ad={ad} onOpenEntity={onOpenEntity} onToast={onToast} />
      ))}
    </>
  );
}

function PromoCard({ ad, onOpenEntity, onToast }) {
  const ref = useRef(null);
  const [entity, setEntity] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    resolveUsername(ad.username)
      .then((e) => alive && setEntity(e))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [ad.username]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        reportAdEvent(ad.id, "view");
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ad.id]);

  async function join() {
    if (!entity) return;
    setBusy(true);
    try {
      reportAdEvent(ad.id, "click");
      await joinChannel(entity); // action volontaire de l'utilisateur (il vient d'appuyer sur le bouton)
      onToast?.("Vous avez rejoint le canal");
      entity.left = false;
      onOpenEntity?.(entity);
    } catch (e) {
      onToast?.(humanError(e));
    } finally {
      setBusy(false);
    }
  }

  function view() {
    if (!entity) return;
    reportAdEvent(ad.id, "click");
    onOpenEntity?.(entity);
  }

  return (
    <div className="promo-card" ref={ref}>
      <span className="sponsored-tag">Sponsorisé</span>
      <button className="promo-main" onClick={view}>
        {entity ? <Avatar entity={entity} title={ad.title} size={46} /> : <div className="avatar ad-fallback">📢</div>}
        <span className="grow">
          <b>{ad.title || `@${ad.username}`}</b>
          <small className="muted block">{ad.category}</small>
          <span className="promo-text">{ad.text}</span>
        </span>
      </button>
      <div className="promo-actions">
        <button className="link-btn" onClick={view}>
          Voir
        </button>
        <button className="sponsored-btn" onClick={join} disabled={busy || !entity}>
          {busy ? "…" : "Rejoindre"}
        </button>
      </div>
    </div>
  );
}
