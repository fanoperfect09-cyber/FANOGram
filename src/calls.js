// Appels vocaux Telegram (1 à 1), Android seulement.
// Signalisation Telegram (phone.*) en JavaScript avec GramJS ; échange de clés, transport et audio par le plugin natif « Calls » (ntgcalls).
// Procédure : https://core.telegram.org/api/end-to-end/video-calls
import { Api } from "telegram";
import { Buffer } from "buffer";
import bigInt from "big-integer";
import { createClient, entityName } from "./telegram.js";
import { isNative } from "./pwa.js";
import { notifyShow } from "./notify.js";

// Journal des appels (gardé en mémoire et sur l'appareil) : à copier et envoyer en cas de problème
const LOG_KEY = "fanogram.calllog";
let logLines = [];
try {
  logLines = JSON.parse(localStorage.getItem(LOG_KEY) || "[]");
} catch {}
function log(...a) {
  const line = new Date().toISOString().slice(11, 23) + " " + a.map((x) => (typeof x === "string" ? x : x?.message || JSON.stringify(x))).join(" ");
  console.info("[appel]", line);
  logLines.push(line);
  if (logLines.length > 150) logLines = logLines.slice(-150);
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(logLines));
  } catch {}
}
export const getCallLog = () => logLines.join("\n");
export function clearCallLog() {
  logLines = [];
  try {
    localStorage.removeItem(LOG_KEY);
  } catch {}
}

let Plugin = null;
async function plugin() {
  if (!Plugin) {
    const { registerPlugin } = await import("@capacitor/core");
    Plugin = registerPlugin("Calls");
  }
  return Plugin;
}

export const callsSupported = () => isNative();

// ---------- état observable ----------
// phase : idle | calling | ringing | incoming | connecting | active | ended
let state = { phase: "idle" };
const subs = new Set();
let videoShown = false;
function syncVideoUi() {
  const want = (state.camOn || state.remoteVideo) && !state.minimized && (state.phase === "active" || state.phase === "connecting");
  if (want === videoShown) return;
  videoShown = want;
  document.body.classList.toggle("video-call", want);
  plugin().then((p) => p.videoLayer({ visible: want })).catch(() => {});
}
function set(patch) {
  state = { ...state, ...patch };
  syncVideoUi();
  subs.forEach((f) => f(state));
}
export const getCallState = () => state;
export function subscribeCall(fn) {
  subs.add(fn);
  fn(state);
  return () => subs.delete(fn);
}

let sess = null; // { id, accessHash, userId, user, out, gAHash, protocol, started, timer }
let inited = false;
let handlers = [];

// Envoi en série (l'ordre des paquets compte) et réception mise en attente tant que le moteur n'est pas connecté
let sendChain = Promise.resolve();
function sendSignal(c, data) {
  sendChain = sendChain.then(() => c.invoke(new Api.phone.SendSignalingData({ peer: peerOf(), data: unb64(data) }))).catch(() => {});
}
async function pushSignal(p, data) {
  if (!sess) return;
  if (!sess.ready) {
    (sess.pending ||= []).push(data);
    return;
  }
  try {
    await p.signal({ userId: sess.userId, data });
  } catch {}
}
async function flushSignals(p) {
  const q = sess?.pending || [];
  sess.pending = [];
  for (const d of q) await pushSignal(p, d);
}

const b64 = (x) => Buffer.from(x).toString("base64");
const unb64 = (s) => Buffer.from(s, "base64");
const same = (a, b) => String(a) === String(b);
const peerOf = () => new Api.InputPhoneCall({ id: sess.id, accessHash: sess.accessHash });

async function micOk() {
  const p = await plugin();
  let r = await p.checkPermissions();
  if (r.microphone !== "granted") r = await p.requestPermissions({ permissions: ["microphone"] });
  return r.microphone === "granted";
}

async function camOk() {
  const p = await plugin();
  let r = await p.checkPermissions();
  if (r.camera !== "granted") r = await p.requestPermissions({ permissions: ["camera"] });
  return r.camera === "granted";
}

async function gramProtocol() {
  const p = await (await plugin()).protocol();
  return new Api.PhoneCallProtocol({
    udpP2p: !!p.udpP2p,
    udpReflector: !!p.udpReflector,
    minLayer: p.minLayer,
    maxLayer: p.maxLayer,
    libraryVersions: p.libraryVersions || [],
  });
}

