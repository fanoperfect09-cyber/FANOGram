import { TelegramClient, Api } from "telegram";
import { CustomFile } from "telegram/client/uploads";
import { Buffer } from "buffer";
import { StringSession } from "telegram/sessions";
import { NewMessage } from "telegram/events";
import { EditedMessage } from "telegram/events/EditedMessage";
import { DeletedMessage } from "telegram/events/DeletedMessage";
import { Raw } from "telegram/events/Raw";
import { generateRandomBigInt } from "telegram/Helpers";
import bigInt from "big-integer";
import { getStoredSession, storeSession, wipeLocalSession, getParked, setParked } from "./security.js";
import { idbGet, idbSet } from "./idb.js";
import { prepareFile, prepareProfilePhoto } from "./media.js";
import { locale } from "./i18n.js";

const API_ID = Number(import.meta.env.VITE_TG_API_ID);
const API_HASH = import.meta.env.VITE_TG_API_HASH;

export const configOk = Boolean(API_ID) && Boolean(API_HASH);

let client = null;

export function getClient() {
  return client;
}

export async function createClient() {
  if (client) return client;
  // Session lue via security.js : en clair, ou déchiffrée par le code PIN
  const saved = getStoredSession();
  client = new TelegramClient(new StringSession(saved), API_ID, API_HASH, {
    connectionRetries: 5,
    useWSS: true,
    // Respecte les « FLOOD_WAIT » de Telegram : on attend (jusqu'à 60 s) au lieu de réessayer en boucle
    floodSleepThreshold: 60,
    appVersion: "FANOGram 1.0",
  });
  await client.connect();
  return client;
}

export function saveSession() {
  if (client) return storeSession(client.session.save());
}

// Coupe la connexion en mémoire (PIN oublié : la session locale a été effacée)
export async function resetClient() {
  try {
    if (client) await client.disconnect();
  } catch {}
  client = null;
}

