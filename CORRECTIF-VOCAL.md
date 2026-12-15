# Correctif vocal FANOGram

Fichier modifié : `src/telegram.js`
- Remplacement de l'objet `File` par `CustomFile` GramJS avec un `Buffer`.
- Conservation du type MIME réel, de l'attribut vocal et d'un seul worker.
- Ajout de `buffer` comme dépendance directe pour garantir le polyfill côté navigateur.

Ce correctif cible l'erreur `Cannot use [object File] as file`.

Vérifications effectuées :
- Syntaxe JavaScript de `src/telegram.js` : OK (`node --check`).
- Format JSON de `package.json` : OK.
- Compilation Vite : NON VALIDÉE, car `npm install` a expiré dans l'environnement de vérification.
- Envoi réel sur un compte Telegram : NON TESTÉ.

Important : dans ce ZIP, l'étape 7 (gestion des groupes) est présente. Selon le HANDOFF.md inclus, l'étape 8 (sondages, localisation, partage de contacts) reste à développer.
