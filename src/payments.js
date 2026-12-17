// Paiements FANOGram — SQUELETTE (désactivé pour l'instant).
//
// Quand vous aurez choisi un prestataire (CinetPay, FedaPay, Chariow…), il faudra :
//   1. un petit serveur (voir PAIEMENTS.md) qui crée la commande chez le prestataire et reçoit sa confirmation ;
//   2. mettre sur Vercel :  VITE_PAYMENTS_ENABLED=1  et  VITE_API_URL=https://votre-serveur
// Tant que ces deux variables n'existent pas, aucun paiement n'est possible : les boutons « Payer »
// affichent « bientôt disponible » et rien n'est envoyé nulle part.

const API = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

export const paymentsEnabled = import.meta.env.VITE_PAYMENTS_ENABLED === "1" && Boolean(API);

/**
 * Crée une commande côté serveur et renvoie { orderId, checkoutUrl }.
 * order = { kind: "premium" | "ad", planId, telegramUserId, channel?, text?, category? }
 * Le paiement s'affiche ensuite DANS FANOGram (fenêtre intégrée, voir CheckoutModal.jsx).
 */
export async function createOrder(order) {
  if (!paymentsEnabled) throw new Error("Le paiement n'est pas encore activé. Revenez bientôt !");
  const res = await fetch(`${API}/api/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(order),
  });
  if (!res.ok) throw new Error("Impossible de créer la commande. Réessayez dans un instant.");
  return res.json();
}

/** Interroge le serveur : { status: "pending" | "paid" | "failed" | "cancelled" } */
export async function getOrderStatus(orderId) {
  if (!paymentsEnabled) return { status: "failed" };
  const res = await fetch(`${API}/api/order/${encodeURIComponent(orderId)}`);
  if (!res.ok) throw new Error("Statut indisponible");
  return res.json();
}

export function apiBase() {
  return API;
}
