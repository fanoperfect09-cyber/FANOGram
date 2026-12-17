# Sécurité et publication (vérifié le 17/12/2026)

## Conditions Telegram pour les applications tierces (https://core.telegram.org/api/terms)
- Avoir son propre `api_id` (fait). Dire clairement, dans la fiche du store et dans l'écran d'accueil, que l'appli utilise l'API Telegram.
- Pas de « Telegram » dans le nom sauf précédé de « Unofficial » ; pas le logo de Telegram (fait : logo FANOGram).
- Mode fantôme interdit (ne pas masquer « vu / en ligne / en train d'écrire »). FANOGram n'en a pas.
- Si l'appli affiche des canaux : afficher les messages sponsorisés officiels sans les bloquer.
- Lister dans le store tous les moyens de monétisation.
- Ne pas utiliser les données de Telegram pour entraîner ou déployer une IA (donc : pas de traduction par un service d'IA externe sur les messages).
- Violation : avis, puis 10 jours pour corriger, sinon accès à l'API coupé.
- Les conditions ne disent **rien** sur : revente de Stars/cadeaux/Premium, publication du code sur GitHub, publication de `api_hash`.

## GitHub
- Publier le code est possible. **Ne jamais** y mettre `.env`, `keystore.properties`, ni le fichier `.jks` (déjà dans `.gitignore`).
- Limite technique : `VITE_TG_API_ID` / `VITE_TG_API_HASH` sont intégrés au site compilé, donc lisibles par quiconque ouvre le site (c'est le cas de toute appli Telegram côté navigateur). Si le hash fuite et est abusé, on le révoque sur my.telegram.org.
- Mettre le dépôt en **privé** est le plus prudent tant que `privacy.html` / `terms.html` ne sont pas complétés.

## Audit du code (v1.7)
- Aucun `innerHTML`, `eval`, `dangerouslySetInnerHTML` dans `src/`.
- `npm audit` (dépendances de production) : 0 vulnérabilité.
- Android : `allowBackup=false`, composants non exportés (sauf l'écran principal), débogage WebView coupé, contenu mixte interdit, signature release.
- Session Telegram : stockée dans le stockage de l'application ; chiffrée (AES-GCM + PBKDF2) si un code PIN est activé. Les comptes multiples rangés sont chiffrés avec le même PIN.
- À faire (non fait) : en-tête `Content-Security-Policy` sur Vercel (à tester avant), page « À propos » avec mention ntgcalls / LGPL, compléter nom + e-mail dans les pages légales.

## Stars et cadeaux
- Les **Stars** sont la monnaie de Telegram. Le paiement par Google Play / App Store est « non disponible aux applications tierces » (doc Telegram). Un client tiers ne peut donc pas vendre de vraies Stars.
- Un client tiers **peut** lister les cadeaux et en envoyer avec le solde de Stars de l'utilisateur (`payments.getStarGifts`, `payments.getPaymentForm` avec `inputInvoiceStarGift`, `payments.sendStarsForm`). Non implémenté pour l'instant.
- Vendre des « étoiles FANOGram » (monnaie propre à FANOGram) demande un serveur, un prestataire de paiement et le respect de Google Play Billing : à décider avec les paiements.

## Traduction automatique
- Telegram la réserve aux comptes Premium (`messages.translateText`). Utilisable seulement par les utilisateurs dont le compte Telegram est Premium. Non implémenté pour l'instant.
