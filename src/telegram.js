import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions";
import { NewMessage } from "telegram/events";
import { EditedMessage } from "telegram/events/EditedMessage";
import { DeletedMessage } from "telegram/events/DeletedMessage";
import { Raw } from "telegram/events/Raw";
import { generateRandomBigInt } from "telegram/Helpers";
import bigInt from "big-integer";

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
    connectionRetries: 3,
    useWSS: true,
    requestRetries: 2,
    downloadRetries: 1,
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
    readInboxMaxId: d.dialog?.readInboxMaxId || 0, // dernier message lu : sert à trouver le premier non-lu
    topId: d.message?.id || 0,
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
  if (m.sticker) {
    const alt = m.sticker.attributes?.find((a) => a.alt)?.alt;
    return `${alt || ""} Sticker`.trim();
  }
  if (m.gif) return "GIF";
  if (m.photo) return "📷 Photo";
  if (m.video) return "🎬 Vidéo";
  if (m.voice) return "🎤 Message vocal";
  if (m.sticker) return "Sticker";
  if (m.document) return "📎 Fichier";
  return "Message";
}

// offsetId : charge les messages plus anciens que cet id (défilement vers le haut)
export async function getMessages(entity, limit = 20, offsetId = 0) {
  const c = await createClient();
  const opts = { limit: Math.min(40, Math.max(1, Number(limit) || 20)) };
  if (offsetId) opts.offsetId = offsetId;
  const msgs = await c.getMessages(entity, opts);
  return Array.from(msgs).reverse();
}

// Messages plus RÉCENTS que afterId (du plus ancien au plus récent)
export async function getMessagesAfter(entity, afterId, limit = 20) {
  const c = await createClient();
  const msgs = await c.getMessages(entity, { limit: Math.min(40, Math.max(1, Number(limit) || 20)), offsetId: afterId, reverse: true });
  return Array.from(msgs)
    .filter((m) => m && m.id > afterId)
    .sort((a, b) => a.id - b.id);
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
  if (!blob || !blob.size) throw new Error("Le message vocal est vide.");
  const type = (blob.type || "audio/webm").split(";")[0].toLowerCase();
  const ext = type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : type.includes("wav") ? "wav" : "webm";
  const file = new File([blob], `vocal.${ext}`, { type });
  const opts = {
    file,
    mimeType: type,
    voiceNote: true,
    forceDocument: false,
    workers: 1,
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
    } else if (cn === "UpdateStory" || cn === "UpdateReadStories") {
      handler({ type: "stories" });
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

// ======================================================================
//  Contacts, recherche, statuts (stories), profil, appareils, groupes
// ======================================================================

export async function getContacts() {
  const c = await createClient();
  const r = await c.invoke(new Api.contacts.GetContacts({ hash: bigInt(0) }));
  return (r.users || []).filter((u) => u.className === "User" && !u.deleted);
}

// Recherche publique (utilisateurs, groupes et canaux par nom ou pseudo)
export async function searchPublic(q) {
  const c = await createClient();
  const r = await c.invoke(new Api.contacts.Search({ q, limit: 20 }));
  return [...(r.users || []), ...(r.chats || [])].filter((e) => !e.deleted && !e.min);
}

export function entityName(e) {
  if (!e) return "Inconnu";
  if (e.className === "User") return [e.firstName, e.lastName].filter(Boolean).join(" ") || e.username || "Utilisateur";
  return e.title || "Sans nom";
}

// Construit une "discussion" à partir d'une entité (contact, résultat de recherche, soi-même)
export function dialogFromEntity(e, titleOverride) {
  let id;
  if (e.className === "User") id = String(e.id);
  else if (e.className === "Channel") id = `-100${e.id}`;
  else id = `-${e.id}`;
  return {
    id,
    entity: e,
    title: titleOverride || entityName(e),
    unread: 0,
    pinned: false,
    date: 0,
    preview: "",
    isGroup: e.className === "Chat" || (e.className === "Channel" && !!e.megagroup),
    isChannel: e.className === "Channel",
    isUser: e.className === "User",
    isBot: Boolean(e.bot),
    isContact: Boolean(e.contact),
    muted: false,
  };
}

export async function markAllRead(dialogs) {
  const c = await createClient();
  for (const d of dialogs) {
    if (d.unread > 0) {
      try {
        await c.markAsRead(d.entity);
      } catch {}
    }
  }
}

// --- Statuts (stories) ---
export async function getStories() {
  const c = await createClient();
  const r = await c.invoke(new Api.stories.GetAllStories({}));
  if (!r.peerStories) return [];
  const ents = new Map();
  for (const e of [...(r.users || []), ...(r.chats || [])]) {
    ents.set((e.className === "User" ? "u" : "c") + e.id, e);
  }
  const keyOf = (p) => (p.userId !== undefined ? "u" + p.userId : p.channelId !== undefined ? "c" + p.channelId : "c" + p.chatId);
  return r.peerStories
    .map((ps) => {
      const key = keyOf(ps.peer);
      const entity = ents.get(key);
      const items = (ps.stories || [])
        .filter((s) => s.className === "StoryItem")
        .map((s) => ({
          id: s.id,
          date: s.date,
          expireDate: s.expireDate,
          caption: s.caption || "",
          media: s.media,
          out: !!s.out,
          peerKey: key,
        }));
      const maxReadId = ps.maxReadId || 0;
      return {
        key,
        entity,
        name: entityName(entity),
        mine: Boolean(entity?.self),
        items,
        maxReadId,
        unread: items.some((i) => i.id > maxReadId),
      };
    })
    .filter((g) => g.entity && g.items.length);
}

export async function readStory(entity, maxId) {
  try {
    const c = await createClient();
    await c.invoke(new Api.stories.ReadStories({ peer: entity, maxId }));
  } catch {}
}

const storyCache = new Map();
export async function loadStoryMedia(story) {
  const key = `${story.peerKey}_${story.id}`;
  if (storyCache.has(key)) return storyCache.get(key);
  const c = await createClient();
  const buf = await c.downloadMedia(story.media);
  if (!buf || !buf.length) return null;
  const mime = story.media.document?.mimeType || "";
  const isVideo = story.media.className === "MessageMediaDocument" && mime.startsWith("video/");
  const url = URL.createObjectURL(new Blob([buf], { type: isVideo ? mime : "image/jpeg" }));
  const res = { url, isVideo };
  storyCache.set(key, res);
  return res;
}

function videoMeta(file) {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      resolve({ duration: v.duration || 1, w: v.videoWidth || 720, h: v.videoHeight || 1280 });
      URL.revokeObjectURL(url);
    };
    v.onerror = () => resolve({ duration: 1, w: 720, h: 1280 });
    v.src = url;
  });
}

