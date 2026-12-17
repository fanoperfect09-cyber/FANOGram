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
- Réception de photos, téléchargement de fichiers
- Groupes et canaux (lecture seule pour les canaux)
- Notifications du navigateur, installable comme application (PWA)
- Thème clair/sombre automatique, affichage mobile

## Prochaines étapes possibles

Messages vocaux, réponses/transferts, recherche dans les messages, application mobile avec Capacitor.

## Note importante

La session Telegram est stockée dans le navigateur (localStorage). Elle donne accès à votre compte : utilisez l'application uniquement sur vos appareils.
Respectez aussi les conditions d'utilisation de l'API Telegram (https://core.telegram.org/api/terms).

---

## Version 1.1 — nouveautés (étapes 4 à 11)

- Discussions : épingler, sourdine, lu/non lu, archiver, dossiers, quitter/supprimer.
- Groupes et canaux : lien d'invitation, ajout/retrait de membres, administrateurs, renommer.
- Connexion par QR code ; code PIN (session chiffrée) ; verrouillage automatique ; appareils connectés.
- Notifications réglables, tailles de texte, couleurs d'accentuation (Premium).
- Premium et « Promouvoir un canal » : interface prête, **paiement désactivé** → voir `PAIEMENTS.md`.
- Conformité Telegram : messages sponsorisés officiels affichés, mentions « non officiel / utilise l'API Telegram ».
- Chargement plus rapide : cache local, chargement progressif.

Important : `.env` doit contenir `VITE_TG_API_ID` et `VITE_TG_API_HASH` (voir `.env.example`).

---

## Version 1.2 — nouveautés

- **Messages vocaux** au vrai format Telegram (Opus dans Ogg) : ils arrivent comme des vocaux, plus comme des fichiers. Forme d'onde, vitesse 1x/1,5x/2x.
- **Envoi de photos, vidéos et fichiers** corrigé : aperçu avant envoi, légende, albums, photos compressées, vidéos lisibles sans téléchargement, collage d'image (Ctrl+V).
- **Lecteur** corrigé pour Android (lecture lancée au toucher, plus de blocage de la lecture automatique).
- **Français / English** : Réglages → Langue. Première ouverture : langue du navigateur.
- **Prix en euro et en FCFA** (devise automatique selon le pays, modifiable dans Réglages → Langue).

Voir NOTES-V1.2.md pour ce qui n'est pas encore fait (appels, etc.).
## v1.4 (Android signé, identité visuelle, message vidéo rond)

Voir `NOTES-V1.4.md`, `ANDROID.md`, `docs/CONFORMITE-TELEGRAM.md` et `docs/PLAY-STORE.md`.
