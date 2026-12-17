// Réglages propres à l'application Android (Capacitor). Sans effet dans un navigateur.
import { isNative } from "./pwa.js";
import { getPrefs } from "./prefs.js";
import { setKeepAlive, notifyPermission, notifyRequest } from "./notify.js";

export async function initNative() {
  if (!isNative()) return;
  document.documentElement.classList.add("native-app");
  try {
    const [{ App }, { StatusBar, Style }, { SplashScreen }] = await Promise.all([
      import("@capacitor/app"),
      import("@capacitor/status-bar"),
      import("@capacitor/splash-screen"),
    ]);
    try {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: "#0b1030" });
    } catch {}
    // Bouton « retour » d'Android : on ferme d'abord ce qui est ouvert (fenêtre, aperçu), sinon on réduit l'application.
    // Pages légales : s'ouvrent dans l'application (pas dans un navigateur externe)
    document.addEventListener("click", (e) => {
      const a = e.target.closest?.("a[href]");
      const h = a?.getAttribute("href") || "";
      if (h === "/privacy.html" || h === "/terms.html" || h === "/about.html") {
        e.preventDefault();
        location.href = h;
      }
    });
    App.addListener("backButton", () => {
      if (/\/(privacy|terms|about)\.html$/.test(location.pathname)) return history.back();
      const close =
        document.querySelector(".overlay .modal-head .icon-btn") ||
        document.querySelector(".lightbox-close") ||
        document.querySelector(".sub-head .icon-btn") ||
        document.querySelector(".chat-head .back, .chat-head .icon-btn.back");
      if (close) close.click();
      else App.minimizeApp();
    });
    SplashScreen.hide();
    // Android 13+ : sans cette autorisation, ni notifications ni sonnerie
    try {
      if ((await notifyPermission()) === "default") await notifyRequest();
    } catch {}
    if (getPrefs().keepAlive) setKeepAlive(true);
  } catch {
    // un plugin manquant ne doit jamais empêcher l'application de démarrer
  }
}
