// Catalogue des offres FANOGram (prix en FCFA).
// Pour changer un prix, modifiez seulement ce fichier.

export const CURRENCY = "FCFA";

export const fmtPrice = (n) => `${n.toLocaleString("fr-FR").replace(/ /g, " ")} ${CURRENCY}`;

// --- Abonnements Premium FANOGram ---
export const PREMIUM_PLANS = [
  { id: "p1", label: "1 mois", months: 1, price: 1500, note: "Sans engagement" },
  { id: "p3", label: "3 mois", months: 3, price: 3900, note: "Soit 1 300 FCFA / mois", badge: "-13 %" },
  { id: "p12", label: "1 an", months: 12, price: 12000, note: "Soit 1 000 FCFA / mois", badge: "-33 %", best: true },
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
    perks: ["Affiché dans « Canaux à découvrir »", "Étiquette « Sponsorisé »", "Statistiques : affichages et clics"],
  },
  {
    id: "croissance",
    goal: "Gagner des abonnés",
    icon: "📈",
    days: 15,
    price: 6000,
    best: true,
    perks: ["Tout de l'offre Visibilité", "Carte mise en avant en haut des Actualités", "Bouton « Rejoindre » direct", "Statistiques détaillées"],
  },
  {
    id: "leader",
    goal: "Dominer sa catégorie",
    icon: "🚀",
    days: 30,
    price: 15000,
    perks: ["Tout de l'offre Croissance", "Bandeau en haut de l'onglet Échanges", "Priorité d'affichage dans votre catégorie", "Rapport de fin de campagne"],
  },
];

export const AD_CATEGORIES = [
  "Actualités", "Business", "Éducation", "Musique", "Sport", "Religion", "Divertissement", "Technologie", "Mode et beauté", "Autre",
];

export const AD_MAX_TEXT = 120;
