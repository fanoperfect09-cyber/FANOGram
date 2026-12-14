import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions";
import { NewMessage } from "telegram/events";
import { EditedMessage } from "telegram/events/EditedMessage";
import { DeletedMessage } from "telegram/events/DeletedMessage";
import { Raw } from "telegram/events/Raw";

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

// folder = 1 pour les discussions archivées, sinon la liste principale
export async function getDialogs(limit = 50, folder = 0) {
  const c = await createClient();
  const dialogs = await c.getDialogs(folder ? { limit, folder } : { limit });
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
    isUser: d.isUser,
    isBot: Boolean(d.entity?.bot),
    isContact: Boolean(d.entity?.contact),
    muted: (d.dialog?.notifySettings?.muteUntil || 0) > Date.now() / 1000,
  }));
}

// --- Dossiers (comme dans Telegram) ---
function peerKey(p) {
  if (!p) return null;
  if (p.userId !== undefined) return String(p.userId);
  if (p.chatId !== undefined) return `-${p.chatId}`;
  if (p.channelId !== undefined) return `-100${p.channelId}`;
  return null;
}

export async function getFolders() {
  const c = await createClient();
  const r = await c.invoke(new Api.messages.GetDialogFilters());
  const list = Array.isArray(r) ? r : r.filters || [];
  const keys = (arr) => (arr || []).map(peerKey).filter(Boolean);
  return list
    .filter((f) => f.className === "DialogFilter" || f.className === "DialogFilterChatlist")
    .map((f) => ({
      id: f.id,
      title: typeof f.title === "string" ? f.title : f.title?.text || "Dossier",
      emoticon: f.emoticon || "",
      contacts: !!f.contacts,
      nonContacts: !!f.nonContacts,
      groups: !!f.groups,
      broadcasts: !!f.broadcasts,
      bots: !!f.bots,
      excludeMuted: !!f.excludeMuted,
      excludeRead: !!f.excludeRead,
      include: keys(f.includePeers),
      exclude: keys(f.excludePeers),
      pinned: keys(f.pinnedPeers),
    }));
}

// --- Actions sur une discussion ---
async function inputPeerOf(entity) {
  const c = await createClient();
  return c.getInputEntity(entity);
}

export async function setPinned(entity, pinned) {
  const c = await createClient();
  const peer = await inputPeerOf(entity);
  await c.invoke(new Api.messages.ToggleDialogPin({ peer: new Api.InputDialogPeer({ peer }), pinned }));
}

export async function setMuted(entity, muted) {
  const c = await createClient();
  const peer = await inputPeerOf(entity);
  await c.invoke(
    new Api.account.UpdateNotifySettings({
      peer: new Api.InputNotifyPeer({ peer }),
      settings: new Api.InputPeerNotifySettings({ muteUntil: muted ? 2147483647 : 0 }),
    })
  );
}

