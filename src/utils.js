export function formatTime(unixSeconds) {
  if (!unixSeconds) return "";
  const d = new Date(unixSeconds * 1000);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const diffDays = (now - d) / 86400000;
  if (diffDays < 7) return d.toLocaleDateString("fr-FR", { weekday: "short" });
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

export function formatClock(unixSeconds) {
  return new Date(unixSeconds * 1000).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function initials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

const COLORS = ["#e17076", "#eda86c", "#a695e7", "#7bc862", "#6ec9cb", "#65aadd", "#ee7aae"];
export function colorFor(id) {
  const n = Math.abs(Number(String(id).replace(/\D/g, "").slice(-6)) || 0);
  return COLORS[n % COLORS.length];
}

export const isCanceled = (e) => /USER_CANCELED/.test(e?.message || String(e));

export function humanError(e) {
  const m = e?.errorMessage || e?.message || String(e);
  const map = {
    PHONE_NUMBER_INVALID: "Numéro de téléphone invalide (format : +228…).",
    PHONE_CODE_INVALID: "Code incorrect.",
    PHONE_CODE_EXPIRED: "Le code a expiré, redemandez-en un.",
    PASSWORD_HASH_INVALID: "Mot de passe incorrect.",
    PHONE_NUMBER_FLOOD: "Trop de tentatives. Réessayez plus tard.",
    PINNED_DIALOGS_TOO_MUCH: "Trop de discussions épinglées : désépinglez-en une d'abord.",
    FILTERS_TOO_MUCH: "Nombre maximal de dossiers atteint.",
    FILTER_TITLE_EMPTY: "Donnez un nom au dossier.",
    FILTER_ID_INVALID: "Ce dossier n'existe plus.",
    USERNAME_NOT_OCCUPIED: "Ce pseudo n'existe pas.",
    USERNAME_INVALID: "Pseudo invalide.",
    CHANNEL_PRIVATE: "Cette discussion est privée ou inaccessible.",
    PEER_ID_INVALID: "Discussion introuvable.",
    USER_CANCELED: "Envoi annulé.",
    FILE_PARTS_INVALID: "Ce fichier est trop volumineux ou invalide.",
    MEDIA_EMPTY: "Ce fichier est vide ou illisible.",
    PHOTO_INVALID_DIMENSIONS: "Dimensions de photo invalides : envoyez-la « sans compression ».",
    API_ID_INVALID: "API ID / API Hash invalides : vérifiez vos variables d'environnement.",
  };
  for (const k of Object.keys(map)) if (m.includes(k)) return map[k];
  if (/Cannot find any entity|No user has/i.test(m)) return "Introuvable : vérifiez le pseudo.";
  if (/FLOOD/.test(m)) return "Trop de requêtes, patientez un moment avant de réessayer.";
  return m;
}
