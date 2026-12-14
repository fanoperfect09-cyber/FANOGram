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

export function humanError(e) {
  const m = e?.errorMessage || e?.message || String(e);
  const map = {
    PHONE_NUMBER_INVALID: "Numéro de téléphone invalide (format : +228…).",
    PHONE_CODE_INVALID: "Code incorrect.",
    PHONE_CODE_EXPIRED: "Le code a expiré, redemandez-en un.",
    PASSWORD_HASH_INVALID: "Mot de passe incorrect.",
    PHONE_NUMBER_FLOOD: "Trop de tentatives. Réessayez plus tard.",
    PINNED_DIALOGS_TOO_MUCH: "Trop de discussions épinglées (5 maximum sans Telegram Premium).",
    FOLDER_ID_INVALID: "Action impossible sur ce dossier.",
    API_ID_INVALID: "API ID / API Hash invalides : vérifiez vos variables d'environnement.",
  };
  for (const k of Object.keys(map)) if (m.includes(k)) return map[k];
  if (/FLOOD/.test(m)) return "Trop de requêtes, patientez un moment avant de réessayer.";
  return m;
}
