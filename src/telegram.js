import { TelegramClient, Api, utils } from "telegram";
import { returnBigInt } from "telegram/Helpers";
import { StringSession } from "telegram/sessions";
import { NewMessage } from "telegram/events";
import { EditedMessage } from "telegram/events/EditedMessage";
import { DeletedMessage } from "telegram/events/DeletedMessage";
import { Raw } from "telegram/events/Raw";
import { MD, parseMarkdown } from "./richtext.js";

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

const nowSec = () => Math.floor(Date.now() / 1000);
export const MUTE_FOREVER = 2147483647;

// Construit un objet « discussion » à partir d'une entité (utilisateur, groupe, canal)
export function dialogFromEntity(entity, extra = {}) {
  const isUser = entity.className === "User";
  const isChannel = entity.className === "Channel";
  const isGroup =
    entity.className === "Chat" || entity.className === "ChatForbidden" || (isChannel && Boolean(entity.megagroup));
  return {
    id: String(utils.getPeerId(entity)),
    entity,
    title: utils.getDisplayName(entity) || "Sans nom",
    unread: 0,
    pinned: false,
    muted: false,
    archived: false,
    unreadMark: false,
    date: 0,
    preview: "",
    isGroup,
    isChannel,
    isUser,
    isBot: Boolean(isUser && entity.bot),
    isContact: Boolean(isUser && entity.contact),
    isBroadcast: Boolean(isChannel && !entity.megagroup),
    ...extra,
  };
}

function mapDialog(d) {
  return dialogFromEntity(d.entity, {
    id: String(d.id),
    title: d.title || d.name || "Sans nom",
    unread: d.unreadCount || 0,
    pinned: Boolean(d.pinned),
    muted: (d.dialog?.notifySettings?.muteUntil || 0) > nowSec(),
    archived: Boolean(d.archived),
    unreadMark: Boolean(d.dialog?.unreadMark),
    date: d.message?.date || 0,
    preview: previewOf(d.message),
    isGroup: d.isGroup,
    isChannel: d.isChannel,
  });
}

// Discussions principales + archivées (champ « archived »)
export async function getDialogs(limit = 50) {
  const c = await createClient();
  const main = await c.getDialogs({ limit, folder: 0 });
  let archived = [];
  try {
    archived = await c.getDialogs({ limit: 100, folder: 1 });
  } catch {
    /* pas d'archive : on continue */
  }
  const seen = new Set();
  const out = [];
  for (const d of [...main, ...archived]) {
    if (!d.entity) continue;
    const m = mapDialog(d);
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    out.push(m);
  }
  return out;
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
  // Markdown simple -> entités Telegram (gras, italique, code, liens…)
  const [message, formattingEntities] = parseMarkdown(text);
  const opts = { message, formattingEntities };
  if (replyTo) opts.replyTo = replyTo;
  return c.sendMessage(entity, opts);
}

export async function sendFile(entity, file, caption = "", replyTo) {
  const c = await createClient();
  const opts = { file, caption, forceDocument: false };
  if (replyTo) opts.replyTo = replyTo;
  return c.sendFile(entity, opts);
}


// Envoi de plusieurs fichiers (albums de 10 max), avec progression et annulation.
// control = { canceled: false } : mettre control.canceled = true pour interrompre l'envoi.
const ALBUM_MAX = 10;
const isAlbumMedia = (f) => /^(image\/(jpeg|png|webp)|video\/)/.test(f.type || "");