export async function postStory(file, caption = "") {
  const c = await createClient();
  const uploaded = await c.uploadFile({ file, workers: 1 });
  let media;
  if (file.type.startsWith("video/")) {
    const m = await videoMeta(file);
    media = new Api.InputMediaUploadedDocument({
      file: uploaded,
      mimeType: file.type,
      attributes: [new Api.DocumentAttributeVideo({ duration: m.duration, w: m.w, h: m.h, supportsStreaming: true })],
    });
  } else {
    media = new Api.InputMediaUploadedPhoto({ file: uploaded });
  }
  await c.invoke(
    new Api.stories.SendStory({
      peer: new Api.InputPeerSelf(),
      media,
      caption,
      privacyRules: [new Api.InputPrivacyValueAllowAll()],
      randomId: generateRandomBigInt(),
      period: 86400,
    })
  );
}

export async function deleteStory(id) {
  const c = await createClient();
  await c.invoke(new Api.stories.DeleteStories({ peer: new Api.InputPeerSelf(), id: [id] }));
}

// --- Profil ---
export async function updateProfile({ firstName, lastName, about }) {
  const c = await createClient();
  await c.invoke(new Api.account.UpdateProfile({ firstName, lastName, about }));
}

export async function updateUsername(username) {
  const c = await createClient();
  await c.invoke(new Api.account.UpdateUsername({ username }));
}

export async function uploadProfilePhoto(file) {
  const c = await createClient();
  const uploaded = await c.uploadFile({ file, workers: 1 });
  await c.invoke(new Api.photos.UploadProfilePhoto({ file: uploaded }));
}

export function clearAvatarCache(entity) {
  mediaCache.delete(`avatar_${entity.id}`);
}

