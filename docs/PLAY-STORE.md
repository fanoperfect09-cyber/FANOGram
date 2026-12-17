# Fiche Google Play — textes et checklist

> À compléter : l'adresse e-mail de contact, l'adresse (URL) de votre site déployé (ex. `https://votre-domaine/privacy.html`), les captures d'écran et le visuel 1024×500.

## Informations

- **Nom** : FANOGram
- **Catégorie** : Communication
- **Identifiant** : `com.fanogram.app` (à ne plus jamais changer une fois publié)
- **Politique de confidentialité (URL obligatoire)** : `https://VOTRE-DOMAINE/privacy.html`
- **Icône 512×512** : `public/icon-512.png` (déjà prête)
- **Visuel de présentation 1024×500** : à créer (le fond `public/bg-night.svg` + logo conviennent)
- **Captures d'écran** : au moins 2 (téléphone) — à prendre avec l'APK installé

## Description courte (80 caractères max)

FR : `Messagerie rapide pour votre compte Telegram. Application non officielle.`
EN : `Fast messenger for your Telegram account. Unofficial app.`

## Description complète — FR

FANOGram est une application de messagerie **non officielle** qui utilise l'**API de Telegram** et fait partie de l'écosystème Telegram. Connectez-vous avec votre compte Telegram (numéro de téléphone ou QR code) et retrouvez vos discussions, groupes et canaux.

• Messages, photos, vidéos, fichiers, notes vocales, messages vidéo ronds, sondages, position, contacts
• Interface rapide, thèmes clair et sombre, français et anglais
• Prix en euros ou en francs CFA

**Important :** FANOGram n'est ni créée, ni approuvée, ni soutenue par Telegram. Vos messages restent ceux de votre compte Telegram et ne passent pas par nos serveurs.

**Comment FANOGram est financée :**
1. Abonnement Premium FANOGram (indépendant de Telegram Premium) ;
2. Promotion de canaux (cartes « Sponsorisé » dans FANOGram) ;
3. Messages sponsorisés officiels de Telegram, affichés dans les canaux comme l'exigent les conditions de l'API Telegram.

## Full description — EN

FANOGram is an **unofficial** messaging app that uses the **Telegram API** and is part of the Telegram ecosystem. Sign in with your Telegram account (phone number or QR code) to access your chats, groups and channels.

• Messages, photos, videos, files, voice notes, round video messages, polls, location, contacts
• Fast interface, light and dark themes, English and French
• Prices in euros or CFA francs

**Important:** FANOGram is not created, endorsed or supported by Telegram. Your messages remain those of your Telegram account and do not go through our servers.

**How FANOGram is funded:**
1. FANOGram Premium subscription (independent of Telegram Premium);
2. Channel promotion (“Sponsored” cards inside FANOGram);
3. Telegram's official sponsored messages shown in channels, as required by the Telegram API Terms.

## Réponses aux questionnaires Play Console (à vérifier au moment de remplir)

- **Publicité** : oui, l'application contient des publicités (cartes « Sponsorisé » + messages sponsorisés de Telegram).
- **Sécurité des données** : FANOGram ne collecte aucune donnée sur un serveur du développeur. Les données (messages, contacts, médias) sont échangées avec Telegram. Déclarez-le honnêtement ; chiffrement en transit : oui ; suppression : désinstaller ou « Se déconnecter ».
- **Classification du contenu** : application de messagerie avec contenu généré par les utilisateurs → réponses « communication / UGC » (peut donner une classe élevée, c'est normal).
- **Autorisations sensibles** : micro, caméra, localisation (sur action de l'utilisateur), notifications. Prévoir une vidéo ou une explication si Google la demande.
- **Service de premier plan (type « synchronisation de données »)** : Play demande une déclaration. Justification : « garde la connexion à la messagerie active quand l'application est réduite, sur option de l'utilisateur (désactivée par défaut), avec notification permanente visible ».
- **Abonnements** : Google impose en général **Google Play Billing** pour vendre des contenus ou avantages numériques *dans* l'application, avec une commission de 15 à 30 %. Les paiements Mobile Money / carte directs (CinetPay, FedaPay…) risquent d'être refusés dans la version Play Store ; on peut les garder sur le site (PWA), ou proposer Play Billing dans l'app. **À décider avant de publier.**
- **Usurpation d'identité** : le nom ne contient pas « Telegram » et le logo n'est pas celui de Telegram (conforme aux règles 2.3 et 2.4).

## Publication — étapes

1. Compte développeur Google Play (paiement unique) + vérification d'identité.
2. Compiler le fichier `.aab` signé (voir `ANDROID.md`, section « Publier »).
3. Créer l'application dans la Play Console, remplir la fiche ci-dessus, charger l'`.aab`.
4. Passer par un test fermé (les comptes personnels récents doivent en général tester avec un groupe de testeurs pendant une période avant la production — vérifiez la règle actuelle dans la Play Console).
5. Après mise en ligne, **ne jamais perdre la clé de signature** (`fanogram-release.jks`).