function humanCallError(e) {
  const m = String(e?.errorMessage || e?.message || e || "");
  if (/PARTICIPANT_VERSION_OUTDATED/.test(m)) return "Votre contact doit mettre à jour Telegram pour recevoir des appels.";
  if (/USER_PRIVACY_RESTRICTED/.test(m)) return "Cette personne n'autorise pas les appels.";
  if (/USER_IS_BLOCKED/.test(m)) return "Vous ne pouvez pas appeler cette personne.";
  if (/CALL_PROTOCOL_LAYER_INVALID|CALL_PROTOCOL_COMPAT_LAYER_INVALID/.test(m)) return "Cet appel n'est pas compatible avec l'application de votre contact.";
  if (/FLOOD/.test(m)) return "Trop de tentatives. Réessayez dans quelques instants.";
  return m.replace(/^Error:\s*/, "") || "L'appel a échoué.";
}

function finish(text, delay = 2200) {
  plugin().then((p) => p.stopRing()).catch(() => {});
  log("FIN :", text);
  clearTimeout(sess?.timer);
  const uid = sess?.userId;
  sess = null;
  if (uid) plugin().then((p) => p.stop({ userId: uid })).catch(() => {});
  document.body.classList.remove("in-call");
  set({ phase: "ended", text, minimized: false, camOn: false, remoteVideo: false });
  setTimeout(() => {
    if (state.phase === "ended") state = { phase: "idle" };
    subs.forEach((f) => f(state));
  }, delay);
}

// ---------- initialisation (une fois connecté à Telegram) ----------
export async function initCalls() {
  if (inited || !callsSupported()) return;
  inited = true;
  const c = await createClient();
  const p = await plugin();

  // Paquets de signalisation produits par le moteur → Telegram
  handlers.push(
    await p.addListener("signaling", async ({ data }) => {
      if (!sess) return;
      log("signal sortant", String(data).length);
      sendSignal(c, data);
    })
  );
  handlers.push(
    await p.addListener("connection", ({ state: st }) => {
      log("connexion", st);
      if (!sess) return;
      if (st === "CONNECTED") {
        sess.started = sess.started || Date.now();
        set({ phase: "active", startedAt: sess.started });
        if (sess.video && !sess.camStarted) {
          sess.camStarted = true;
          toggleCamera(true);
        }
        p.emojis({ userId: sess.userId }).then((r) => r.emojis && set({ emojis: r.emojis })).catch(() => {});
      } else if (st === "FAILED" || st === "TIMEOUT") {
        hangup("Connexion perdue.");
      } else if (st === "CLOSED" && state.phase === "active") {
        hangup("Appel terminé.");
      }
    })
  );
  handlers.push(await p.addListener("emojis", ({ emojis }) => emojis && set({ emojis })));
  handlers.push(
    await p.addListener("video", ({ local, on }) => {
      log("vidéo", local ? "locale" : "reçue", on);
      if (!local) set({ remoteVideo: !!on });
    })
  );
  handlers.push(
    await p.addListener("remoteState", ({ videoStopped }) => {
      if (videoStopped) set({ remoteVideo: false });
    })
  );

  // Mises à jour Telegram liées aux appels
  const { Raw } = await import("telegram/events/Raw");
  const onUpdate = (u) => {
    if (u?.className === "UpdatePhoneCall") onPhoneCall(u.phoneCall).catch(() => {});
    else if (u?.className === "UpdatePhoneCallSignalingData" && sess && same(u.phoneCallId, sess.id)) {
      pushSignal(p, b64(u.data));
    }
  };
  c.addEventHandler(onUpdate, new Raw({}));
}

async function dhConfig(c) {
  const dh = await c.invoke(new Api.messages.GetDhConfig({ version: 0, randomLength: 256 }));
  return { g: dh.g, p: b64(dh.p), random: b64(dh.random) };
}

// ---------- appel sortant ----------
export async function startCall(user, video = false) {
  if (!callsSupported()) throw new Error("Les appels ne sont disponibles que dans l'application Android.");
  if (state.phase !== "idle" && state.phase !== "ended") return;
  const name = entityName(user);
  log("--- appel sortant vers", String(user.id));
  set({ phase: "calling", minimized: false, text: video ? "Appel vidéo…" : "Appel…", peer: { entity: user, name }, muted: false, speaker: false, emojis: "", startedAt: 0, camOn: false, remoteVideo: false, video });
  try {
    if (!(await micOk())) throw new Error("Autorisez le micro pour passer un appel.");
    if (video && !(await camOk())) throw new Error("Autorisez la caméra pour passer un appel vidéo.");
    const c = await createClient();
    const p = await plugin();
    await initCalls();
    const proto = await gramProtocol();
    const userId = String(user.id);
    const dh = await dhConfig(c);
    sess = { userId, user, out: true, protocol: proto, video };
    await p.create({ userId, name });
    const ex = await p.initExchange({ userId, g: dh.g, p: dh.p, random: dh.random });
    const input = await c.getInputEntity(user);
    const r = await c.invoke(
      new Api.phone.RequestCall({
        video: video || undefined,
        userId: input,
        randomId: Math.floor(Math.random() * 0x7fffffff),
        gAHash: unb64(ex.data),
        protocol: proto,
      })
    );
    log("RequestCall accepté par Telegram :", r.phoneCall.className);
    sess.id = r.phoneCall.id;
    sess.accessHash = r.phoneCall.accessHash;
    set({ phase: "ringing", text: "Sonnerie…" });
    sess.timer = setTimeout(() => hangup("Pas de réponse.", "missed"), 60000);
  } catch (e) {
    log("ERREUR appel sortant", e?.errorMessage || e?.message || String(e));
    const t = humanCallError(e);
    if (sess?.id) await discard("missed").catch(() => {});
    finish(t, 3500);
  }
}

