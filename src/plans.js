// Catalogue des offres FANOGram. Chaque offre a un prix en euros (`eur`, international)
// et un prix régional en FCFA (`price`). Pour changer un prix, modifiez seulement ce fichier.
import { getPrefs } from "./prefs.js";

const XOF_ZONES = /^Africa\/(Lome|Abidjan|Dakar|Bamako|Ouagadougou|Niamey|Conakry|Bissau|Douala|Libreville|Brazzaville|Bangui|Ndjamena|Malabo|Porto-Novo|Lagos|Accra)$/;

// Devise affichée : choix de l'utilisateur, sinon FCFA en Afrique de l'Ouest/Centrale et euro ailleurs.
export function currency() {
  const c = getPrefs().currency;
  if (c === "EUR" || c === "XOF") return c;
  try {
    return XOF_ZONES.test(Intl.DateTimeFormat().resolvedOptions().timeZone || "") ? "XOF" : "EUR";
  } catch {
    return "EUR";
  }
}

const locale = () => (getPrefs().lang === "en" ? "en-US" : "fr-FR");
const fmtEur = (n) => new Intl.NumberFormat(locale(), { style: "currency", currency: "EUR" }).format(n);
const fmtXof = (n) => `${n.toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ")} FCFA`;

// Prix principal dans la devise choisie : fmtPrice(offre)
export const fmtPrice = (item) => (currency() === "EUR" ? fmtEur(item.eur) : fmtXof(item.price));
// Prix dans l'autre devise (indicatif) : « ≈ 1 500 FCFA »
export const fmtAlt = (item) => `≈ ${currency() === "EUR" ? fmtXof(item.price) : fmtEur(item.eur)}`;
export const fmtPerMonth = (item, months) =>
  currency() === "EUR" ? fmtEur(item.eur / months) : fmtXof(Math.round(item.price / months / 100) * 100);

// --- Abonnements Premium FANOGram ---
export const PREMIUM_PLANS = [
  { id: "p1", label: "1 mois", months: 1, price: 1500, eur: 2.49, note: "Sans engagement" },
  { id: "p3", label: "3 mois", months: 3, price: 3600, eur: 5.99, badge: "-20 %" },
  { id: "p12", label: "1 an", months: 12, price: 12000, eur: 19.99, badge: "-33 %", best: true },
];

export const PREMIUM_PERKS = [
  { icon: "🎨", title: "Couleurs d'accentuation", text: "5 couleurs en plus du bleu pour personnaliser toute l'application." },
  { icon: "🚫", title: "Sans promotions FANOGram", text: "Les canaux sponsorisés de FANOGram ne s'affichent plus. (Les messages sponsorisés officiels de Telegram restent affichés, c'est une règle de Telegram.)" },
  { icon: "⭐", title: "Badge Premium", text: "Un badge ⭐ à côté de votre nom dans FANOGram." },
  { icon: "🗂️", title: "Soutien au projet", text: "Votre abonnement finance l'hébergement et les nouvelles fonctions." },
];

// --- Promotion de canaux (3 offres selon l'objectif) ---
export const AD_PLANS = [
  {
    id: "visibilite",
    goal: "Se faire connaître",
    icon: "👀",
    days: 7,
    price: 2500,
    eur: 3.99,
    perks: ["Affiché dans « Canaux à découvrir »", "Étiquette « Sponsorisé »", "Statistiques : affichages et clics"],
  },
  {
    id: "croissance",
    goal: "Gagner des abonnés",
    icon: "📈",
    days: 15,
    price: 6000,
    eur: 8.99,
    best: true,
    perks: ["Tout de l'offre Visibilité", "Carte mise en avant en haut des Actualités", "Bouton « Rejoindre » direct", "Statistiques détaillées"],
  },
  {
    id: "leader",
    goal: "Dominer sa catégorie",
    icon: "🚀",
    days: 30,
    price: 15000,
    eur: 22.99,
    perks: ["Tout de l'offre Croissance", "Bandeau en haut de l'onglet Échanges", "Priorité d'affichage dans votre catégorie", "Rapport de fin de campagne"],
  },
];

export const AD_CATEGORIES = [
  "Actualités", "Business", "Éducation", "Musique", "Sport", "Religion", "Divertissement", "Technologie", "Mode et beauté", "Autre",
];

export const AD_MAX_TEXT = 120;
