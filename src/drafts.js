// Brouillons : un texte non envoyé par discussion, gardé dans le navigateur
import { useSyncExternalStore } from "react";

const KEY = "fanogram.drafts";
let version = 0;
const subs = new Set();

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") || {};
  } catch {
    return {};
  }
}
let cache = load();

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {}
}

export function getDraft(id) {
  return cache[id] || "";
}

export function setDraft(id, text) {
  const had = Boolean(cache[id]);
  if (text && text.trim()) {
    if (cache[id] === text) return;
    cache[id] = text;
  } else if (had) {
    delete cache[id];
  } else return;
  persist();
  version++;
  subs.forEach((f) => f());
}

// À appeler dans un composant pour qu'il se mette à jour quand un brouillon change
export function useDrafts() {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => version
  );
}
