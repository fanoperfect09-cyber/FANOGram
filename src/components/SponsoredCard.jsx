import React, { useEffect, useRef, useState } from "react";
import { clickSponsored, getSponsored, reportSponsored, viewSponsored } from "../telegram.js";
import { humanError } from "../utils.js";

// Liens qui s'ouvrent sans demander confirmation (règle de Telegram pour les messages sponsorisés)
const TRUSTED = ["telegram.org", "telegram.me", "t.me", "telegra.ph", "graph.org", "fragment.com", "telesco.pe"];

function isTrusted(url) {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return TRUSTED.some((t) => h === t || h.endsWith(`.${t}`));
  } catch {
    return false;
  }
}

/**
 * Messages sponsorisés OFFICIELS de Telegram.
 * Les conditions de l'API Telegram (règle 3.3) imposent de les afficher dans les canaux et interdisent de les bloquer.
 * Ils s'affichent sous les derniers messages d'un canal (ou en bandeau en haut d'une discussion avec un bot).
 * variant = "channel" | "bot"
 */
export default function SponsoredCard({ entity, variant = "channel" }) {
  const [ads, setAds] = useState([]);

  useEffect(() => {
    let alive = true;
    getSponsored(entity)
      .then((l) => alive && setAds(l.slice(0, 1)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [entity?.id?.toString()]);

  if (!ads.length) return null;
  return ads.map((ad) => <AdCard key={String(ad.randomId)} entity={entity} ad={ad} variant={variant} onGone={() => setAds([])} />);
}

function AdCard({ entity, ad, variant, onGone }) {
  const ref = useRef(null);
  const viewed = useRef(false);
  const [info, setInfo] = useState(false);
  const [report, setReport] = useState(null); // { title, options } | { done: texte }
  const [error, setError] = useState("");

  // « Vu » : quand le texte de la pub est à l'écran pendant une seconde
  useEffect(() => {
    const el = ref.current;
    if (!el || viewed.current || !("IntersectionObserver" in window)) return;
    let timer;
    const io = new IntersectionObserver(
      ([e]) => {
        clearTimeout(timer);
        if (e.isIntersecting && !viewed.current) {
          timer = setTimeout(() => {
            viewed.current = true;
            viewSponsored(entity, ad);
          }, 1000);
        }
      },
      { threshold: 0.9 }
    );
    io.observe(el);
    return () => {
      clearTimeout(timer);
      io.disconnect();
    };
  }, [ad]);

  function open() {
    clickSponsored(entity, ad);
    if (!ad.url) return;
    if (!isTrusted(ad.url) && !window.confirm(`Ouvrir ce lien ?\n\n${ad.url}`)) return;
    window.open(ad.url, "_blank", "noopener,noreferrer");
  }

  async function doReport(option) {
    setError("");
    try {
      const r = await reportSponsored(entity, ad, option);
      if (r.kind === "options") setReport(r);
      else if (r.kind === "hidden") {
        setReport({ done: "Les publicités sont masquées." });
        setTimeout(onGone, 1200);
      } else {
        setReport({ done: "Merci, votre signalement a été envoyé." });
        setTimeout(onGone, 1200);
      }
    } catch (e) {
      setError(
        String(e?.errorMessage).includes("PREMIUM_ACCOUNT_REQUIRED")
          ? "Masquer ces publicités demande Telegram Premium."
          : humanError(e)
      );
    }
  }

  return (
    <div className={`sponsored ${variant}`} ref={ref}>
      <div className="sponsored-top">
        <span className="sponsored-tag">{ad.recommended ? "Recommandé" : "Sponsorisé"}</span>
        <span className="grow" />
        {(ad.sponsorInfo || ad.additionalInfo) && (
          <button type="button" className="icon-btn" onClick={() => setInfo((v) => !v)} aria-label="Infos sur l'annonceur">
            ⓘ
          </button>
        )}
        {ad.canReport && (
          <button type="button" className="icon-btn" onClick={() => doReport()} aria-label="Signaler ou masquer">
            ⋯
          </button>
        )}
      </div>
      <b className="sponsored-title">{ad.title}</b>
      <p className="sponsored-text">{ad.message}</p>
      {info && (
        <div className="sponsored-info">
          {ad.sponsorInfo && <p>{ad.sponsorInfo}</p>}
          {ad.additionalInfo && <p>{ad.additionalInfo}</p>}
        </div>
      )}
      {report && (
        <div className="sponsored-info">
          {report.done ? (
            <p>{report.done}</p>
          ) : (
            <>
              <b>{report.title}</b>
              {report.options.map((o, i) => (
                <button key={i} type="button" className="link-btn block" onClick={() => doReport(o.option)}>
                  {o.text}
                </button>
              ))}
            </>
          )}
        </div>
      )}
      {error && <p className="error small">{error}</p>}
      {ad.url && (
        <button type="button" className="sponsored-btn" onClick={open}>
          {ad.buttonText || "Ouvrir"}
        </button>
      )}
    </div>
  );
}
