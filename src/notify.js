// Notifications de messages : navigateur (Notification) ou application Android (notifications locales Capacitor).
import { isNative } from "./pwa.js";

let K = null;
async function plugin() {
  if (!K) {
    const { registerPlugin } = await import("@capacitor/core");
    K = registerPlugin("KeepAlive");
  }
  return K;
}
const state = (s) => (s === "granted" ? "granted" : s === "denied" ? "denied" : "default");

export function notifySupported() {
  return isNative() || "Notification" in window;
}

// "granted" | "denied" | "default" | "unsupported"
export async function notifyPermission() {
  if (isNative()) {
    try {
      return state((await (await plugin()).checkPermissions()).notifications);
    } catch {
      return "unsupported";
    }
  }
  return "Notification" in window ? Notification.permission : "unsupported";
}

export async function notifyRequest() {
  if (isNative()) {
    try {
      return state((await (await plugin()).requestPermissions({ permissions: ["notifications"] })).notifications);
    } catch {
      return "unsupported";
    }
  }
  return "Notification" in window ? Notification.requestPermission() : "unsupported";
}

export async function notifyShow({ title, body, silent }) {
  try {
    if ((await notifyPermission()) !== "granted") return;
    if (isNative()) {
      await (await plugin()).notify({ title, body, silent: !!silent });
      return;
    }
    new Notification(title, { body, silent: !!silent, icon: "/icon-192.png" });
  } catch {
    // une notification qui échoue ne doit jamais gêner la messagerie
  }
}

// Ouvre un réglage Android ("battery" | "fullscreen" | "notifications")
export async function openAndroidSettings(what) {
  if (!isNative()) return;
  try {
    await (await plugin()).openSettings({ what });
  } catch {}
}

// Android : garde l'application connectée quand elle est réduite (service de premier plan, notification permanente).
export async function setKeepAlive(on) {
  if (!isNative()) return;
  try {
    const k = await plugin();
    if (on) await k.start();
    else await k.stop();
  } catch {
    // service indisponible : l'application continue normalement
  }
}
