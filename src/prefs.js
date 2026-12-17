// Préférences de l'utilisateur (stockées sur l'appareil) : notifications, langue, couleur d'accent…
import { useEffect, useState } from "react";

const KEY = "fanogram.prefs";
const DEFAULTS = {
  notifPrivate: true, // messages privés
  notifGroups: true, // groupes
  notifChannels: false, // canaux (souvent très nombreux)
  notifPreview: true, // afficher le texte du message
  notifSound: true,
  keepAlive: true, // Android : rester connecté en arrière-plan (nécessaire pour les notifications et les appels)
  lang: "fr",
  currency: "auto", // auto | EUR | XOF
  accent: "blue", // couleurs d'accent : réservées à Premium sauf « blue »
};

const listeners = new Set();
let cache = null;

function load() {
  if (cache) return cache;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    cache = { ...DEFAULTS, ...saved };
    // Première visite : langue du navigateur (français si le navigateur est en français, sinon anglais)
    // v1.6 : activé par défaut pour tout le monde, une seule fois
    if (saved.keepAliveVer !== 2) {
      cache.keepAlive = true;
      cache.keepAliveVer = 2;
      try {
        localStorage.setItem(KEY, JSON.stringify(cache));
      } catch {}
    }
    if (!saved.lang) cache.lang = /^fr/i.test(navigator.language || "") ? "fr" : "en";
  } catch {
    cache = { ...DEFAULTS };
  }
  return cache;
}

export function getPrefs() {
  return load();
}

export function setPref(name, value) {
  cache = { ...load(), [name]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {}
  listeners.forEach((fn) => fn(cache));
}

export function usePrefs() {
  const [p, setP] = useState(load);
  useEffect(() => {
    listeners.add(setP);
    return () => listeners.delete(setP);
  }, []);
  return p;
}

// Faut-il afficher une notification pour cette discussion ?
export function shouldNotify(dialog) {
  const p = load();
  if (dialog?.muted) return false;
  if (dialog?.isChannel && !dialog?.isGroup) return p.notifChannels;
  if (dialog?.isGroup) return p.notifGroups;
  return p.notifPrivate;
}

export const ACCENTS = [
  { k: "blue", label: "Bleu", color: "#2a6df4", dark: "#1f56d6", premium: false },
  { k: "green", label: "Vert", color: "#1f9d55", dark: "#177a42", premium: true },
  { k: "violet", label: "Violet", color: "#7c4dff", dark: "#5f35d6", premium: true },
  { k: "orange", label: "Orange", color: "#f08a00", dark: "#c76f00", premium: true },
  { k: "rose", label: "Rose", color: "#e0457b", dark: "#b8325f", premium: true },
  { k: "teal", label: "Turquoise", color: "#0e9aa7", dark: "#0b7a84", premium: true },
];

export function applyAccent(key) {
  const a = ACCENTS.find((x) => x.k === key) || ACCENTS[0];
  const root = document.documentElement;
  root.style.setProperty("--blue", a.color);
  root.style.setProperty("--blue-dark", a.dark);
}
