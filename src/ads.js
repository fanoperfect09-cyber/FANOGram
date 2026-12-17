// Promotion de canaux (publicités FANOGram).
//
// Les campagnes actives sont fournies par le serveur : GET {VITE_API_URL}/api/ads  ->  [{ id, username, title, text, category, plan }]
// Sans serveur, la liste est vide et rien ne s'affiche. Les brouillons de campagne créés dans la page
// « Promouvoir » restent sur l'appareil jusqu'au paiement.
//
// Règles de conduite (conformes aux conditions de l'API Telegram) :
//  - une publicité n'est qu'une carte clairement étiquetée « Sponsorisé » ;
//  - FANOGram ne fait JAMAIS rejoindre un canal tout seul : l'utilisateur doit appuyer sur « Rejoindre » ;
//  - aucun message n'est envoyé au nom de l'utilisateur.
import { useEffect, useState } from "react";
import { apiBase, paymentsEnabled } from "./payments.js";

const DRAFTS_KEY = "fanogram.adDrafts";

export async function fetchAds() {
  if (!paymentsEnabled) return [];
  try {
    const res = await fetch(`${apiBase()}/api/ads`);
    if (!res.ok) return [];
    const list = await res.json();
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function useAds() {
  const [ads, setAds] = useState([]);
  useEffect(() => {
    let alive = true;
    fetchAds().then((l) => alive && setAds(l));
    return () => {
      alive = false;
    };
  }, []);
  return ads;
}

export function reportAdEvent(adId, type) {
  if (!paymentsEnabled) return;
  // type : "view" | "click" — compteurs affichés à l'annonceur
  fetch(`${apiBase()}/api/ads/${encodeURIComponent(adId)}/${type}`, { method: "POST", keepalive: true }).catch(() => {});
}

export function loadDrafts() {
  try {
    return JSON.parse(localStorage.getItem(DRAFTS_KEY) || "[]");
  } catch {
    return [];
  }
}

export function saveDraft(draft) {
  const list = [{ ...draft, id: `d${Date.now()}`, createdAt: Date.now() }, ...loadDrafts()].slice(0, 10);
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(list));
  } catch {}
  return list;
}

export function deleteDraft(id) {
  const list = loadDrafts().filter((d) => d.id !== id);
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(list));
  } catch {}
  return list;
}
