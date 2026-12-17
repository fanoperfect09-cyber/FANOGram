# Notes version 1.2

## Ce qui a été testé (dans un navigateur, sans compte Telegram)
- Encodage Opus + conteneur Ogg : décodé correctement par le navigateur (durée exacte, son présent).
- Préparation des images (réduction, JPEG), envoi en fichier, documents.
- Affichage en anglais et en euro des écrans Premium, Promouvoir, Réglages.

## NON testé (nécessite un vrai compte Telegram + téléphone)
- Enregistrement réel avec le micro, envoi vers un autre compte, réception côté Telegram officiel.
- Lecture sur Android réel, notifications Android.
- Envoi réel de photos/vidéos (la préparation est testée, pas le transfert vers Telegram).

## Pas disponible
- **Appels vocaux et vidéo** : ils demandent le protocole d'appel de Telegram (WebRTC + échange de clés spécifique). Ce n'est pas possible dans cette version ; prévu avec l'application mobile.
- **Enregistrement de message vidéo rond, secret chats (chiffrement de bout en bout), appels de groupe, stickers personnalisés, thèmes de chat, bots (menus/mini-apps), paiements Telegram, sujets de forum** : non faits.
- Navigateurs sans WebCodecs (anciens Safari/Firefox) : le vocal est enregistré en WebM et Telegram l'affichera comme un fichier audio.
- Traduction anglaise : par dictionnaire. Un texte nouveau non listé reste en français (ajouter la ligne dans src/i18n.js).