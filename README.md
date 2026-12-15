# FANOGram

Messagerie web (PWA) connectée au vrai réseau Telegram, construite avec React + Vite et GramJS (protocole MTProto).
Vos discussions, groupes et messages sont ceux de votre compte Telegram.

## 1. Obtenir les identifiants Telegram (gratuit)

1. Allez sur https://my.telegram.org et connectez-vous avec votre numéro.
2. Ouvrez **API development tools** et créez une application (nom : FANOGram).
3. Notez **api_id** et **api_hash**.

> Ne partagez jamais votre api_hash publiquement et ne le mettez pas dans le dépôt GitHub.

## 2. Tester en local

```bash
cp .env.example .env      # puis renseignez VITE_TG_API_ID et VITE_TG_API_HASH
npm install
npm run dev
```

## 3. Déployer sur Vercel

1. Poussez ce dossier sur GitHub (le fichier `.env` est ignoré par `.gitignore`).
2. Sur https://vercel.com : **Add New → Project**, importez le dépôt.
3. Dans **Environment Variables**, ajoutez `VITE_TG_API_ID` et `VITE_TG_API_HASH`.
4. Cliquez sur **Deploy**.

## Fonctions incluses

- Connexion par numéro, code et mot de passe 2FA
- Liste des discussions avec photos de profil et compteurs de non-lus
- Messages en temps réel, envoi de texte, d'images et de fichiers
- Gestion des discussions : épingler, sourdine, lu/non lu, archiver, dossiers, quitter/supprimer, nouvelle discussion et recherche mondiale
- Texte enrichi : gras, italique, barré, code, spoiler, liens, citations, @mentions, #hashtags (affichage et envoi)
- Envoi de plusieurs photos/vidéos/fichiers à la fois (albums), aperçu avant envoi, glisser-déposer, coller une image, progression et annulation
- Réception de photos (albums regroupés), téléchargement de fichiers
- Groupes et canaux (lecture seule pour les canaux)
- Texte enrichi : gras, italique, barré, code, spoiler, liens, mentions, hashtags (affichage et envoi)
- Notifications du navigateur
- Application installable (PWA) : bandeau d'installation, ouverture hors ligne, mise à jour en un clic, indicateur « hors ligne »
- Thème clair/sombre automatique, affichage mobile

## Prochaines étapes possibles

Messages vocaux, réponses/transferts, recherche dans les messages, application mobile avec Capacitor.

## Note importante

La session Telegram est stockée dans le navigateur (localStorage). Elle donne accès à votre compte : utilisez l'application uniquement sur vos appareils.
Respectez aussi les conditions d'utilisation de l'API Telegram (https://core.telegram.org/api/terms).
