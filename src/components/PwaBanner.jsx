import React, { useState } from "react";
import { applyUpdate, isIOS, promptInstall, useOnline, usePwa } from "../pwa.js";

const KEY = "fanogram.installDismissed";

function wasDismissed() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export default function PwaBanner() {
  const pwa = usePwa();
  const online = useOnline();
  const [dismissed, setDismissed] = useState(wasDismissed);
  const [iosHelp, setIosHelp] = useState(false);

  const dismiss = () => {
    setDismissed(true);
    setIosHelp(false);
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
  };

  const showInstall = !pwa.installed && !dismissed && (pwa.canInstall || isIOS());

  return (
    <div className="pwa-stack" role="status">
      {!online && (
        <div className="pwa-bar pwa-offline">
          <span>Hors ligne — les messages se mettront à jour au retour de la connexion.</span>
        </div>
      )}
      {pwa.updateReady && (
        <div className="pwa-bar pwa-update">
          <span>Une nouvelle version de FANOGram est disponible.</span>
          <button onClick={applyUpdate}>Mettre à jour</button>
        </div>
      )}
      {showInstall && (
        <div className="pwa-bar pwa-install">
          {iosHelp ? (
            <span>
              Sur iPhone : touchez le bouton <b>Partager</b> (carré avec une flèche), puis{" "}
              <b>« Sur l’écran d’accueil »</b>.
            </span>
          ) : (
            <span>Installez FANOGram sur votre appareil pour l’ouvrir comme une vraie application.</span>
          )}
          {!iosHelp && (
            <button onClick={() => (pwa.canInstall ? promptInstall() : setIosHelp(true))}>Installer</button>
          )}
          <button className="pwa-close" onClick={dismiss} aria-label="Fermer">
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
