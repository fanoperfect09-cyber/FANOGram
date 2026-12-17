// État Premium de l'utilisateur.
//
// La vérité vient du SERVEUR (une fois branché, voir PAIEMENTS.md) : GET {VITE_API_URL}/api/premium/{id Telegram}
// renvoie { active: true, until: <timestamp> }. Tant qu'il n'y a pas de serveur, personne n'est Premium.
// Pour prévisualiser l'interface Premium pendant le développement, mettez VITE_PREMIUM_DEMO=1 (laissez-le
// désactivé en production).
import { useEffect, useState } from "react";
import { apiBase, paymentsEnabled } from "./payments.js";

const CACHE_KEY = "fanogram.premium";
const DEMO = import.meta.env.VITE_PREMIUM_DEMO === "1";
const listeners = new Set();

let state = readCache();

function readCache() {
  try {
    const s = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    if (s && s.until > Date.now()) return s;
  } catch {}
  return { active: false, until: 0 };
}

function publish(next) {
  state = next;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {}
  listeners.forEach((fn) => fn(next));
}

export function isPremium() {
  return DEMO || (state.active && state.until > Date.now());
}

export const demoMode = DEMO;

export async function refreshPremium(telegramUserId) {
  if (!paymentsEnabled || !telegramUserId) return;
  try {
    const res = await fetch(`${apiBase()}/api/premium/${encodeURIComponent(telegramUserId)}`);
    if (!res.ok) return;
    const data = await res.json();
    publish({ active: Boolean(data.active), until: Number(data.until) || 0 });
  } catch {
    /* hors ligne : on garde la dernière valeur connue */
  }
}

export function clearPremium() {
  publish({ active: false, until: 0 });
}

export function premiumUntil() {
  return state.until;
}

export function usePremium() {
  const [s, setS] = useState(state);
  useEffect(() => {
    listeners.add(setS);
    return () => listeners.delete(setS);
  }, []);
  return { active: DEMO || (s.active && s.until > Date.now()), until: s.until, demo: DEMO };
}
