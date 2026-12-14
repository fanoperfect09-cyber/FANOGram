# FANOGram — dossier de passation (à donner à une autre IA)

> Lis ce fichier en entier avant de toucher au code. Il décrit le projet, son état réel, ses règles et la suite prévue.

## 1. Le projet en deux phrases

FANOGram est un **client Telegram web (PWA)** écrit par un utilisateur francophone (Togo, numéros +228). Il se connecte au **vrai réseau Telegram** avec le compte de l'utilisateur via **GramJS (protocole MTProto, côté navigateur)**. Il n'y a **pas de serveur** : tout tourne dans le navigateur, déployé sur Vercel (https://my-fanogram.vercel.app). Une fois le site complet, il sera transformé en application mobile (Capacitor).

L'utilisateur n'est pas développeur : il copie des fichiers dans GitHub, Vercel redéploie. **Chaque livraison doit donc être un projet complet, qui compile, avec des instructions simples en français.**

## 2. Stack et contraintes

- React 18 + Vite 5, JavaScript (pas de TypeScript), CSS simple dans `src/styles.css` (pas de framework CSS).
- `telegram` (GramJS ^2.26) + `vite-plugin-node-polyfills` (Buffer, process, global) — ne pas retirer.
- Variables d'environnement Vercel : `VITE_TG_API_ID`, `VITE_TG_API_HASH` (obtenues sur my.telegram.org). **Ne jamais les écrire dans le code ni dans GitHub.**
- La session Telegram (StringSession) est dans `localStorage` sous la clé `fanogram.session`. Le thème est sous `fanogram.theme`.
- Interface **100 % en français**. Thème clair/sombre/auto via variables CSS + `data-theme` sur `<html>`.
- Affichage responsive : une colonne à moins de 760 px (mobile), deux colonnes au-dessus, panneau latéral (profil/recherche) en plein écran sur mobile.
- Build : `npm install && npm run build` doit passer. Avertissement connu : bundle ~1,8 Mo (chunkSizeWarningLimit déjà relevé à 1500).

## 3. Carte des fichiers

```
index.html, vite.config.js, vercel.json (rewrite SPA), package.json, .env.example, .gitignore
public/  icon.svg, manifest.webmanifest
src/
  main.jsx            point d'entrée
  App.jsx             états : loading | config | login | app ; gère le thème
  telegram.js         TOUTE la logique GramJS (client, session, envoi, médias, événements)
  bus.js              mini bus d'événements (Messenger -> ChatView : "new", "edit", "delete")
  utils.js            formatage des heures, initiales, couleurs d'avatar, humanError() (erreurs en français)
  emojis.js           réactions rapides + catégories d'emojis
  styles.css          tout le style
  components/
    Login.jsx         téléphone -> code -> mot de passe 2FA
    Messenger.jsx     écoute Telegram (nouveau/édité/supprimé/présence), liste des discussions, notifications
    Sidebar.jsx       liste des discussions, recherche locale, menu (thème, déconnexion)
    ChatView.jsx      une discussion : chargement/pagination, envoi, édition, suppression, transfert, réactions, saut vers un message
    Message.jsx       une bulle : réponse citée, média, réactions, menu d'actions (⋯)
    Composer.jsx      zone de saisie : texte, emojis, fichier, vocal (MediaRecorder), bandeau réponse/édition
    EmojiPicker.jsx, ForwardModal.jsx, Lightbox.jsx, ProfilePanel.jsx, SearchPanel.jsx, Avatar.jsx
```

## 4. Fonctions déjà en place

Connexion (téléphone, code, 2FA) · liste des discussions (avatars, non-lus, épinglées en haut) · messages en temps réel · envoi texte/fichiers/photos/vocaux · réponses · modification · suppression (pour tous) · transfert · réactions · copie · pagination vers le haut · recherche dans une discussion avec saut vers le message · profil (bio, pseudo, téléphone, membres) · onglets photos/fichiers/liens · visionneuse photo · lecteur audio/vidéo · « en ligne / vu à… / écrit… » · notifications navigateur · emojis · thème clair/sombre/auto.

**Ajouté ensuite (v3)** : dossiers Telegram (onglets « Toutes » + dossiers créés dans l'app officielle, avec pastilles de non-lus, règles de filtrage dans `src/folders.js`), discussions archivées, menu d'une discussion (clic droit ou appui long : épingler, sourdine, archiver/désarchiver), mise à jour en direct quand les dossiers changent.

## 5. État réel et limites connues (sois honnête avec l'utilisateur)

- **Dossiers** : ils se lisent et s'affichent, mais **ne se créent/modifient pas encore dans FANOGram** (à faire dans l'app officielle, la synchro est automatique). Seules les 150 discussions les plus récentes sont chargées : un dossier peut paraître incomplet.
- **Appels voix/vidéo : non faits, volontairement.** Selon https://core.telegram.org/api/calls, un appel 1-à-1 exige un échange de clés Diffie-Hellman (`phone.requestCall` / `acceptCall` / `confirmCall`), puis le moteur **tgcalls** (signalisation `phone.sendSignalingData`, STUN/TURN fournis par Telegram). Il n'existe pas de version JavaScript officielle de tgcalls ; l'implémenter pour qu'elle soit compatible avec les vrais appareils est un gros chantier non vérifiable sans tests réels. Pistes : (a) appels de groupe/« chats vocaux » via `phone.joinGroupCall` (WebRTC, plus accessible), (b) dans l'appli mobile native (étape Capacitor), utiliser un plugin natif basé sur tgcalls/TDLib, (c) appels entre utilisateurs FANOGram uniquement (WebRTC + serveur de signalisation), mais **sans lien avec le vrai réseau d'appels Telegram**.

- **Le code compile**, mais il a été écrit sans test sur un vrai compte Telegram : seul le déploiement de l'utilisateur fait foi. Si l'utilisateur signale un bug, demande-lui le message d'erreur exact ou une capture d'écran de la console du navigateur.
- Pas de stickers (envoi), pas de GIF, pas de mise en forme du texte (gras/italique/liens cliquables Telegram — seules les URL `http(s)` sont cliquables), pas de sondages, pas d'appels, pas de chats secrets (impossible en MTProto navigateur simple).
- Les messages sont chargés par 40 ; aucun cache hors ligne ; aucune liste virtualisée (une très longue discussion peut ralentir).
- `message.sender` peut être vide si l'entité n'est pas encore connue du client : le code tolère l'absence.
- Les réactions sont mises à jour de façon optimiste ; Telegram ne renvoie pas toujours un événement dédié.
- Risque de sécurité à traiter : la session est en clair dans `localStorage` (voir feuille de route, verrouillage par code PIN).
- Conditions de l'API Telegram à respecter : https://core.telegram.org/api/terms (pas de spam, pas de masquage du fait que c'est un client Telegram, etc.).

