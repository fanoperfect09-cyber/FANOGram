# FANOGram — Étape 8 : connexion légère

## Modifications
- Liste principale limitée à 60 discussions au premier chargement (au lieu de 150).
- Discussions archivées limitées à 40 au premier chargement.
- Ouverture d'une conversation : 20 derniers messages au lieu de 40.
- Historique chargé par lots de 20 messages quand l'utilisateur remonte.
- Chargement des stories différé après l'affichage initial, pour laisser la priorité aux discussions.
- Les notifications système ne demandent plus leur permission automatiquement au démarrage.
- Photos et animations GIF/stickers vidéo ne sont plus téléchargées automatiquement : l'utilisateur appuie pour les afficher/lire.
- Réduction des tentatives de reconnexion/téléchargement pour éviter les longues attentes en cas de réseau instable.

## Limites importantes
- La rapidité dépend encore de la connexion et des réponses des serveurs Telegram.
- Les canaux privés, les canaux auxquels le compte n'a pas accès et les messages supprimés ne peuvent pas être chargés par l'application.
- Les fonctions sondage, partage de position et partage de contact ne sont pas encore incluses dans cette archive : elles doivent être ajoutées et testées séparément, sans simuler une réussite Telegram.

## Test
Le build Vite n'a pas pu être exécuté dans l'environnement de préparation : les dépendances npm ne sont pas installées et l'installation a expiré. À tester localement avec `npm install` puis `npm run build` avant déploiement.
