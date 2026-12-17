import { locale } from "./i18n.js";
export function formatTime(unixSeconds) {
  if (!unixSeconds) return "";
  const d = new Date(unixSeconds * 1000);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  const diffDays = (now - d) / 86400000;
  if (diffDays < 7) return d.toLocaleDateString(locale(), { weekday: "short" });
  return d.toLocaleDateString(locale(), { day: "2-digit", month: "2-digit", year: "2-digit" });
}

export function formatClock(unixSeconds) {
  return new Date(unixSeconds * 1000).toLocaleTimeString(locale(), {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ago(unixSeconds) {
  const s = Math.max(0, Date.now() / 1000 - unixSeconds);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  return formatTime(unixSeconds);
}

// Libellé d'un séparateur de date : Aujourd'hui, Hier, lundi, 12 décembre…
export function dayLabel(unixSeconds) {
  const d = new Date(unixSeconds * 1000);
  const now = new Date();
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const diff = Math.round((startOf(now) - startOf(d)) / 86400000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return "Hier";
  if (diff > 1 && diff < 7) {
    const w = d.toLocaleDateString(locale(), { weekday: "long" });
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  const opts = { day: "numeric", month: "long" };
  if (d.getFullYear() !== now.getFullYear()) opts.year = "numeric";
  return d.toLocaleDateString(locale(), opts);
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
    USERNAME_OCCUPIED: "Ce pseudo est déjà pris.",
    USERNAME_INVALID: "Pseudo invalide (5 à 32 caractères : lettres, chiffres et _).",
    ABOUT_TOO_LONG: "Bio trop longue (70 caractères maximum).",
    FIRSTNAME_INVALID: "Le prénom est obligatoire.",
    PREMIUM_ACCOUNT_REQUIRED: "Cette fonction nécessite Telegram Premium.",
    STORIES_TOO_MUCH: "Trop de statuts publiés aujourd'hui.",
    STORY_SEND_FLOOD: "Limite de statuts atteinte, réessayez plus tard.",
    USER_RESTRICTED: "Votre compte ne peut pas faire cette action pour le moment.",
    USERS_TOO_FEW: "Choisissez au moins un contact.",
    CHAT_TITLE_EMPTY: "Le nom est obligatoire.",
    PINNED_DIALOGS_TOO_MUCH: "Trop de discussions épinglées (5 maximum sans Telegram Premium).",
    FOLDER_ID_INVALID: "Action impossible sur ce dossier.",
    API_ID_INVALID: "API ID / API Hash invalides : vérifiez vos variables d'environnement.",
    CHAT_SEND_POLL_FORBIDDEN: "Les sondages ne sont pas autorisés dans cette discussion.",
    POLL_QUESTION_INVALID: "La question du sondage n'est pas valide.",
    POLL_ANSWERS_INVALID: "Les réponses du sondage ne sont pas valides.",
    POLL_OPTION_DUPLICATE: "Les réponses du sondage doivent être différentes.",
    MESSAGE_POLL_CLOSED: "Ce sondage est terminé.",
    OPTION_INVALID: "Cette réponse n'est plus disponible.",
    PEER_ID_INVALID: "Cette discussion n'est pas accessible.",
  };
  for (const k of Object.keys(map)) if (m.includes(k)) return map[k];
  if (/FLOOD/.test(m)) return "Trop de requêtes, patientez un moment avant de réessayer.";
  return m;
}
