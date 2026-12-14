import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions";
import { NewMessage } from "telegram/events";

const API_ID = Number(import.meta.env.VITE_TG_API_ID);
const API_HASH = import.meta.env.VITE_TG_API_HASH;
const SESSION_KEY = "fanogram.session";

export const configOk = Boolean(API_ID) && Boolean(API_HASH);

let client = null;

export function getClient() {
  return client;
}

export async function createClient() {
  if (client) return client;
  const saved = localStorage.getItem(SESSION_KEY) || "";
  client = new TelegramClient(new StringSession(saved), API_ID, API_HASH, {
    connectionRetries: 5,
    useWSS: true,
  });
  await client.connect();
  return client;
}

export function saveSession() {
  if (client) localStorage.setItem(SESSION_KEY, client.session.save());
}

export async function isAuthorized() {
  const c = await createClient();
  return c.checkAuthorization();
}

// --- Connexion : téléphone -> code -> (mot de passe 2FA) ---
export async function sendCode(phone) {
  const c = await createClient();
  const res = await c.sendCode({ apiId: API_ID, apiHash: API_HASH }, phone);
  return res.phoneCodeHash;
}

export async function signIn(phone, phoneCodeHash, code) {
  const c = await createClient();
  try {
    await c.invoke(
      new Api.auth.SignIn({ phoneNumber: phone, phoneCodeHash, phoneCode: code })
    );
    saveSession();
    return { ok: true };
  } catch (e) {
    if (e.errorMessage === "SESSION_PASSWORD_NEEDED") return { needPassword: true };
    throw e;
  }
}

export async function signInWithPassword(password) {
  const c = await createClient();
  await c.signInWithPassword(
    { apiId: API_ID, apiHash: API_HASH },
    {
      password: async () => password,
      onError: async (err) => {
        throw err;
      },
    }
  );
  saveSession();
}

export async function logout() {
  try {
    if (client) await client.invoke(new Api.auth.LogOut());
  } catch {}
  localStorage.removeItem(SESSION_KEY);
  try {
    if (client) await client.disconnect();
  } catch {}
  client = null;
}

// --- Données ---
export async function getMe() {
  const c = await createClient();
  return c.getMe();
}

export async function getDialogs(limit = 50) {
  const c = await createClient();
  const dialogs = await c.getDialogs({ limit });
  return dialogs.map((d) => ({
    id: String(d.id),
    entity: d.entity,
    title: d.title || d.name || "Sans nom",
    unread: d.unreadCount || 0,
    pinned: d.pinned,
    date: d.message?.date || 0,
    preview: previewOf(d.message),
    isGroup: d.isGroup,
    isChannel: d.isChannel,
  }));
}

export function previewOf(m) {
  if (!m) return "";
  if (m.message) return m.message;
  if (m.photo) return "📷 Photo";
  if (m.video) return "🎬 Vidéo";
  if (m.voice) return "🎤 Message vocal";
  if (m.sticker) return "Sticker";
  if (m.document) return "📎 Fichier";
  return "Message";
}

export async function getMessages(entity, limit = 40) {
  const c = await createClient();
  const msgs = await c.getMessages(entity, { limit });
  return msgs.reverse();
}

export async function sendText(entity, text) {
  const c = await createClient();
  return c.sendMessage(entity, { message: text });
}

export async function sendFile(entity, file, caption = "") {
  const c = await createClient();
  return c.sendFile(entity, { file, caption, forceDocument: false });
}

export async function markRead(entity) {
  try {
    const c = await createClient();
    await c.markAsRead(entity);
  } catch {}
}

// Télécharge une miniature/photo en Blob URL
const mediaCache = new Map();
export async function loadThumb(message) {
  const key = `${message.chatId}_${message.id}`;
  if (mediaCache.has(key)) return mediaCache.get(key);
  const c = await createClient();
  const buf = await c.downloadMedia(message, { thumb: message.photo ? undefined : 0 });
  if (!buf || !buf.length) return null;
  const url = URL.createObjectURL(new Blob([buf], { type: "image/jpeg" }));
  mediaCache.set(key, url);
  return url;
}

export async function loadAvatar(entity) {
  const key = `avatar_${entity.id}`;
  if (mediaCache.has(key)) return mediaCache.get(key);
  try {
    const c = await createClient();
    const buf = await c.downloadProfilePhoto(entity, { isBig: false });
    if (!buf || !buf.length) {
      mediaCache.set(key, null);
      return null;
    }
    const url = URL.createObjectURL(new Blob([buf], { type: "image/jpeg" }));
    mediaCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

export async function downloadFile(message) {
  const c = await createClient();
  const buf = await c.downloadMedia(message);
  const name = message.file?.name || `fichier_${message.id}`;
  const url = URL.createObjectURL(new Blob([buf]));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Écoute des nouveaux messages en temps réel
export async function onNewMessage(handler) {
  const c = await createClient();
  const wrapped = (event) => handler(event.message);
  const ev = new NewMessage({});
  c.addEventHandler(wrapped, ev);
  return () => c.removeEventHandler(wrapped, ev);
}
