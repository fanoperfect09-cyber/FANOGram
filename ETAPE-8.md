# FANOGram — Étape 8

Cette livraison ajoute les trois outils prévus dans la feuille de route :

- **Sondages** : création d'un sondage anonyme avec 2 à 10 réponses, affichage des résultats et vote.
- **Position** : partage ponctuel de la position actuelle, après autorisation du navigateur. La position n'est pas suivie en continu.
- **Contacts** : sélection d'un contact Telegram enregistré qui possède un numéro, puis partage de sa fiche dans la discussion.

## Limites et précautions

- Les sondages sont simples et à réponse unique. Les quiz et les sondages à choix multiples ne sont pas proposés dans cette version.
- La position exige une connexion HTTPS et l'autorisation de localisation du navigateur. FANOGram ne demande la position qu'au moment où l'utilisateur appuie sur « Envoyer ma position ».
- Le partage de contact ne lit pas le carnet d'adresses du téléphone : il utilise uniquement les contacts Telegram déjà accessibles au compte, et seulement ceux qui ont un numéro disponible.
- Telegram peut refuser l'envoi selon les permissions de la discussion ou du canal.
- Ces fonctions ont été ajoutées au code, mais n'ont pas encore été validées avec un vrai compte Telegram.

## Vérifications effectuées pour cette archive

- `node --check src/telegram.js` : réussi.
- `node --check src/utils.js` : réussi.
- Analyse syntaxique des 38 fichiers JavaScript/JSX avec le compilateur TypeScript installé dans l'environnement : aucune erreur de syntaxe.
- `npm run build` : non exécuté, car les dépendances npm ne sont pas installées et le registre npm n'est pas accessible dans l'environnement de préparation. Le build Vite reste donc à confirmer lors du premier déploiement.
