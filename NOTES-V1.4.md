# FANOGram v1.4 — notes

## Nouveautés
- **Identité visuelle** : logo A « Aurore », fond 2 « Nuit dorée » (écran de connexion, écran de démarrage Android, icônes, motif discret derrière les messages).
- **Message vidéo rond** (＋ → ⭕ Message vidéo) : carré recadré, 60 s max. Envoyé en MP4 si l'appareil le permet (sinon WebM : le destinataire peut le voir comme une vidéo normale).
- **Notifications Android** (plugin natif) + option « Rester connecté en arrière-plan » (service de premier plan).
- **APK signé** + fichier `.aab` pour le Play Store (voir `ANDROID.md`).
- **Conformité Telegram** relue sur le texte officiel : `docs/CONFORMITE-TELEGRAM.md`.
- **Fiche Play Store** FR/EN : `docs/PLAY-STORE.md`. **Pages légales** : `public/privacy.html`, `public/terms.html`.
- Sécurité Android : sauvegarde automatique Android désactivée (la session Telegram ne part pas dans le cloud Google).

## Ce qui n'est PAS fait / PAS testé
- **Appels audio/vidéo** : impossible dans une application web (il faut le moteur d'appels de Telegram, un protocole séparé). Non prévu.
- **iPhone** : l'application web s'installe déjà sur iPhone (Safari → Partager → Sur l'écran d'accueil). Une vraie application iOS demande un Mac et un compte Apple Developer.
- **Notifications application fermée** : voir `ANDROID.md`.
- **Paiements** : désactivés (voir `PAIEMENTS.md`). Google Play impose en général son propre système de paiement pour les abonnements dans l'application.
- Rien de tout cela n'a été essayé sur un vrai téléphone ni avec un vrai compte Telegram : seule la compilation a été vérifiée.
- À compléter dans `public/privacy.html` et `public/terms.html` : e-mail et nom de l'éditeur (zones jaunes).