// Session en cours, pour activer le code PIN (chiffrement)
export function currentSessionString() {
  return client ? client.session.save() : "";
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

// Déconnecte le compte actuel. S'il y a d'autres comptes rangés, le premier est repris et la fonction renvoie "switched"
// (la page doit alors être rechargée).
export async function logout() {
  try {
    if (client) await client.invoke(new Api.auth.LogOut());
  } catch {}
  try {
    if (client) await client.disconnect();
  } catch {}
  client = null;
  const parked = await getParked();
  if (parked.length) {
    const next = parked.shift();
    await setParked(parked);
    await storeSession(next.session);
    return "switched";
  }
  wipeLocalSession();
  return "none";
}

// ----- Plusieurs comptes Telegram sur le même appareil -----
export async function listAccounts() {
  const parked = await getParked();
  return parked.map(({ id, label }) => ({ id, label }));
}

async function parkCurrent() {
  if (!client) return;
  let id = "";
  let label = "Compte";
  try {
    const me = await client.getMe();
    id = String(me.id);
    label = entityName(me) + (me.username ? ` (@${me.username})` : "");
  } catch {}
  const session = client.session.save();
  if (!session) return;
  const parked = (await getParked()).filter((a) => !id || a.id !== id);
  parked.push({ id, label, session });
  await setParked(parked);
}

// Range le compte actuel et ouvre l'écran de connexion pour en ajouter un autre
export async function addAccount() {
  await parkCurrent();
  await storeSession("");
  await resetClient();
}

// Range le compte actuel et reprend le compte « id »
export async function switchAccount(id) {
  const parked = await getParked();
  const target = parked.find((a) => a.id === id);
  if (!target) return false;
  const rest = parked.filter((a) => a.id !== id);
  await setParked(rest);
  // le compte actuel rejoint la liste (parkCurrent relit la liste mise à jour)
  await parkCurrent();
  await storeSession(target.session);
  await resetClient();
  return true;
}

// Depuis l'écran de connexion : abandonner l'ajout et revenir au dernier compte rangé
export async function cancelAddAccount() {
  const parked = await getParked();
  if (!parked.length) return false;
  const last = parked.pop();
  await setParked(parked);
  await storeSession(last.session);
  await resetClient();
  return true;
}

export async function removeAccount(id) {
  const parked = await getParked();
  const target = parked.find((a) => a.id === id);
  await setParked(parked.filter((a) => a.id !== id));
  return target;
}

// --- Connexion par QR code : l'utilisateur scanne avec Telegram sur son téléphone ---
// onQr(lien, expireTimestamp) est appelé à chaque nouveau QR (il change toutes les ~30 s).
export async function signInWithQr({ onQr, getPassword, isCancelled }) {
  const c = await createClient();
  await c.signInUserWithQrCode(
    { apiId: API_ID, apiHash: API_HASH },
    {
      qrCode: async ({ token, expires }) => {
        if (isCancelled()) throw new Error("QR_CANCELLED");
        onQr(`tg://login?token=${Buffer.from(token).toString("base64url")}`, expires);
      },
      password: async (hint) => getPassword(hint),
      onError: async (err) => {
        throw err;
      },
    }
  );
  await saveSession();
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
    isBroadcast: Boolean(d.isChannel && !d.isGroup), // canal (diffusion), pas un groupe
    archived: Boolean(folder),
    unreadMark: Boolean(d.dialog?.unreadMark), // « marqué comme non lu » à la main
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

const rawFilters = new Map(); // id -> filtre Telegram d'origine (pour pouvoir le modifier)

export async function getFolders() {
  const c = await createClient();
  const r = await c.invoke(new Api.messages.GetDialogFilters());
  const list = Array.isArray(r) ? r : r.filters || [];
  const keys = (arr) => (arr || []).map(peerKey).filter(Boolean);
  rawFilters.clear();
  list.forEach((f) => {
    if (f.className === "DialogFilter" || f.className === "DialogFilterChatlist") rawFilters.set(f.id, f);
  });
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
export async function getMessages(entity, limit = 40, offsetId = 0) {
  const c = await createClient();
  const opts = { limit };
  if (offsetId) opts.offsetId = offsetId;
  const msgs = await c.getMessages(entity, opts);
  return Array.from(msgs).reverse();
}

// Messages plus RÉCENTS que afterId (du plus ancien au plus récent)
export async function getMessagesAfter(entity, afterId, limit = 40) {
  const c = await createClient();
  const msgs = await c.getMessages(entity, { limit, offsetId: afterId, reverse: true });
  return Array.from(msgs)
    .filter((m) => m && m.id > afterId)
    .sort((a, b) => a.id - b.id);
}

export async function getMessagesByIds(entity, ids) {
  const c = await createClient();
  const msgs = await c.getMessages(entity, { ids });
  return Array.from(msgs).filter(Boolean);
}

// --- Sondages, position et partage de contacts ---
async function sendStructuredMedia(entity, media, replyTo) {
  const c = await createClient();
  const peer = await c.getInputEntity(entity);
  const request = new Api.messages.SendMedia({
    peer,
    media,
    message: "",
    randomId: generateRandomBigInt(),
    ...(replyTo ? { replyToMsgId: replyTo } : {}),
  });
  const result = await c.invoke(request);
  return c._getResponseMessage(request, result, entity);
}

export async function sendPoll(entity, question, choices, multipleChoice = false, replyTo) {
  const cleanQuestion = String(question || "").trim();
  const answers = (choices || []).map((v) => String(v || "").trim()).filter(Boolean);
  if (!cleanQuestion) throw new Error("Écris une question pour le sondage.");
  if (answers.length < 2 || answers.length > 10) throw new Error("Un sondage doit avoir entre 2 et 10 réponses.");
  if (new Set(answers.map((v) => v.toLocaleLowerCase())).size !== answers.length) throw new Error("Les réponses du sondage doivent être différentes.");
  const poll = new Api.Poll({
    id: generateRandomBigInt(),
    question: cleanQuestion,
    answers: answers.map((text, i) => new Api.PollAnswer({ text, option: Buffer.from([i]) })),
    publicVoters: false,
    multipleChoice: Boolean(multipleChoice),
    quiz: false,
  });
  return sendStructuredMedia(entity, new Api.InputMediaPoll({ poll }), replyTo);
}

export async function votePoll(entity, messageId, options) {
  const c = await createClient();
  return c.invoke(new Api.messages.SendVote({
    peer: await c.getInputEntity(entity),
    msgId: messageId,
    options: (Array.isArray(options) ? options : [options]).map((v) => Buffer.from(v)),
  }));
}

export async function sendLocation(entity, latitude, longitude, replyTo) {
  const lat = Number(latitude);
  const long = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(long) || Math.abs(lat) > 90 || Math.abs(long) > 180) {
    throw new Error("La position reçue n'est pas valide.");
  }
  return sendStructuredMedia(entity, new Api.InputMediaGeoPoint({
    geoPoint: new Api.InputGeoPoint({ lat, long }),
  }), replyTo);
}

export async function sendContact(entity, contact, replyTo) {
  const phone = String(contact?.phone || "").trim();
  const firstName = String(contact?.firstName || contact?.first_name || "Contact").trim();
  const lastName = String(contact?.lastName || contact?.last_name || "").trim();
  if (!phone) throw new Error("Ce contact ne possède pas de numéro partageable.");
  return sendStructuredMedia(entity, new Api.InputMediaContact({
    phoneNumber: phone,
    firstName: firstName || "Contact",
    lastName,
    vcard: "",
  }), replyTo);
}

export async function sendText(entity, text, replyTo) {
  const c = await createClient();
  const opts = { message: text };
  if (replyTo) opts.replyTo = replyTo;
  return c.sendMessage(entity, opts);
}

// Envoie un ou plusieurs fichiers (photos, vidéos, documents) avec légende et progression.
// items = [{ file: File, asFile?: boolean }] ; renvoie la liste des messages envoyés.
export async function sendFiles(entity, files, { caption = "", replyTo, asFile = false, onProgress } = {}) {
  const c = await createClient();
  const prepared = [];
  for (const f of files) prepared.push(await prepareFile(f, { asFile }));
  const sent = [];
  const progressCallback = (p) => onProgress && onProgress(typeof p === "number" ? p : Number(p) || 0);
  const albumable = prepared.length > 1 && prepared.length <= 10 && prepared.every((p) => p.kind === "photo");
  if (albumable) {
    const opts = { file: prepared.map((p) => p.file), caption, forceDocument: false, progressCallback };
    if (replyTo) opts.replyTo = replyTo;
    const r = await c.sendFile(entity, opts);
    return Array.isArray(r) ? r : [r];
  }
  for (let i = 0; i < prepared.length; i++) {
    const p = prepared[i];
    const opts = { file: p.file, caption: i === 0 ? caption : "", workers: 1, progressCallback, ...p.opts };
    if (replyTo && i === 0) opts.replyTo = replyTo;
    sent.push(await c.sendFile(entity, opts));
  }
  return sent;
}

export async function sendFile(entity, file, caption = "", replyTo) {
  const r = await sendFiles(entity, [file], { caption, replyTo });
  return r[0];
}

// Message vocal : { bytes: Uint8Array (Ogg/Opus), mime, seconds, waveform } ou, en secours, un Blob.
export async function sendVoice(entity, voice, duration, replyTo) {
  const c = await createClient();
  let buffer;
  let mimeType;
  let waveform;
  let seconds = duration;
  if (voice && voice.bytes) {
    buffer = Buffer.from(voice.bytes);
    mimeType = voice.mime || "audio/ogg";
    waveform = voice.waveform;
    seconds = voice.seconds || duration;
  } else {
    if (!voice || !voice.size) throw new Error("Le message vocal est vide.");
    mimeType = (voice.type || "audio/webm").split(";")[0].toLowerCase();
    buffer = Buffer.from(await voice.arrayBuffer());
  }
  const ext = mimeType.includes("ogg") ? "ogg" : mimeType.includes("mp4") ? "m4a" : "webm";
  const file = new CustomFile(`voice.${ext}`, buffer.length, "", buffer);
  const attr = { voice: true, duration: Math.max(1, Math.round(seconds)) };
  if (waveform) attr.waveform = Buffer.from(waveform);
  const opts = {
    file,
    mimeType,
    voiceNote: true,
    forceDocument: false,
    workers: 1,
    attributes: [new Api.DocumentAttributeAudio(attr)],
  };
  if (replyTo) opts.replyTo = replyTo;
  return c.sendFile(entity, opts);
}

// Message vidéo rond (carré, 60 s max). Telegram attend du MP4 ; en WebM il peut s'afficher comme une vidéo normale.
export async function sendVideoNote(entity, vn, replyTo) {
  const c = await createClient();
  const buffer = Buffer.from(vn.bytes);
  const mp4 = (vn.mime || "").includes("mp4");
  const file = new CustomFile(`video_note.${mp4 ? "mp4" : "webm"}`, buffer.length, "", buffer);
  const opts = {
    file,
    mimeType: vn.mime || "video/mp4",
    videoNote: true,
    forceDocument: false,
    supportsStreaming: true,
    workers: 1,
    attributes: [
      new Api.DocumentAttributeVideo({
        roundMessage: true,
        supportsStreaming: true,
        duration: Math.max(1, Math.round(vn.seconds)),
        w: vn.size,
        h: vn.size,
      }),
    ],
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
        ? `vu à ${d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })}`
        : `vu le ${d.toLocaleDateString(locale(), { day: "2-digit", month: "2-digit" })}`;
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
// Choisit une miniature de taille raisonnable (≤ 720 px) au lieu de télécharger la photo complète
function bestThumb(message) {
  const sizes = message.photo?.sizes || message.document?.thumbs || [];
  const ok = sizes.filter((s) => s.className === "PhotoSize" && s.w);
  let pick = null;
  for (const s of ok) if (s.w <= 720 && (!pick || s.w > pick.w)) pick = s;
  if (!pick && ok.length) pick = ok.reduce((a, b) => (a.w < b.w ? a : b));
  return pick;
}

export async function loadThumb(message) {
  const key = `${message.chatId}_${message.id}`;
  if (mediaCache.has(key)) return mediaCache.get(key);
  const dkey = `thumb_${key}`;
  try {
    const saved = await idbGet(dkey);
    if (saved?.blob && Date.now() - saved.at < 7 * 86400000) {
      const url = URL.createObjectURL(saved.blob);
      mediaCache.set(key, url);
      return url;
    }
  } catch {}
  const c = await createClient();
  const buf = await c.downloadMedia(message, { thumb: bestThumb(message) || 0 });
  if (!buf || !buf.length) return null;
  const blob = new Blob([buf], { type: "image/jpeg" });
  idbSet(dkey, { blob, at: Date.now() }).catch?.(() => {});
  const url = URL.createObjectURL(blob);
  mediaCache.set(key, url);
  return url;
}

export async function loadAvatar(entity) {
  const key = `avatar_${entity.id}`;
  if (mediaCache.has(key)) return mediaCache.get(key);
  try {
    // 1) copie gardée sur l'appareil (valable 7 jours) : évite de retélécharger toutes les photos
    const saved = await idbGet(key);
    if (saved?.blob && Date.now() - saved.at < 7 * 86400000) {
      const url = URL.createObjectURL(saved.blob);
      mediaCache.set(key, url);
      return url;
    }
    // 2) sinon, téléchargement depuis Telegram
    const c = await createClient();
    const buf = await c.downloadProfilePhoto(entity, { isBig: false });
    if (!buf || !buf.length) {
      mediaCache.set(key, null);
      return null;
    }
    const blob = new Blob([buf], { type: "image/jpeg" });
    idbSet(key, { blob, at: Date.now() });
    const url = URL.createObjectURL(blob);
    mediaCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

export async function downloadFile(message, onProgress) {
  const c = await createClient();
  const buf = await c.downloadMedia(message, { progressCallback: progressFn(onProgress) });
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
function progressFn(cb) {
  if (!cb) return undefined;
  return (done, total) => {
    try {
      const t = Number(total.toString());
      if (t > 0) cb(Math.min(99, Math.round((Number(done.toString()) / t) * 100)));
    } catch {}
  };
}

export async function loadFullMedia(message, onProgress) {
  const key = `full_${message.chatId}_${message.id}`;
  if (fullCache.has(key)) return fullCache.get(key);
  const c = await createClient();
  const buf = await c.downloadMedia(message, { progressCallback: progressFn(onProgress) });
  if (!buf || !buf.length) return null;
  let type = message.photo ? "image/jpeg" : message.file?.mimeType || "application/octet-stream";
  // Les vocaux ogg/opus sont parfois annoncés « application/ogg » : Chrome Android veut « audio/ogg »
  if (/ogg|opus/.test(type) && !type.startsWith("audio/")) type = "audio/ogg";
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
    isBroadcast: e.className === "Channel" && !e.megagroup,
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
      // petite pause entre deux demandes pour ne pas déclencher la limite anti-abus de Telegram
      await new Promise((r) => setTimeout(r, 200));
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
  let custom;
  try {
    custom = await prepareProfilePhoto(file);
  } catch {
    throw new Error("Cette image n'est pas lisible. Choisissez une photo JPG ou PNG.");
  }
  const uploaded = await c.uploadFile({ file: custom, workers: 1 });
  await c.invoke(new Api.photos.UploadProfilePhoto({ file: uploaded }));
}

export async function deleteProfilePhotos() {
  const c = await createClient();
  const r = await c.invoke(new Api.photos.GetUserPhotos({ userId: "me", offset: 0, maxId: bigInt(0), limit: 1 }));
  const list = (r.photos || []).filter((p) => p.className === "Photo");
  if (list.length) {
    await c.invoke(
      new Api.photos.DeletePhotos({
        id: list.map((p) => new Api.InputPhoto({ id: p.id, accessHash: p.accessHash, fileReference: p.fileReference })),
      })
    );
  }
}

export function clearAvatarCache(entity) {
  mediaCache.delete(`avatar_${entity.id}`);
  idbSet(`avatar_${entity.id}`, null); // copie gardée sur l'appareil, sinon l'ancienne photo revient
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

// Termine toutes les sessions sauf celle de cet appareil
export async function endOtherSessions() {
  const list = await getSessions();
  for (const s of list) {
    if (!s.current) {
      await endSession(s.hash);
      await new Promise((r) => setTimeout(r, 200));
    }
  }
}

// Durée d'inactivité (en jours) après laquelle Telegram ferme tout seul les sessions inutilisées
export async function getSessionTtl() {
  const c = await createClient();
  const r = await c.invoke(new Api.account.GetAuthorizations());
  return r.authorizationTtlDays;
}
export async function setSessionTtl(days) {
  const c = await createClient();
  await c.invoke(new Api.account.SetAuthorizationTTL({ authorizationTtlDays: days }));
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

// ======================================================================
//  Étape 4 : gestion des discussions (non lu, quitter, dossiers…)
// ======================================================================

export async function setUnreadMark(entity, unread) {
  const c = await createClient();
  const peer = await inputPeerOf(entity);
  await c.invoke(new Api.messages.MarkDialogUnread({ peer: new Api.InputDialogPeer({ peer }), unread: Boolean(unread) }));
}

export async function markDialogRead(entity) {
  const c = await createClient();
  const peer = await inputPeerOf(entity);
  try {
    await c.invoke(new Api.messages.MarkDialogUnread({ peer: new Api.InputDialogPeer({ peer }), unread: false }));
  } catch {}
  await c.markAsRead(entity);
}

// seconds : 0 = réactiver, -1 = pour toujours, sinon durée en secondes
export async function setMuteFor(entity, seconds) {
  const c = await createClient();
  const peer = await inputPeerOf(entity);
  const muteUntil = seconds === 0 ? 0 : seconds < 0 ? 2147483647 : Math.floor(Date.now() / 1000) + seconds;
  await c.invoke(
    new Api.account.UpdateNotifySettings({
      peer: new Api.InputNotifyPeer({ peer }),
      settings: new Api.InputPeerNotifySettings({ muteUntil }),
    })
  );
}

// Quitter un groupe / un canal, ou supprimer une discussion privée (forAll : aussi chez l'autre personne)
export async function leaveDialog(entity, forAll = false) {
  const c = await createClient();
  if (entity.className === "Channel") {
    await c.invoke(new Api.channels.LeaveChannel({ channel: entity }));
    return;
  }
  if (entity.className === "Chat") {
    await c.invoke(new Api.messages.DeleteChatUser({ chatId: entity.id, userId: new Api.InputUserSelf() }));
  }
  const peer = await inputPeerOf(entity);
  let more = true;
  let guard = 0;
  while (more && guard++ < 20) {
    const r = await c.invoke(new Api.messages.DeleteHistory({ peer, maxId: 0, revoke: entity.className === "User" && Boolean(forAll) }));
    more = r?.offset > 0;
  }
}

const textWithEntities = (text) => new Api.TextWithEntities({ text, entities: [] });

function rebuildFilter(f, patch) {
  const base = {
    id: f.id,
    title: f.title,
    emoticon: f.emoticon,
    color: f.color,
    pinnedPeers: f.pinnedPeers || [],
    includePeers: f.includePeers || [],
  };
  if (f.className === "DialogFilterChatlist") return new Api.DialogFilterChatlist({ ...base, ...patch });
  return new Api.DialogFilter({
    ...base,
    contacts: f.contacts,
    nonContacts: f.nonContacts,
    groups: f.groups,
    broadcasts: f.broadcasts,
    bots: f.bots,
    excludeMuted: f.excludeMuted,
    excludeRead: f.excludeRead,
    excludeArchived: f.excludeArchived,
    excludePeers: f.excludePeers || [],
    ...patch,
  });
}

const samePeer = (a, b) => peerKey(a) === peerKey(b) || String(a?.userId ?? a?.chatId ?? a?.channelId) === String(b?.userId ?? b?.chatId ?? b?.channelId);

// Ajoute ou retire une discussion d'un dossier
export async function setInFolder(folderId, entity, inside) {
  const c = await createClient();
  const f = rawFilters.get(folderId);
  if (!f) throw new Error("Dossier introuvable.");
  const peer = await inputPeerOf(entity);
  const without = (arr) => (arr || []).filter((p) => !samePeer(p, peer));
  const patch = { includePeers: without(f.includePeers), pinnedPeers: without(f.pinnedPeers) };
  if (f.className !== "DialogFilterChatlist") patch.excludePeers = without(f.excludePeers);
  if (inside) patch.includePeers = [...patch.includePeers, peer];
  else if (f.className !== "DialogFilterChatlist") patch.excludePeers = [...patch.excludePeers, peer];
  await c.invoke(new Api.messages.UpdateDialogFilter({ id: f.id, filter: rebuildFilter(f, patch) }));
}

export async function createFolder(title, entity) {
  const c = await createClient();
  const used = new Set([...rawFilters.keys()]);
  let id = 2;
  while (used.has(id)) id++;
  const peer = entity ? [await inputPeerOf(entity)] : [];
  await c.invoke(
    new Api.messages.UpdateDialogFilter({
      id,
      filter: new Api.DialogFilter({
        id,
        title: textWithEntities(title),
        pinnedPeers: [],
        includePeers: peer,
        excludePeers: [],
      }),
    })
  );
  return id;
}

export async function renameFolder(folderId, title) {
  const c = await createClient();
  const f = rawFilters.get(folderId);
  if (!f) throw new Error("Dossier introuvable.");
  await c.invoke(new Api.messages.UpdateDialogFilter({ id: f.id, filter: rebuildFilter(f, { title: textWithEntities(title) }) }));
}

export async function deleteFolder(folderId) {
  const c = await createClient();
  await c.invoke(new Api.messages.UpdateDialogFilter({ id: folderId }));
}

// ======================================================================
//  Étape 7 : groupes et canaux (membres, invitations, nom)
// ======================================================================

export function canManage(entity) {
  return Boolean(entity?.creator || entity?.adminRights);
}

export async function getMembers(entity, limit = 200) {
  const c = await createClient();
  const list = await c.getParticipants(entity, { limit });
  return Array.from(list).map((u) => {
    const p = u.participant;
    const role = p?.className?.includes("Creator") ? "creator" : p?.className?.includes("Admin") ? "admin" : "member";
    return { user: u, role };
  });
}

export async function addMember(entity, user) {
  const c = await createClient();
  if (entity.className === "Channel") await c.invoke(new Api.channels.InviteToChannel({ channel: entity, users: [user] }));
  else await c.invoke(new Api.messages.AddChatUser({ chatId: entity.id, userId: user, fwdLimit: 50 }));
}

export async function removeMember(entity, user) {
  const c = await createClient();
  await c.kickParticipant(entity, user);
}

export async function setAdmin(entity, user, admin) {
  const c = await createClient();
  if (entity.className === "Chat") {
    await c.invoke(new Api.messages.EditChatAdmin({ chatId: entity.id, userId: user, isAdmin: Boolean(admin) }));
    return;
  }
  await c.invoke(
    new Api.channels.EditAdmin({
      channel: entity,
      userId: user,
      adminRights: new Api.ChatAdminRights(
        admin ? { changeInfo: true, postMessages: true, editMessages: true, deleteMessages: true, banUsers: true, inviteUsers: true, pinMessages: true } : {}
      ),
      rank: "",
    })
  );
}

export async function getInviteLink(entity) {
  if (entity.username) return `https://t.me/${entity.username}`;
  const c = await createClient();
  const r = await c.invoke(new Api.messages.ExportChatInvite({ peer: entity }));
  return r.link || "";
}

export async function renameChat(entity, title) {
  const c = await createClient();
  if (entity.className === "Channel") await c.invoke(new Api.channels.EditTitle({ channel: entity, title }));
  else await c.invoke(new Api.messages.EditChatTitle({ chatId: entity.id, title }));
}

export async function joinChannel(entity) {
  const c = await createClient();
  await c.invoke(new Api.channels.JoinChannel({ channel: entity }));
}

// Retrouve un canal / groupe public par son @pseudo (pour les promotions)
export async function resolveUsername(username) {
  const c = await createClient();
  return c.getEntity(String(username).replace(/^@/, ""));
}

// ======================================================================
//  Messages sponsorisés OFFICIELS de Telegram (obligatoires pour les canaux, règle 3.3 des conditions de l'API)
// ======================================================================
const sponsoredCache = new Map(); // id discussion -> { at, list }

export async function getSponsored(entity) {
  const key = String(entity.id);
  const hit = sponsoredCache.get(key);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.list;
  const c = await createClient();
  const r = await c.invoke(new Api.messages.GetSponsoredMessages({ peer: entity }));
  const list = Array.isArray(r?.messages) ? r.messages : [];
  sponsoredCache.set(key, { at: Date.now(), list });
  return list;
}

export async function viewSponsored(entity, ad) {
  try {
    const c = await createClient();
    await c.invoke(new Api.messages.ViewSponsoredMessage({ peer: entity, randomId: ad.randomId }));
  } catch {}
}

export async function clickSponsored(entity, ad) {
  try {
    const c = await createClient();
    await c.invoke(new Api.messages.ClickSponsoredMessage({ peer: entity, randomId: ad.randomId }));
  } catch {}
}

// Signaler / masquer un message sponsorisé. option = octets d'une option précédente, ou vide au premier appel.
// Renvoie { kind: "options", title, options:[{text, option}] } | { kind: "hidden" } | { kind: "reported" }
export async function reportSponsored(entity, ad, option) {
  const c = await createClient();
  const r = await c.invoke(
    new Api.messages.ReportSponsoredMessage({ peer: entity, randomId: ad.randomId, option: option || Buffer.alloc(0) })
  );
  if (r.className?.endsWith("ChooseOption")) {
    return { kind: "options", title: r.title, options: (r.options || []).map((o) => ({ text: o.text, option: o.option })) };
  }
  if (r.className?.endsWith("AdsHidden")) return { kind: "hidden" };
  return { kind: "reported" };
}
