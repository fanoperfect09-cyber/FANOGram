// Logique PWA : enregistrement du service worker, installation, mise à jour, état réseau.
import { useCallback, useEffect, useState } from "react";

let deferredPrompt = null; // événement « beforeinstallprompt » mémorisé
const listeners = new Set();
const state = { canInstall: false, installed: false, updateReady: false };
let waitingWorker = null;

function notify() {
  listeners.forEach((fn) => fn({ ...state }));
}

export function isStandalone() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

export function isIOS() {
  const ua = navigator.userAgent || "";
  return /iphone|ipad|ipod/i.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
}

// Vrai quand FANOGram tourne dans l'application Android (Capacitor) et non dans un navigateur.
export function isNative() {
  return Boolean(window.Capacitor?.isNativePlatform?.());
}

export function registerPwa() {
  state.installed = isStandalone() || isNative();
  // Dans l'application Android, les fichiers sont déjà inclus : pas de service worker ni de bannière d'installation.
  if (isNative()) return;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    state.canInstall = true;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    state.canInstall = false;
    state.installed = true;
    notify();
  });

  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;

  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const watch = (worker) => {
        worker.addEventListener("statechange", () => {
          // « installed » + un worker déjà actif = une nouvelle version attend
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            waitingWorker = worker;
            state.updateReady = true;
            notify();
          }
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) {
        waitingWorker = reg.waiting;
        state.updateReady = true;
        notify();
      }
      reg.addEventListener("updatefound", () => reg.installing && watch(reg.installing));
      // Cherche une nouvelle version quand on revient sur l'application
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) reg.update().catch(() => {});
      });
    } catch {
      /* le site fonctionne très bien sans service worker */
    }
  });

  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });
}

export async function promptInstall() {
  if (!deferredPrompt) return false;
  deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice.catch(() => null);
  deferredPrompt = null;
  state.canInstall = false;
  notify();
  return choice?.outcome === "accepted";
}

export function applyUpdate() {
  if (waitingWorker) waitingWorker.postMessage({ type: "SKIP_WAITING" });
}

export function usePwa() {
  const [s, setS] = useState({ ...state });
  useEffect(() => {
    listeners.add(setS);
    setS({ ...state });
    return () => listeners.delete(setS);
  }, []);
  return s;
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}