// --- Appareils connectés ---
export async function getSessions() {
  const c = await createClient();
  const r = await c.invoke(new Api.account.GetAuthorizations());
  return (r.authorizations || []).map((a) => ({
    hash: a.hash,
    current: !!a.current,
    device: a.deviceModel,
    platform: a.platform,
    app: a.appName,
    country: a.country,
    date: a.dateActive,
  }));
}

export async function endSession(hash) {
  const c = await createClient();
  await c.invoke(new Api.account.ResetAuthorization({ hash }));
}

// --- Création de groupes et de canaux ---
export async function createGroup(title, users) {
  const c = await createClient();
  const r = await c.invoke(new Api.messages.CreateChat({ users, title }));
  const upd = r.updates || r;
  const chat = upd.chats?.[0];
  return chat ? `-${chat.id}` : null;
}

export async function createChannel(title, about = "") {
  const c = await createClient();
  const r = await c.invoke(new Api.channels.CreateChannel({ title, about, broadcast: true }));
  const chat = r.chats?.[0];
  return chat ? `-100${chat.id}` : null;
}



// --- Gestion des groupes : membres, rôles et invitations ---
export async function getGroupMembers(entity, limit = 200) {
  const c = await createClient();
  let participants = [];
  let users = [];
  if (entity.className === "Channel") {
    const r = await c.invoke(new Api.channels.GetParticipants({ channel: entity, filter: new Api.ChannelParticipantsRecent(), offset: 0, limit, hash: bigInt(0) }));
    participants = r.participants || []; users = r.users || [];
  } else if (entity.className === "Chat") {
    const r = await c.invoke(new Api.messages.GetFullChat({ chatId: entity.id }));
    participants = r.fullChat?.participants?.participants || []; users = r.users || [];
  } else return [];
  const byId = new Map(users.map((u) => [String(u.id), u]));
  return participants.map((participant) => {
    const userId = participant.userId ?? participant.peer?.userId;
    const user = byId.get(String(userId));
    if (!user) return null;
    const roleClass = participant.className || "";
    return { user, id: String(user.id), name: entityName(user), role: /Creator/.test(roleClass) ? "Créateur" : /Admin/.test(roleClass) ? "Administrateur" : "Membre", canManage: /Creator/.test(roleClass) };
  }).filter(Boolean);
}

export async function addGroupMembers(entity, users) {
  const c = await createClient();
  if (!users?.length) throw new Error("Sélectionnez au moins un contact.");
  if (entity.className === "Channel") return c.invoke(new Api.channels.InviteToChannel({ channel: entity, users }));
  if (entity.className === "Chat") {
    for (const user of users) await c.invoke(new Api.messages.AddChatUser({ chatId: entity.id, userId: user, fwdLimit: 0 }));
    return true;
  }
  throw new Error("Cette discussion n'est pas un groupe.");
}

export async function removeGroupMember(entity, user) {
  const c = await createClient();
  if (entity.className === "Channel") {
    await c.invoke(new Api.channels.EditBanned({ channel: entity, participant: user, bannedRights: new Api.ChatBannedRights({ untilDate: 0, viewMessages: true }) }));
    // Telegram exige de lever immédiatement l'interdiction après l'expulsion,
    // sinon le membre serait banni et ne pourrait plus rejoindre le groupe.
    return c.invoke(new Api.channels.EditBanned({ channel: entity, participant: user, bannedRights: new Api.ChatBannedRights({ untilDate: 0 }) }));
  }
  if (entity.className === "Chat") return c.invoke(new Api.messages.DeleteChatUser({ chatId: entity.id, userId: user }));
  throw new Error("Cette discussion n'est pas un groupe.");
}

export async function setGroupAdmin(entity, user, promote) {
  const c = await createClient();
  if (entity.className === "Channel") return c.invoke(new Api.channels.EditAdmin({ channel: entity, userId: user, adminRights: new Api.ChatAdminRights({ changeInfo: !!promote, postMessages: false, editMessages: false, deleteMessages: !!promote, banUsers: !!promote, inviteUsers: !!promote, pinMessages: !!promote, addAdmins: false, anonymous: false, manageCall: !!promote, other: false }), rank: promote ? "Admin" : "" }));
  if (entity.className === "Chat") return c.invoke(new Api.messages.EditChatAdmin({ chatId: entity.id, userId: user, isAdmin: !!promote }));
  throw new Error("Cette discussion ne permet pas cette opération.");
}

