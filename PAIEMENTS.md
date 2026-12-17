# PAIEMENTS — FANOGram Premium et Promotion de canaux

**État actuel : le paiement est volontairement DÉSACTIVÉ.** Les écrans Premium et « Promouvoir »
existent, mais le bouton de paiement affiche « Paiement bientôt disponible ». Aucun argent ne peut être
encaissé tant que vous n'avez pas branché un serveur de paiement (ce document explique comment).

## Pourquoi un petit serveur est obligatoire

FANOGram n'a pas de serveur (site statique sur Vercel). Or un paiement sérieux exige un serveur :
- les clés secrètes du prestataire (CinetPay, FedaPay, Chariow…) ne doivent JAMAIS être dans le site ;
- seul le serveur peut dire « cette personne a payé » (via le webhook du prestataire) ;
- sinon n'importe qui pourrait se déclarer Premium en modifiant son navigateur.

Solution simple : des **fonctions serverless Vercel** dans un dossier `api/` (gratuit au départ), plus une
petite base (Vercel KV, Supabase ou Upstash Redis).

## Tarifs actuels (modifiables dans `src/plans.js`)

| Offre | Durée | FCFA | Euro |
|---|---|---|---|
| Premium 1 mois | 30 j | 1 500 | 2,49 € |
| Premium 3 mois | 90 j | 3 600 (−20 %) | 5,99 € |
| Premium 1 an | 365 j | 12 000 (−33 %) | 19,99 € |
| Pub « Se faire connaître » | 7 j | 2 500 | 3,99 € |
| Pub « Gagner des abonnés » | 15 j | 6 000 | 8,99 € |
| Pub « Dominer sa catégorie » | 30 j | 15 000 | 22,99 € |

La devise affichée est automatique (FCFA en Afrique de l'Ouest/centrale, euro ailleurs) et modifiable dans
Réglages → Langue. La commande envoyée au serveur contient `price` (FCFA), `eur` et `currency`
(`"EUR"` ou `"XOF"`) : le serveur doit **refaire le calcul lui-même** à partir de `planId` et ne jamais
faire confiance au montant reçu du navigateur.

Pas de renouvellement automatique : chaque achat donne une durée fixe.

## Activation côté site (quand le serveur existe)

Variables Vercel (Settings → Environment Variables) :
```
VITE_API_URL=https://votre-domaine.com        (ou vide si /api est sur le même domaine)
VITE_PAYMENTS_ENABLED=1
```
Puis redéployer. `VITE_PREMIUM_DEMO=1` ne sert qu'à *voir* l'interface Premium en développement : ne JAMAIS
l'activer en production.

## Contrat d'API attendu par le site

Tous les échanges sont en JSON.

1. `POST /api/checkout` — corps : `{ kind: "premium"|"ad", planId, telegramUserId, channel?, category?, text? }`
   → réponse : `{ orderId, checkoutUrl }`. `checkoutUrl` est affichée DANS FANOGram (iframe), pas de redirection.
2. `GET /api/order/:orderId` → `{ status: "pending"|"paid"|"failed" }` (le site l'interroge toutes les 3 s).
3. `GET /api/premium/:telegramUserId` → `{ active: boolean, until: <timestamp ms> }`.
4. `GET /api/ads` → liste des annonces actives : `[{ id, channel, title, text, category, plan }]`.
5. `POST /api/ads/event` → `{ id, type: "view"|"click" }` (statistiques).
6. **Webhook** `POST /api/webhook/<prestataire>` : appelé par le prestataire ; vérifier la signature, puis
   marquer la commande « paid » et créer l'abonnement ou l'annonce.

## Point de sécurité à ne pas oublier : prouver l'identité Telegram

Le site connaît l'identifiant Telegram de l'utilisateur, mais un serveur ne peut pas lui faire confiance
(il peut être falsifié). Avant de créditer un Premium, faites vérifier le compte : le plus simple est un
**bot Telegram FANOGram** qui envoie un code à usage unique à l'utilisateur, que celui-ci saisit dans le site.

## Choix du prestataire (à confirmer par vous)

- **CinetPay** / **FedaPay** : Mobile Money (Togo : T-Money, Flooz), cartes ; API de paiement avec webhook,
  mode test disponible (vérifiez les conditions et frais actuels sur leur site).
- **Chariow** : d'après la documentation consultée, seulement une intégration par iframe intégrée ; pas
  d'abonnements récurrents ni de mode test documentés. À revérifier avant de le choisir.
Quel que soit le choix : toujours tester en mode « test/sandbox » avant la production.

## Obligations légales / Telegram à respecter

- Annoncer clairement que FANOGram est financé par Premium, pubs de canaux et messages sponsorisés (déjà écrit
  dans « À propos » et sur l'écran de connexion).
- Les messages sponsorisés officiels de Telegram doivent rester affichés même pour les Premium (déjà fait).
- Ne jamais mettre « Telegram » dans le nom de l'appli ni le logo Telegram (l'icône a été remplacée).
- Prévoir une politique de confidentialité et des conditions de vente avant d'encaisser.