## 6. Règles de travail

1. **Un projet complet à chaque livraison** (zip sans `node_modules`, `dist` ni `package-lock.json`), avec les fichiers modifiés clairement listés.
2. Toujours lancer `npm run build` avant de livrer. Ne livre rien qui ne compile pas.
3. Réponds en **français simple**, sans jargon, avec des étapes numérotées pour GitHub/Vercel.
4. Livre **une fonctionnalité à la fois** : l'utilisateur veut tester chaque ajout avant le suivant.
5. Ne casse pas l'existant : garde les noms de fonctions exportées de `telegram.js` ; ajoute au lieu de renommer.
6. Toute nouvelle chaîne visible = en français. Toute erreur Telegram doit passer par `humanError()`.
7. Pas de nouvelle grosse dépendance sans raison ; si tu en ajoutes, dis pourquoi.
8. Nom du produit : **FANOGram** (jamais « Telegram » comme nom de l'application).

## 7. Feuille de route proposée (une par une, dans cet ordre)

1. **PWA solide** : service worker (mise en cache des fichiers), icônes PNG 192/512 + maskable, écran d'installation, indicateur « hors ligne ». Prépare le passage à Capacitor.
2. **Envoi de médias confortable** : aperçu avant envoi, plusieurs photos à la fois (album), glisser-déposer, coller une image, barre de progression, annulation.
3. **Texte enrichi** : afficher les entités Telegram (gras, italique, code, liens, @mentions, #hashtags) et permettre de les envoyer (Markdown simple).
4. **Gestion des discussions** : ~~épingler, sourdine, archiver, affichage des dossiers~~ (FAIT en v3). Reste : nouvelle discussion (recherche globale d'utilisateurs/pseudos), marquer non lu, quitter/supprimer une discussion, créer/modifier/réordonner les dossiers et y ajouter des discussions.
5. **Confort de lecture** : séparateurs de date, saut au premier non-lu, bouton « ↓ » avec compteur, brouillons conservés par discussion, aperçu des liens.
6. **Stickers et GIF** : stickers statiques/vidéo (WebP/WebM), packs de l'utilisateur, GIF enregistrés ; les stickers animés `.tgs` demandent la lib `lottie-web`.
7. **Groupes** : liste des membres, créer un groupe, ajouter/retirer, droits d'admin simples, lien d'invitation.
8. **Sondages, localisation, partage de contact**.
9. **Sécurité** : verrouillage par code PIN, connexion par **QR code**, gestion des sessions actives.
10. **Performance** : découpage du code (`React.lazy`, `manualChunks`), liste virtualisée, cache IndexedDB des discussions/médias.
11. **Paramètres** : notifications, taille du texte, langue.
12. **Application mobile** : Capacitor (Android d'abord), notifications natives, icône et écran de démarrage.

## 8. Message de démarrage à coller dans la nouvelle IA

> Tu reprends un projet existant : FANOGram, un client Telegram web (React + Vite + GramJS) déjà en ligne sur Vercel. Je te joins le projet complet et ce fichier HANDOFF.md. Lis-le en entier. Je ne suis pas développeur : réponds en français simple et livre à chaque fois un projet complet (zip) que je peux envoyer sur GitHub. Travaille une fonctionnalité à la fois, dans l'ordre de la feuille de route (section 7), et vérifie que `npm run build` passe avant chaque livraison. Commence par la fonctionnalité n°1.