export async function sendFiles(entity, files, { caption = "", replyTo, asFile = false, onProgress, control } = {}) {
  const c = await createClient();
  const list = Array.from(files);
  const chunk = (arr) => {
    const out = [];
    for (let i = 0; i < arr.length; i += ALBUM_MAX) out.push(arr.slice(i, i + ALBUM_MAX));
    return out;
  };
  let batches;
  if (asFile) batches = chunk(list);
  else {
    batches = [...chunk(list.filter(isAlbumMedia)), ...list.filter((f) => !isAlbumMedia(f)).map((f) => [f])];
  }
  const total = list.length;
  let done = 0;
  let first = true;
  const sent = [];
  for (const batch of batches) {
    if (control?.canceled) throw new Error("USER_CANCELED");
    let idx = -1;
    const cb = (p) => {
      if (p === 0) idx += 1;
      onProgress?.(Math.min(1, (done + Math.max(idx, 0) + p) / total));
    };
    // GramJS interrompt l'envoi quand cette propriété vaut true
    Object.defineProperty(cb, "isCanceled", { get: () => Boolean(control?.canceled) });
    const opts = {
      file: batch.length === 1 ? batch[0] : batch,
      caption: first ? caption : "",
      parseMode: MD,
      forceDocument: asFile,
      supportsStreaming: true,
      progressCallback: cb,
    };
    if (replyTo && first) opts.replyTo = replyTo;
    const res = await c.sendFile(entity, opts);
    (Array.isArray(res) ? res : [res]).forEach((m) => m && m.id && sent.push(m));
    done += batch.length;
    first = false;
  }
  return sent;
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
  const [clean, formattingEntities] = parseMarkdown(text);
  return c.editMessage(entity, { message: id, text: clean, formattingEntities });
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


/* ---------- Gestion des discussions ---------- */

export async function pinDialog(entity, pinned) {
  const c = await createClient();
  const peer = await c.getInputEntity(entity);
  return c.invoke(new Api.messages.ToggleDialogPin({ peer: new Api.InputDialogPeer({ peer }), pinned: Boolean(pinned) }));
}

// seconds : durée en secondes, 0 = réactiver, -1 = pour toujours
export async function muteDialog(entity, seconds) {
  const c = await createClient();
  const peer = await c.getInputEntity(entity);
  const muteUntil = seconds === 0 ? 0 : seconds < 0 ? MUTE_FOREVER : nowSec() + seconds;
  return c.invoke(
    new Api.account.UpdateNotifySettings({
      peer: new Api.InputNotifyPeer({ peer }),
      settings: new Api.InputPeerNotifySettings({ muteUntil }),
    })
  );
}

export async function markUnread(entity, unread) {
  const c = await createClient();
  const peer = await c.getInputEntity(entity);
  return c.invoke(new Api.messages.MarkDialogUnread({ peer: new Api.InputDialogPeer({ peer }), unread: Boolean(unread) }));
}

export async function archiveDialog(entity, archived) {
  const c = await createClient();
  const peer = await c.getInputEntity(entity);
  return c.invoke(new Api.folders.EditPeerFolders({ folderPeers: [new Api.InputFolderPeer({ peer, folderId: archived ? 1 : 0 })] }));
}

// Quitter un groupe/canal, ou supprimer une discussion privée (deleteForAll : aussi chez l'autre personne)
export async function leaveDialog(entity, { deleteForAll = false } = {}) {
  const c = await createClient();
  const peer = await c.getInputEntity(entity);
  if (entity.className === "Channel") {
    return c.invoke(new Api.channels.LeaveChannel({ channel: peer }));
  }
  if (entity.className === "Chat") {
    const me = await c.getInputEntity("me");
    await c.invoke(new Api.messages.DeleteChatUser({ chatId: entity.id, userId: me }));
  }
  // Efface l'historique (par paquets, jusqu'à ce que Telegram dise « terminé »)
  for (let i = 0; i < 30; i++) {
    let r;
    try {
      r = await c.invoke(new Api.messages.DeleteHistory({ peer, maxId: 0, revoke: Boolean(deleteForAll) }));
    } catch (e) {
      if (entity.className === "Chat") return; // groupe déjà quitté : rien d'autre à effacer
      throw e;
    }
    if (!r || !(Number(r.offset) > 0)) break;
  }
}

/* ---------- Contacts et recherche globale ---------- */

export async function getContacts() {
  const c = await createClient();
  const r = await c.invoke(new Api.contacts.GetContacts({ hash: returnBigInt(0) }));
  const users = (r.users || []).filter((u) => u.className === "User" && !u.deleted && !u.self);
  return users
    .map((u) => dialogFromEntity(u, { isContact: true }))
    .sort((a, b) => a.title.localeCompare(b.title, "fr", { sensitivity: "base" }));
}

// Recherche d'utilisateurs, groupes et canaux publics (par nom ou @pseudo)
export async function searchPeople(q, limit = 20) {
  const query = (q || "").trim().replace(/^@/, "");
  if (query.length < 3) return [];
  const c = await createClient();
  const r = await c.invoke(new Api.contacts.Search({ q: query, limit }));
  const ents = new Map([...(r.users || []), ...(r.chats || [])].map((e) => [String(utils.getPeerId(e)), e]));
  const mine = new Set((r.myResults || []).map((p) => String(utils.getPeerId(p))));
  const out = [];
  const seen = new Set();
  for (const p of [...(r.myResults || []), ...(r.results || [])]) {
    const id = String(utils.getPeerId(p));
    const e = ents.get(id);
    if (!e || seen.has(id)) continue;
    if (e.className === "UserEmpty" || e.className === "ChatEmpty" || e.deleted) continue;
    seen.add(id);
    out.push(dialogFromEntity(e, { mine: mine.has(id), username: e.username || "" }));
  }
  return out;
}

// Ouvre une discussion à partir d'un @pseudo
export async function resolveUsername(name) {
  const c = await createClient();
  const entity = await c.getEntity(String(name).replace(/^@/, ""));
  return dialogFromEntity(entity);
}

/* ---------- Dossiers ---------- */

const FOLDER_FLAGS = ["contacts", "nonContacts", "groups", "broadcasts", "bots", "excludeMuted", "excludeRead", "excludeArchived"];
const peerKey = (p) => String(utils.getPeerId(p));

export async function getFolders() {
  const c = await createClient();
  const r = await c.invoke(new Api.messages.GetDialogFilters());
  const list = Array.isArray(r) ? r : r.filters || [];
  return list
    .filter((f) => f.className === "DialogFilter")
    .map((f) => ({
      id: f.id,
      title: typeof f.title === "string" ? f.title : f.title?.text || "Dossier",
      emoticon: f.emoticon || "",
      flags: Object.fromEntries(FOLDER_FLAGS.map((k) => [k, Boolean(f[k])])),
      include: (f.includePeers || []).map(peerKey),
      exclude: (f.excludePeers || []).map(peerKey),
      pinned: (f.pinnedPeers || []).map(peerKey),
      raw: f,
    }));
}

function rebuildFilter(f, { title, includePeers, excludePeers, pinnedPeers }) {
  const base = {};
  for (const k of [...FOLDER_FLAGS, "titleNoanimate"]) if (f[k]) base[k] = true;
  if (f.emoticon) base.emoticon = f.emoticon;
  if (f.color !== undefined && f.color !== null) base.color = f.color;
  return new Api.DialogFilter({
    ...base,
    id: f.id,
    title: title ?? f.title,
    pinnedPeers: pinnedPeers ?? f.pinnedPeers ?? [],
    includePeers: includePeers ?? f.includePeers ?? [],
    excludePeers: excludePeers ?? f.excludePeers ?? [],
  });
}

// Ajoute (inside = true) ou retire une discussion d'un dossier existant
export async function setChatInFolder(folder, entity, inside) {
  const c = await createClient();
  const f = folder.raw;
  const peer = await c.getInputEntity(entity);
  const key = peerKey(peer);
  const without = (arr) => (arr || []).filter((p) => peerKey(p) !== key);
  const includePeers = inside ? [...without(f.includePeers), peer] : without(f.includePeers);
  const excludePeers = inside ? without(f.excludePeers) : [...without(f.excludePeers), peer];
  const pinnedPeers = inside ? f.pinnedPeers : without(f.pinnedPeers);
  const filter = rebuildFilter(f, { includePeers, excludePeers, pinnedPeers });
  return c.invoke(new Api.messages.UpdateDialogFilter({ id: f.id, filter }));
}

export async function createFolder(title, entity) {
  const c = await createClient();
  const existing = await getFolders();
  let id = 2;
  while (existing.some((x) => x.id === id) && id < 255) id += 1;
  const peers = entity ? [await c.getInputEntity(entity)] : [];
  const filter = new Api.DialogFilter({
    id,
    title: new Api.TextWithEntities({ text: title.slice(0, 12), entities: [] }),
    pinnedPeers: [],
    includePeers: peers,
    excludePeers: [],
  });
  await c.invoke(new Api.messages.UpdateDialogFilter({ id, filter }));
  return id;
}

export async function deleteFolder(id) {
  const c = await createClient();
  return c.invoke(new Api.messages.UpdateDialogFilter({ id }));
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
    }
  };
  const ev = new Raw({});
  c.addEventHandler(wrapped, ev);
  return () => c.removeEventHandler(wrapped, ev);
}