export async function getGroupInviteLink(entity) {
  const c = await createClient();
  const r = await c.invoke(new Api.messages.ExportChatInvite({ peer: entity }));
  if (!r.link) throw new Error("Telegram n'a pas fourni de lien d'invitation.");
  return r.link;
}

// ======================================================================
//  Stickers et GIF
// ======================================================================

const docMedia = (doc) => new Api.MessageMediaDocument({ document: doc });

// Packs de stickers de l'utilisateur (sans les packs d'emojis personnalisés)
export async function getStickerSets() {
  const c = await createClient();
  const r = await c.invoke(new Api.messages.GetAllStickers({ hash: bigInt(0) }));
  return (r.sets || [])
    .filter((s) => !s.archived && !s.emojis)
    .map((s) => ({
      id: s.id,
      accessHash: s.accessHash,
      title: s.title,
      count: s.count,
      animated: !!s.animated,
      videos: !!s.videos,
    }));
}

const setCache = new Map();
export async function getStickerSet(set) {
  const key = String(set.id);
  if (setCache.has(key)) return setCache.get(key);
  const c = await createClient();
  const r = await c.invoke(
    new Api.messages.GetStickerSet({
      stickerset: new Api.InputStickerSetID({ id: set.id, accessHash: set.accessHash }),
      hash: 0,
    })
  );
  const docs = r.documents || [];
  setCache.set(key, docs);
  return docs;
}

export async function getRecentStickers() {
  const c = await createClient();
  const r = await c.invoke(new Api.messages.GetRecentStickers({ hash: bigInt(0) }));
  return r.stickers || [];
}

export async function getSavedGifs() {
  const c = await createClient();
  const r = await c.invoke(new Api.messages.GetSavedGifs({ hash: bigInt(0) }));
  return r.gifs || [];
}

// Recherche de GIF via le bot officiel @gif de Telegram
export async function searchGifs(query, entity) {
  const c = await createClient();
  const bot = await c.getInputEntity("gif");
  const r = await c.invoke(new Api.messages.GetInlineBotResults({ bot, peer: entity, query, offset: "" }));
  return (r.results || []).filter((x) => x.className === "BotInlineMediaResult" && x.document).map((x) => x.document);
}

// Envoie un sticker ou un GIF déjà connu de Telegram
export async function sendDocument(entity, doc, replyTo) {
  const c = await createClient();
  const opts = { file: doc };
  if (replyTo) opts.replyTo = replyTo;
  return c.sendFile(entity, opts);
}

// Miniatures (petites files d'attente pour ne pas saturer la connexion)
let activeThumbs = 0;
const thumbWaiters = [];
async function withSlot(fn) {
  if (activeThumbs >= 4) await new Promise((r) => thumbWaiters.push(r));
  activeThumbs++;
  try {
    return await fn();
  } finally {
    activeThumbs--;
    thumbWaiters.shift()?.();
  }
}

const docCache = new Map();
export async function loadDocThumb(doc) {
  const key = "t" + doc.id;
  if (docCache.has(key)) return docCache.get(key);
  const url = await withSlot(async () => {
    const c = await createClient();
    const sizes = (doc.thumbs || []).filter((t) => t.className === "PhotoSize");
    const params = sizes.length ? { thumb: sizes[sizes.length - 1] } : doc.thumbs?.length ? { thumb: 0 } : undefined;
    const buf = await c.downloadMedia(docMedia(doc), params);
    if (!buf || !buf.length) return null;
    return URL.createObjectURL(new Blob([buf], { type: doc.mimeType === "image/webp" ? "image/webp" : "image/jpeg" }));
  });
  docCache.set(key, url);
  return url;
}

// Octets bruts d'un média de message (sert aux stickers animés .tgs)
const bytesCache = new Map();
export async function loadMediaBytes(message) {
  const key = `${message.chatId}_${message.id}`;
  if (bytesCache.has(key)) return bytesCache.get(key);
  const c = await createClient();
  const buf = await c.downloadMedia(message);
  bytesCache.set(key, buf);
  return buf;
}