// ---------- appel entrant ----------
async function onPhoneCall(pc) {
  try {
    await handlePhoneCall(pc);
  } catch (e) {
    log("ERREUR", e?.errorMessage || e?.message || String(e));
    if (sess) {
      try {
        await discard("disconnect");
      } catch {}
      finish(humanCallError(e), 3500);
    }
  }
}

async function handlePhoneCall(pc) {
  const c = await createClient();
  const p = await plugin();
  const cn = pc.className;
  log("reçu", cn, pc.id ? String(pc.id) : "");

  if (cn === "PhoneCallRequested") {
    if (sess) {
      // déjà en appel : on répond « occupé »
      try {
        await c.invoke(
          new Api.phone.DiscardCall({
            peer: new Api.InputPhoneCall({ id: pc.id, accessHash: pc.accessHash }),
            duration: 0,
            reason: new Api.PhoneCallDiscardReasonBusy(),
            connectionId: bigInt(0),
          })
        );
      } catch {}
      return;
    }
    const userId = String(pc.adminId);
    let user = null;
    try {
      user = await c.getEntity(pc.adminId);
    } catch {}
    const name = user ? entityName(user) : "Appel entrant";
    log("--- appel entrant de", userId);
    sess = { id: pc.id, accessHash: pc.accessHash, userId, user, out: false, gAHash: pc.gAHash, protocol: pc.protocol, video: !!pc.video };
    set({ phase: "incoming", minimized: false, camOn: false, remoteVideo: false, video: !!pc.video, text: pc.video ? "Appel vidéo entrant" : "Appel vocal entrant", peer: { entity: user, name }, muted: false, speaker: false, emojis: "", startedAt: 0 });
    p.ring({ name }).catch(() => {});
    try {
      await c.invoke(new Api.phone.ReceivedCall({ peer: peerOf() }));
    } catch {}
    sess.timer = setTimeout(() => state.phase === "incoming" && finish("Appel manqué."), 60000);
    return;
  }

  if (!sess || !same(pc.id, sess.id)) return;

  if (cn === "PhoneCallAccepted" && sess.out) {
    // Nous sommes l'appelant : on termine l'échange de clés puis on confirme
    clearTimeout(sess.timer);
    set({ phase: "connecting", text: "Connexion…" });
    const ak = await p.exchangeKeys({ userId: sess.userId, gAOrB: b64(pc.gB), fingerprint: "0" });
    const r = await c.invoke(
      new Api.phone.ConfirmCall({
        peer: peerOf(),
        gA: unb64(ak.gAOrB),
        keyFingerprint: bigInt(ak.fingerprint),
        protocol: sess.protocol,
      })
    );
    await connectFrom(r.phoneCall);
  } else if (cn === "PhoneCall") {
    if (!sess.out) {
      // Nous sommes l'appelé : g_a reçu, on calcule la clé
      await p.exchangeKeys({ userId: sess.userId, gAOrB: b64(pc.gAOrB), fingerprint: String(pc.keyFingerprint) });
    }
    if (!sess.connected) await connectFrom(pc);
  } else if (cn === "PhoneCallDiscarded") {
    const busy = pc.reason?.className === "PhoneCallDiscardReasonBusy";
    const missed = pc.reason?.className === "PhoneCallDiscardReasonMissed";
    finish(busy ? "Occupé." : missed ? "Appel manqué." : "Appel terminé.");
  }
}

async function connectFrom(pc) {
  if (!pc || pc.className !== "PhoneCall" || sess.connected) return;
  sess.connected = true;
  clearTimeout(sess.timer);
  const p = await plugin();
  const servers = (pc.connections || []).map((cn) =>
    cn.className === "PhoneConnectionWebrtc"
      ? { id: String(cn.id), ipv4: cn.ip || "", ipv6: cn.ipv6 || "", port: cn.port, username: cn.username || "", password: cn.password || "", turn: !!cn.turn, stun: !!cn.stun, tcp: false, peerTag: "" }
      : { id: String(cn.id), ipv4: cn.ip || "", ipv6: cn.ipv6 || "", port: cn.port, username: "", password: "", turn: false, stun: false, tcp: !!cn.tcp, peerTag: cn.peerTag ? b64(cn.peerTag) : "" }
  );
  set({ phase: "connecting", text: "Connexion…" });
  await p.connect({
    userId: sess.userId,
    servers,
    versions: pc.protocol?.libraryVersions || [],
    p2pAllowed: !!pc.p2pAllowed,
    custom: pc.customParameters?.data || "",
  });
  sess.ready = true;
  await flushSignals(p);
  // Si la connexion n'aboutit pas, on abandonne au bout de 30 s
  sess.timer = setTimeout(() => state.phase !== "active" && hangup("Connexion impossible."), 30000);
}

