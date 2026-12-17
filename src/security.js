// Sécurité : code PIN + chiffrement de la session Telegram.
//
// Sans code PIN : la session est stockée telle quelle dans localStorage (comme avant).
// Avec code PIN : la session est chiffrée (AES-GCM, clé dérivée du PIN avec PBKDF2) et la copie
// en clair est supprimée. Sans le PIN, la session stockée sur l'appareil est inutilisable.
// Le PIN lui-même n'est jamais enregistré : on vérifie qu'il est bon en essayant de déchiffrer.

const SESSION_KEY = "fanogram.session";
const ENC_KEY = "fanogram.session.enc"; // { salt, iv, data } en base64
const META_KEY = "fanogram.pin"; // { autoLock: minutes (0 = jamais) }
const FAIL_KEY = "fanogram.pin.fails"; // { n, until }
const ITERATIONS = 250000;

let unlockedKey = null; // CryptoKey gardée en mémoire seulement
let unlockedSession = null; // session en clair, en mémoire seulement
let unlockedSalt = null;

const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export const cryptoOk = typeof crypto !== "undefined" && !!crypto.subtle;

export function isPinEnabled() {
  return Boolean(localStorage.getItem(ENC_KEY));
}
export function isUnlocked() {
  return !isPinEnabled() || unlockedKey !== null;
}
export function getAutoLock() {
  const m = read(META_KEY);
  return typeof m?.autoLock === "number" ? m.autoLock : 5;
}
export function setAutoLock(minutes) {
  write(META_KEY, { ...(read(META_KEY) || {}), autoLock: minutes });
}

async function deriveKey(pin, salt) {
  const base = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function encryptWith(key, salt, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(text));
  return { salt: b64(salt), iv: b64(iv), data: b64(data) };
}

// --- Lecture / écriture de la session (utilisées par telegram.js) ---
export function getStoredSession() {
  if (isPinEnabled()) return unlockedSession || "";
  try {
    return localStorage.getItem(SESSION_KEY) || "";
  } catch {
    return "";
  }
}

// --- Autres comptes Telegram rangés sur cet appareil (chiffrés avec le même code PIN s'il est actif) ---
const PARK_KEY = "fanogram.accounts";
const PARK_ENC = "fanogram.accounts.enc";

export async function getParked() {
  try {
    if (isPinEnabled()) {
      const st = read(PARK_ENC);
      if (!st || !unlockedKey) return [];
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(st.iv) }, unlockedKey, unb64(st.data));
      return JSON.parse(dec.decode(plain));
    }
    return read(PARK_KEY) || [];
  } catch {
    return [];
  }
}

export async function setParked(list) {
  if (isPinEnabled()) {
    if (!unlockedKey) return;
    write(PARK_ENC, await encryptWith(unlockedKey, unlockedSalt, JSON.stringify(list)));
    localStorage.removeItem(PARK_KEY);
  } else {
    write(PARK_KEY, list);
  }
}

export function wipeParked() {
  for (const k of [PARK_KEY, PARK_ENC]) {
    try {
      localStorage.removeItem(k);
    } catch {}
  }
}

export async function storeSession(value) {
  if (isPinEnabled()) {
    if (!unlockedKey) return;
    unlockedSession = value;
    write(ENC_KEY, await encryptWith(unlockedKey, unlockedSalt, value));
    return;
  }
  try {
    localStorage.setItem(SESSION_KEY, value);
  } catch {}
}

// --- Gestion du code PIN ---
export function validPin(pin) {
  return /^\d{4,8}$/.test(pin);
}

export async function enablePin(pin, currentSession) {
  if (!cryptoOk) throw new Error("Le chiffrement n'est pas disponible (il faut une connexion HTTPS).");
  if (!validPin(pin)) throw new Error("Le code PIN doit contenir de 4 à 8 chiffres.");
  const parked = await getParked();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(pin, salt);
  write(ENC_KEY, await encryptWith(key, salt, currentSession));
  localStorage.removeItem(SESSION_KEY);
  unlockedKey = key;
  unlockedSalt = salt;
  unlockedSession = currentSession;
  write(FAIL_KEY, { n: 0, until: 0 });
  await setParked(parked);
}

export async function disablePin(pin) {
  await unlock(pin); // vérifie le code
  const session = unlockedSession;
  const parked = await getParked();
  localStorage.setItem(SESSION_KEY, session);
  localStorage.removeItem(ENC_KEY);
  localStorage.removeItem(PARK_ENC);
  unlockedKey = null;
  unlockedSession = null;
  unlockedSalt = null;
  write(PARK_KEY, parked);
}

export async function changePin(oldPin, newPin) {
  await unlock(oldPin);
  if (!validPin(newPin)) throw new Error("Le code PIN doit contenir de 4 à 8 chiffres.");
  const parked = await getParked();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(newPin, salt);
  write(ENC_KEY, await encryptWith(key, salt, unlockedSession));
  unlockedKey = key;
  unlockedSalt = salt;
  await setParked(parked);
}

// Temps d'attente restant (en secondes) après trop d'essais ratés
export function waitSeconds() {
  const f = read(FAIL_KEY);
  return f?.until > Date.now() ? Math.ceil((f.until - Date.now()) / 1000) : 0;
}
export function failCount() {
  return read(FAIL_KEY)?.n || 0;
}

export async function unlock(pin) {
  const wait = waitSeconds();
  if (wait > 0) throw new Error(`Trop d'essais. Réessayez dans ${wait} s.`);
  const stored = read(ENC_KEY);
  if (!stored) return;
  try {
    const salt = unb64(stored.salt);
    const key = await deriveKey(pin, salt);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(stored.iv) }, key, unb64(stored.data));
    unlockedKey = key;
    unlockedSalt = salt;
    unlockedSession = dec.decode(plain);
    write(FAIL_KEY, { n: 0, until: 0 });
  } catch {
    const n = failCount() + 1;
    // 5 erreurs : 30 s d'attente, puis de plus en plus long
    const until = n >= 5 ? Date.now() + Math.min(900, 30 * 2 ** (n - 5)) * 1000 : 0;
    write(FAIL_KEY, { n, until });
    throw new Error(n >= 5 ? "Code incorrect. Patientez avant de réessayer." : "Code PIN incorrect.");
  }
}

// Efface tout ce qui concerne la session sur cet appareil (déconnexion, PIN oublié)
export function wipeLocalSession() {
  for (const k of [SESSION_KEY, ENC_KEY, META_KEY, FAIL_KEY]) {
    try {
      localStorage.removeItem(k);
    } catch {}
  }
  unlockedKey = null;
  unlockedSession = null;
  unlockedSalt = null;
}
