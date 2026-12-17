# FANOGram v1.5 — appels vocaux (bêta)

## Ce qui est ajouté
- **Appels vocaux 1 à 1** avec les autres utilisateurs de Telegram, dans l'application Android : bouton 📞 dans l'en-tête d'une discussion privée, écran d'appel (sortant, entrant, en cours), micro coupé, haut-parleur, emojis de vérification de la clé.
- Moteur d'appels : **ntgcalls 3.0.7** (bibliothèque Android officielle du projet pytgcalls, licence **LGPL-3.0**), qui parle le même protocole que les applications Telegram. Voir `THIRD-PARTY.md`.
- Signalisation Telegram (`phone.requestCall`, `acceptCall`, `confirmCall`, `discardCall`, `sendSignalingData`) : `src/calls.js`. Code Android : `CallsPlugin.java`, `CallService.java`.
- L'appel continue quand l'application est réduite (service de premier plan de type « micro », notification permanente imposée par Android).

## Ce qui n'est PAS fait / PAS testé
- **Aucun appel n'a été passé** : il faut deux téléphones et deux comptes Telegram. Cette version compile, c'est tout ce qui est vérifié. **Testez d'abord avec un ami** et notez ce qui se passe (message d'erreur affiché à l'écran).
- **Appels vidéo** : pas encore. Il faut afficher la vidéo reçue (image par image) et envoyer la caméra ; c'est la prochaine étape.
- **Appels de groupe** : non.
- **Appel entrant application fermée** : impossible (pas de serveur de notifications). L'appel n'arrive que si FANOGram est ouvert ou réduit, idéalement avec « Rester connecté en arrière-plan » activé.
- **Appels dans la version web / PWA** : non, seulement l'application Android.
- L'APK est plus gros (environ +15 Mo) à cause du moteur d'appels. Seuls les téléphones ARM (la quasi-totalité) sont pris en charge, pas les émulateurs x86.

## Conformité
Les appels sont une fonction officielle de l'API Telegram ; FANOGram les utilise avec votre propre `api_id` et ne cache aucun statut. Les appels restent chiffrés de bout en bout (comparez les 4 emojis avec votre contact).