export async function acceptCall() {
  if (!sess || state.phase !== "incoming") return;
  plugin().then((p) => p.stopRing()).catch(() => {});
  clearTimeout(sess.timer);
  try {
    if (!(await micOk())) throw new Error("Autorisez le micro pour répondre à l'appel.");
    if (sess.video && !(await camOk())) sess.video = false; // sans caméra, on répond en audio seulement
    const c = await createClient();
    const p = await plugin();
    set({ phase: "connecting", text: "Connexion…" });
    const proto = await gramProtocol();
    const dh = await dhConfig(c);
    await p.create({ userId: sess.userId, name: state.peer?.name || "" });
    const ex = await p.initExchange({ userId: sess.userId, g: dh.g, p: dh.p, random: dh.random, gAHash: b64(sess.gAHash) });
    await c.invoke(new Api.phone.AcceptCall({ peer: peerOf(), gB: unb64(ex.data), protocol: proto }));
    sess.timer = setTimeout(() => state.phase !== "active" && hangup("Connexion impossible."), 40000);
  } catch (e) {
    const t = humanCallError(e);
    await discard("disconnect").catch(() => {});
    finish(t, 3500);
  }
}

async function discard(kind) {
  if (!sess?.id) return;
  const c = await createClient();
  const reason =
    kind === "busy"
      ? new Api.PhoneCallDiscardReasonBusy()
      : kind === "missed"
      ? new Api.PhoneCallDiscardReasonMissed()
      : kind === "disconnect"
      ? new Api.PhoneCallDiscardReasonDisconnect()
      : new Api.PhoneCallDiscardReasonHangup();
  const duration = sess.started ? Math.round((Date.now() - sess.started) / 1000) : 0;
  await c.invoke(new Api.phone.DiscardCall({ peer: peerOf(), duration, reason, connectionId: bigInt(0) }));
}

export async function hangup(text = "Appel terminé.", kind = "hangup") {
  if (!sess) return;
  const k = state.phase === "incoming" ? "busy" : kind;
  try {
    await discard(k);
  } catch {}
  finish(text);
}

export async function toggleMute() {
  if (!sess) return;
  const muted = !state.muted;
  try {
    await (await plugin()).setMuted({ userId: sess.userId, muted });
    set({ muted });
  } catch {}
}

export async function toggleSpeaker() {
  const on = !state.speaker;
  set({ speaker: on }); // affichage immédiat
  try {
    await (await plugin()).setSpeaker({ on });
  } catch (e) {
    log("ERREUR haut-parleur", e?.message || String(e));
    set({ speaker: !on, notice: "Haut-parleur indisponible" });
    setTimeout(() => set({ notice: "" }), 2500);
  }
}

// Réduit l'écran d'appel en barre en haut : on peut alors utiliser le reste de l'application
export function setMinimized(minimized) {
  set({ minimized });
  document.body.classList.toggle("in-call", Boolean(minimized) && state.phase !== "idle");
}

// Caméra : fonctionne aussi pendant un appel vocal (il devient alors un appel vidéo)
export async function toggleCamera(force) {
  if (!sess) return;
  const on = typeof force === "boolean" ? force : !state.camOn;
  try {
    if (on && !(await camOk())) {
      set({ notice: "Autorisez la caméra" });
      setTimeout(() => set({ notice: "" }), 2500);
      return;
    }
    await (await plugin()).setCamera({ userId: sess.userId, on, front: state.front !== false });
    set({ camOn: on, speaker: on ? true : state.speaker });
    if (on) (await plugin()).setSpeaker({ on: true }).catch(() => {});
    log("caméra", on ? "activée" : "coupée");
  } catch (e) {
    log("ERREUR caméra", e?.message || String(e));
    set({ notice: "Caméra indisponible" });
    setTimeout(() => set({ notice: "" }), 2500);
  }
}

export async function switchCamera() {
  if (!sess || !state.camOn) return;
  const front = state.front === false;
  set({ front });
  try {
    await (await plugin()).setCamera({ userId: sess.userId, on: true, front });
  } catch (e) {
    log("ERREUR changement de caméra", e?.message || String(e));
  }
}
