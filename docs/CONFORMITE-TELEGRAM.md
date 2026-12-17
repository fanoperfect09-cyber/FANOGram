# Conformité avec les conditions de l'API Telegram

Source officielle (lue le 17/12/2026) : <https://core.telegram.org/api/terms>.
Si une règle change, c'est ce texte qui fait foi, pas ce tableau. Telegram prévient les développeurs par une notification dans le compte lié à l'`api_id`.

| Règle | Ce que dit Telegram (résumé) | Ce que fait FANOGram |
|---|---|---|
| 1.3 | Les fonctions de base doivent marcher normalement, et on ne force pas les autres à installer votre app | Messages, médias, vocaux envoyés dans les formats Telegram standard (Opus/Ogg, JPEG, MP4). Aucun contenu « réservé » à FANOGram |
| 1.4 | Interdit : agir sans consentement, empêcher la disparition des messages éphémères, fausser « vu / en ligne », « mode fantôme », bloquer « écrit… » | Rien de tout cela n'est implémenté. « Vu », « en ligne » et « écrit… » fonctionnent comme dans Telegram. **Ne jamais ajouter de mode fantôme** |
| 1.5 | Pas d'usage des données pour entraîner une IA | Aucun usage de ce type |
| 2.1 | Votre propre `api_id` | Chaque développeur met sa clé dans `.env` (`VITE_TG_API_ID/HASH`). Les clés officielles de Telegram ne sont jamais utilisées. Les clés ne sont jamais dans GitHub |
| 2.2 | Dire clairement que l'app utilise l'API Telegram et fait partie de son écosystème : dans la fiche du store ET dans l'intro de l'app | Écran de connexion + « À propos » (voir `src/components/Login.jsx`) ; texte prêt pour la fiche dans `PLAY-STORE.md` |
| 2.3 | Pas le mot « Telegram » dans le nom (sauf « Unofficial Telegram … ») | Nom : **FANOGram** |
| 2.4 | Pas le logo Telegram | Logo A « Aurore » : bulle avec un F, aucune forme d'avion en papier |
| 3.2 | Lister les modes de monétisation dans la fiche du store | Texte prêt dans `PLAY-STORE.md` (Premium, promotion de canaux, messages sponsorisés officiels) |
| 3.3 | Si l'app donne accès aux canaux : **afficher les messages sponsorisés officiels** et ne pas les gêner | `SponsoredCard.jsx` : affichés dans les canaux, vus/clics/signalement envoyés à Telegram. Premium FANOGram **ne les retire pas** (il retire seulement les promotions de FANOGram) |
| 4.2 | Sans correction sous 10 jours : accès API coupé et demande de retrait aux stores | Surveillez les notifications du compte Telegram qui possède l'`api_id` |

## Bonnes pratiques pour ne pas se faire bannir

1. **Ne jamais automatiser** : pas d'envoi en masse, pas de rejoindre des canaux automatiquement, pas de robots d'abonnement. FANOGram ne fait rien tout seul au nom de l'utilisateur (règle 1.4).
2. **Respecter les limites** : quand Telegram répond « FLOOD_WAIT », attendre. La bibliothèque GramJS le gère ; ne pas la contourner.
3. **Rester transparent** : « application non officielle » partout (connexion, À propos, store). Ne jamais prétendre être Telegram.
4. **Ne pas masquer** les messages sponsorisés ni les statuts (voir tableau).
5. **Une clé API par application**, au nom du vrai éditeur (my.telegram.org). Ne pas la partager ni la publier.
6. **Répondre vite** à tout avertissement de Telegram (10 jours).
7. Des sources secondaires (non officielles) disent que les comptes connectés via des clients non officiels sont surveillés plus étroitement : d'où l'importance de ne rien faire d'automatique.

## Comment les autres clients indépendants cohabitent avec Telegram

À titre d'exemple, Nicegram se présente sur sa fiche Google Play comme « un client Telegram indépendant, non officiel, ni créé ni approuvé par Telegram », et affirme fonctionner sur l'API officielle. C'est la même approche que FANOGram : nom différent, transparence, API officielle, clé propre. Telegram X est, lui, publié par Telegram lui-même, donc ce n'est pas un modèle pour un client tiers.

> Limite : nous n'avons aucune garantie de Telegram qu'une app donnée ne sera pas sanctionnée. La seule protection est de respecter les règles ci-dessus.