export async function setArchived(entity, archived) {
  const c = await createClient();
  const peer = await inputPeerOf(entity);
  await c.invoke(
    new Api.folders.EditPeerFolders({
      folderPeers: [new Api.InputFolderPeer({ peer, folderId: archived ? 1 : 0 })],
    })
  );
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

// offsetId : charge les messages plus anciens que cet id (défilement vers le haut)
export async function getMessages(entity, limit = 40, offsetId = 0) {
  const c = await createClient();
  const opts = { limit };
  if (offsetId) opts.offsetId = offsetId;
  const msgs = await c.getMessages(entity, opts);
  return Array.from(msgs).reverse();
}

export async function getMessagesByIds(entity, ids) {
  const c = await createClient();
  const msgs = await c.getMessages(entity, { ids });
  return Array.from(msgs).filter(Boolean);
}

export async function sendText(entity, text, replyTo) {
  const c = await createClient();
  const opts = { message: text };
  if (replyTo) opts.replyTo = replyTo;
  return c.sendMessage(entity, opts);
}

export async function sendFile(entity, file, caption = "", replyTo) {
  const c = await createClient();
  const opts = { file, caption, forceDocument: false };
  if (replyTo) opts.replyTo = replyTo;
  return c.sendFile(entity, opts);
}

// Message vocal enregistré avec le micro (Blob audio)
export async function sendVoice(entity, blob, duration, replyTo) {
  const c = await createClient();
  const type = blob.type || "audio/ogg";
  const ext = type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : "webm";
  const file = new File([blob], `vocal.${ext}`, { type });
  const opts = {
    file,
    voiceNote: true,
    forceDocument: false,
    attributes: [new Api.DocumentAttributeAudio({ voice: true, duration: Math.max(1, Math.round(duration)) })],
  };
  if (replyTo) opts.replyTo = replyTo;
  return c.sendFile(entity, opts);
}

export async function editMessage(entity, id, text) {
  const c = await createClient();
  return c.editMessage(entity, { message: id, text });
}

export async function deleteMessages(entity, ids) {
  const c = await createClient();
  return c.deleteMessages(entity, ids, { revoke: true });
}

export async function forwardMessage(toEntity, fromEntity, id) {
  const c = await createClient();
  return c.forwardMessages(toEntity, { messages: [id], fromPeer: fromEntity });
}

// emoji = "" pour retirer sa réaction
export async function sendReaction(entity, msgId, emoji) {
  const c = await createClient();
  await c.invoke(
    new Api.messages.SendReaction({
      peer: entity,
      msgId,
      reaction: emoji ? [new Api.ReactionEmoji({ emoticon: emoji })] : [],
    })
  );
}

// Recherche dans une discussion, ou liste de médias (kind = photos | files | links)
export async function searchMessages(entity, { query = "", kind = "", limit = 40, offsetId = 0 } = {}) {
  const c = await createClient();
  const opts = { limit };
  if (query) opts.search = query;
  if (offsetId) opts.offsetId = offsetId;
  if (kind === "photos") opts.filter = new Api.InputMessagesFilterPhotos();
  if (kind === "files") opts.filter = new Api.InputMessagesFilterDocument();
  if (kind === "voice") opts.filter = new Api.InputMessagesFilterVoice();
  if (kind === "links") opts.filter = new Api.InputMessagesFilterUrl();
  const msgs = await c.getMessages(entity, opts);
  return Array.from(msgs);
}

// Infos de profil : bio, pseudo, téléphone, nombre de membres
export async function getProfileInfo(entity) {
  const c = await createClient();
  const info = { about: "", username: entity.username || "", phone: entity.phone || "", members: null };
  try {
    if (entity.className === "User") {
      const r = await c.invoke(new Api.users.GetFullUser({ id: entity }));
      info.about = r.fullUser?.about || "";
    } else if (entity.className === "Channel") {
      const r = await c.invoke(new Api.channels.GetFullChannel({ channel: entity }));
      info.about = r.fullChat?.about || "";
      info.members = r.fullChat?.participantsCount ?? null;
    } else if (entity.className === "Chat") {
      const r = await c.invoke(new Api.messages.GetFullChat({ chatId: entity.id }));
      info.about = r.fullChat?.about || "";
      info.members = r.fullChat?.participants?.participants?.length ?? entity.participantsCount ?? null;
    }
  } catch {}
  return info;
}

// Texte de statut d'un utilisateur : "en ligne", "vu à 14:32"...
export function statusText(status) {
  if (!status) return "";
  switch (status.className) {
    case "UserStatusOnline":
      return "en ligne";
    case "UserStatusOffline": {
      const d = new Date(status.wasOnline * 1000);
      const same = d.toDateString() === new Date().toDateString();
      return same
        ? `vu à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
        : `vu le ${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}`;
    }
    case "UserStatusRecently":
      return "vu récemment";
    case "UserStatusLastWeek":
      return "vu cette semaine";
    case "UserStatusLastMonth":
      return "vu ce mois-ci";
    default:
      return "";
  }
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

// Télécharge le média complet (photo en grand, audio, vidéo) et renvoie une URL lisible par le navigateur
const fullCache = new Map();
export async function loadFullMedia(message) {
  const key = `full_${message.chatId}_${message.id}`;
  if (fullCache.has(key)) return fullCache.get(key);
  const c = await createClient();
  const buf = await c.downloadMedia(message);
  if (!buf || !buf.length) return null;
  const type = message.photo ? "image/jpeg" : message.file?.mimeType || "application/octet-stream";
  const url = URL.createObjectURL(new Blob([buf], { type }));
  fullCache.set(key, url);
  return url;
}

// Écoute des nouveaux messages en temps réel
export async function onNewMessage(handler) {
  const c = await createClient();
  const wrapped = (event) => handler(event.message);
  const ev = new NewMessage({});
  c.addEventHandler(wrapped, ev);
  return () => c.removeEventHandler(wrapped, ev);
}

export async function onEditedMessage(handler) {
  const c = await createClient();
  const wrapped = (event) => event.message && handler(event.message);
  const ev = new EditedMessage({});
  c.addEventHandler(wrapped, ev);
  return () => c.removeEventHandler(wrapped, ev);
}

// handler({ ids, chatId })  (chatId peut être absent pour les discussions privées)
export async function onDeletedMessages(handler) {
  const c = await createClient();
  const wrapped = (event) => {
    let chatId = null;
    try {
      if (event.chatId !== undefined && event.chatId !== null) chatId = String(event.chatId);
    } catch {}
    handler({ ids: event.deletedIds || [], chatId });
  };
  const ev = new DeletedMessage({});
  c.addEventHandler(wrapped, ev);
  return () => c.removeEventHandler(wrapped, ev);
}

// Mises à jour brutes : "en train d'écrire" et statut en ligne.
// handler({ type: "typing" | "status", chatId, userId, status })
export async function onPresence(handler) {
  const c = await createClient();
  const wrapped = (update) => {
    const cn = update?.className;
    if (cn === "UpdateUserTyping") {
      const isTyping = update.action?.className === "SendMessageTypingAction";
      handler({ type: "typing", chatId: String(update.userId), userId: String(update.userId), on: isTyping });
    } else if (cn === "UpdateChatUserTyping") {
      handler({ type: "typing", chatId: `-${update.chatId}`, userId: String(update.fromId?.userId ?? ""), on: true });
    } else if (cn === "UpdateChannelUserTyping") {
      handler({ type: "typing", chatId: `-100${update.channelId}`, userId: String(update.fromId?.userId ?? ""), on: true });
    } else if (cn === "UpdateUserStatus") {
      handler({ type: "status", userId: String(update.userId), status: update.status });
    } else if (
      cn === "UpdateDialogFilter" ||
      cn === "UpdateDialogFilters" ||
      cn === "UpdateDialogFilterOrder" ||
      cn === "UpdateFolderPeers" ||
      cn === "UpdateDialogPinned" ||
      cn === "UpdatePinnedDialogs"
    ) {
      handler({ type: "folders" });
    }
  };
  const ev = new Raw({});
  c.addEventHandler(wrapped, ev);
  return () => c.removeEventHandler(wrapped, ev);
}
